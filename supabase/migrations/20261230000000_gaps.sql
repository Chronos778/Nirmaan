-- Attendance for every day, worker advances, deleting an account, and a log of errors.

create table public.attendance (
  company_id uuid not null references public.companies on delete cascade,
  day date not null,
  worker_id text not null,
  name text not null,
  trade text not null,
  site text not null,
  status text not null check (status in ('full', 'half', 'absent')),
  ot numeric not null default 0,
  fixed_by text,
  fixed_at timestamptz,
  primary key (company_id, day, worker_id)
);
alter table public.attendance enable row level security;

/** Closing a day sends that day's roll with the new records. It is filed here and not kept in the records. */
create function private.file_roll() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.records ? 'roll' then return new; end if;
  insert into public.attendance (company_id, day, worker_id, name, trade, site, status, ot)
  select new.company_id, (d ->> 'day')::date, w ->> 'id', left(w ->> 'name', 80), w ->> 'trade', w ->> 'site', w ->> 'status', coalesce((w ->> 'ot')::numeric, 0)
  from jsonb_array_elements(new.records -> 'roll') d, jsonb_array_elements(d -> 'rows') w
  on conflict (company_id, day, worker_id) do nothing;
  new.records := new.records - 'roll';
  return new;
end $$;
create trigger file_roll before insert or update of records on public.books for each row execute function private.file_roll();

/** One day's roll. A supervisor sees the people who were at their sites. */
create function public.get_attendance(p_day date) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.worker_id, 'name', a.name, 'trade', a.trade, 'site', a.site, 'status', a.status, 'ot', a.ot, 'fixedBy', a.fixed_by) order by a.site, a.name), '[]'::jsonb)
  from public.attendance a join public.members m on m.company_id = a.company_id
  where m.user_id = (select auth.uid()) and a.day = p_day and (m.role <> 'supervisor' or a.site = any (m.sites))
$$;

/** A whole month, for the download. */
create function public.get_attendance_month(p_month date) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', a.day, 'id', a.worker_id, 'name', a.name, 'trade', a.trade, 'site', a.site, 'status', a.status, 'ot', a.ot) order by a.day, a.site, a.name), '[]'::jsonb)
  from public.attendance a join public.members m on m.company_id = a.company_id
  where m.user_id = (select auth.uid()) and a.day >= date_trunc('month', p_month) and a.day < date_trunc('month', p_month) + interval '1 month'
    and (m.role <> 'supervisor' or a.site = any (m.sites))
$$;

/** The office corrects or fills in a past day. A day in the unpaid week changes the wages too. */
create function public.mark_attendance(p_day date, p_worker text, p_status text) returns void language plpgsql security definer set search_path = '' as $$
declare me public.members; b public.books; w jsonb; was text; factor numeric; before numeric;
begin
  select * into me from public.members where user_id = (select auth.uid());
  if me.role is null or me.role = 'supervisor' then raise exception 'office_only' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('full', 'half', 'absent') then raise exception 'bad_records' using errcode = '22023'; end if;
  select * into b from public.books where company_id = me.company_id for update;
  if p_day >= b.day then raise exception 'not_past' using errcode = '22023'; end if;
  select x into w from jsonb_array_elements(b.records -> 'workers') x where x ->> 'id' = p_worker limit 1;
  select status into was from public.attendance where company_id = me.company_id and day = p_day and worker_id = p_worker;
  if was is null and w is null then raise exception 'bad_records' using errcode = '22023'; end if;
  insert into public.attendance (company_id, day, worker_id, name, trade, site, status, fixed_by, fixed_at)
  values (me.company_id, p_day, p_worker, coalesce(w ->> 'name', ''), coalesce(w ->> 'trade', ''), coalesce(w ->> 'place', 'camp'), p_status, me.name, now())
  on conflict (company_id, day, worker_id) do update set status = p_status, fixed_by = me.name, fixed_at = now();
  -- Wages are paid on Saturday, so days after the last Saturday before today are still unpaid.
  if w is null or p_day <= b.day - coalesce(nullif((extract(dow from b.day)::int + 1) % 7, 0), 7) then return; end if;
  factor := case p_status when 'full' then 1 when 'half' then 0.5 else 0 end;
  before := case was when 'full' then 1 when 'half' then 0.5 else 0 end;
  if factor = before then return; end if;
  update public.books set version = version + 1, edition = edition + 1, records = jsonb_set(records, '{workers}', (
    select jsonb_agg(case when x ->> 'id' = p_worker
      then x || jsonb_build_object('daysThisWeek', least(7, greatest(0, coalesce((x ->> 'daysThisWeek')::numeric, 0) + factor - before))) else x end order by i)
    from jsonb_array_elements(records -> 'workers') with ordinality as t (x, i)))
  where company_id = me.company_id;
end $$;

-- Supervisors are not told what anyone earns or has been advanced.
create or replace function private.without_pay(w jsonb) returns jsonb language sql immutable set search_path = '' as $$ select w - array['owed', 'advance', 'rate'] $$;

