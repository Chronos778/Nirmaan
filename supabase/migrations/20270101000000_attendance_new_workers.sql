-- Someone added today can be marked for earlier days too. Until the day closes they are only in today's changes.

create or replace function public.mark_attendance(p_day date, p_worker text, p_status text) returns void language plpgsql security definer set search_path = '' as $$
declare me public.members; b public.books; w jsonb; hire text; was text; factor numeric; before numeric; unpaid boolean;
begin
  select * into me from public.members where user_id = (select auth.uid());
  if me.role is null or me.role = 'supervisor' then raise exception 'office_only' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('full', 'half', 'absent') then raise exception 'bad_records' using errcode = '22023'; end if;
  select * into b from public.books where company_id = me.company_id for update;
  if p_day >= b.day then raise exception 'not_past' using errcode = '22023'; end if;
  select x into w from jsonb_array_elements(b.records -> 'workers') x where x ->> 'id' = p_worker limit 1;
  if w is null then
    select c.id, h into hire, w from public.changes c, jsonb_array_elements(case when jsonb_typeof(c.body -> 'hired') = 'array' then c.body -> 'hired' else '[]'::jsonb end) h
    where c.company_id = me.company_id and c.day = b.day and c.removed_at is null and h ->> 'id' = p_worker limit 1;
  end if;
  select status into was from public.attendance where company_id = me.company_id and day = p_day and worker_id = p_worker;
  if was is null and w is null then raise exception 'bad_records' using errcode = '22023'; end if;
  insert into public.attendance (company_id, day, worker_id, name, trade, site, status, fixed_by, fixed_at)
  values (me.company_id, p_day, p_worker, coalesce(w ->> 'name', ''), coalesce(w ->> 'trade', ''), coalesce(w ->> 'place', 'camp'), p_status, me.name, now())
  on conflict (company_id, day, worker_id) do update set status = p_status, fixed_by = me.name, fixed_at = now();
  -- Wages are paid on Saturday, so days after the last Saturday before today are still unpaid.
  unpaid := p_day > b.day - coalesce(nullif((extract(dow from b.day)::int + 1) % 7, 0), 7);
  factor := case p_status when 'full' then 1 when 'half' then 0.5 else 0 end;
  before := case was when 'full' then 1 when 'half' then 0.5 else 0 end;
  if w is null or not unpaid or factor = before then return; end if;
  if hire is null then
    update public.books set version = version + 1, edition = edition + 1, records = jsonb_set(records, '{workers}', (
      select jsonb_agg(case when x ->> 'id' = p_worker
        then x || jsonb_build_object('daysThisWeek', least(7, greatest(0, coalesce((x ->> 'daysThisWeek')::numeric, 0) + factor - before))) else x end order by i)
      from jsonb_array_elements(records -> 'workers') with ordinality as t (x, i)))
    where company_id = me.company_id;
  else
    update public.changes set body = jsonb_set(body, '{hired}', (
      select jsonb_agg(case when x ->> 'id' = p_worker
        then x || jsonb_build_object('daysThisWeek', least(7, greatest(0, coalesce((x ->> 'daysThisWeek')::numeric, 0) + factor - before))) else x end order by i)
      from jsonb_array_elements(body -> 'hired') with ordinality as t (x, i)))
    where company_id = me.company_id and day = b.day and id = hire;
    update public.books set version = version + 1, edition = edition + 1 where company_id = me.company_id;
  end if;
end $$;