create or replace function private.for_supervisor(r jsonb, p_company uuid, p_day date, p_sites text[]) returns jsonb
language sql stable set search_path = '' as $$
  with m as (select private.without_money(r) - array['ledger', 'costs'] as r, private.reach(p_company, p_day, p_sites) as ids)
  select m.r || jsonb_build_object(
    'sites', coalesce((select jsonb_agg(case when s ->> 'id' = any (p_sites) then s else private.stub_site(s) end order by i)
      from jsonb_array_elements(m.r -> 'sites') with ordinality as t (s, i)), '[]'::jsonb),
    'workers', coalesce((select jsonb_agg(private.without_pay(w) order by i)
      from jsonb_array_elements(m.r -> 'workers') with ordinality as t (w, i) where w ->> 'id' = any (m.ids)), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(n order by i)
      from jsonb_array_elements(coalesce(m.r -> 'notes', '[]')) with ordinality as t (n, i) where not n ? 'site' or n ->> 'site' = any (p_sites)), '[]'::jsonb),
    'stakes', coalesce((select jsonb_object_agg(k, v) from jsonb_each(coalesce(m.r -> 'stakes', '{}')) as t (k, v) where split_part(k, ':', 1) = any (p_sites)), '{}'::jsonb),
    'contacts', coalesce((select jsonb_agg(c order by i)
      from jsonb_array_elements(coalesce(m.r -> 'contacts', '[]')) with ordinality as t (c, i) where c ->> 'kind' = 'supplier'), '[]'::jsonb))
  from m
$$;

create or replace function private.list_for(p_company uuid, p_day date, p_me uuid, p_role text, p_sites text[]) returns jsonb
language sql stable set search_path = '' as $$
  with r as (select case when p_role = 'supervisor' then private.reach(p_company, p_day, p_sites) else '{}'::text[] end as ids),
  seen as (
    select c.*, case when p_role <> 'supervisor' then c.body else private.change_for(c.body, p_sites, r.ids) end as told
    from public.changes c, r
    where c.company_id = p_company and c.day = p_day and c.removed_at is null
      and (p_role <> 'supervisor' or not (
        c.body ?| array['bill', 'payment', 'billPaid', 'bank', 'rates', 'advance', 'costs']
        or (c.body ? 'expense' and not c.body ? 'bought' and not (c.body #>> '{expense,site}') = any (p_sites)))))
  select coalesce(jsonb_agg(
    (case when p_role <> 'supervisor' then told
      else told
        || case when jsonb_typeof(told -> 'hired') = 'array' then jsonb_build_object('hired', (select jsonb_agg(private.without_pay(h)) from jsonb_array_elements(told -> 'hired') h)) else '{}'::jsonb end
        || case when told ? 'editWorker' then jsonb_build_object('editWorker', private.without_pay(told -> 'editWorker')) else '{}'::jsonb end
    end) || jsonb_build_object('id', id, 'by', by_name, 'at', at, 'own', made_by is not distinct from p_me) order by seq), '[]'::jsonb)
  from seen where told is not null
$$;

/** The owner closes the company: every record and every login in it goes. It cannot be undone. */
create function public.delete_company(p_name text) returns void language plpgsql security definer set search_path = '' as $$
declare me public.members; logins uuid[];
begin
  select * into me from public.members where user_id = (select auth.uid());
  if me.role is distinct from 'owner' then raise exception 'owners_only' using errcode = '42501'; end if;
  if p_name is distinct from (select name from public.companies where id = me.company_id) then raise exception 'name_mismatch' using errcode = '22023'; end if;
  select array_agg(user_id) into logins from public.members where company_id = me.company_id;
  delete from public.companies where id = me.company_id;
  delete from auth.users where id = any (logins);
end $$;

/** A supervisor or manager removes their own login. */
create function public.delete_me() returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.members where user_id = (select auth.uid()) and role = 'owner') then raise exception 'owner_deletes_company' using errcode = '42501'; end if;
  delete from auth.users where id = (select auth.uid());
end $$;

create table public.client_errors (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  at timestamptz not null default now(),
  message text not null,
  place text not null default ''
);
alter table public.client_errors enable row level security;

/** What broke on someone's screen. A few an hour from each person, so it can't be used to fill the database. */
create function public.log_error(p_message text, p_place text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or (select count(*) from public.client_errors where user_id = (select auth.uid()) and at > now() - interval '1 hour') >= 20 then return; end if;
  insert into public.client_errors (user_id, message, place) values ((select auth.uid()), left(coalesce(p_message, ''), 500), left(coalesce(p_place, ''), 200));
end $$;

revoke execute on function private.file_roll(), private.without_pay(jsonb) from public, anon, authenticated;
grant execute on function private.without_pay(jsonb) to service_role;
revoke execute on function public.get_attendance(date), public.get_attendance_month(date), public.mark_attendance(date, text, text),
  public.delete_company(text), public.delete_me(), public.log_error(text, text) from public, anon;
grant execute on function public.get_attendance(date), public.get_attendance_month(date), public.mark_attendance(date, text, text),
  public.delete_company(text), public.delete_me(), public.log_error(text, text) to authenticated;
