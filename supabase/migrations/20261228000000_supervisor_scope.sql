-- A supervisor's phone receives only their own sites, the people who passed through them today, and no money.

/** Ids of the workers a supervisor has to do with: at their sites this morning, or hired or moved there or away today. */
create function private.reach(p_company uuid, p_day date, p_sites text[]) returns text[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(distinct id), '{}') from (
    select w ->> 'id' as id from public.books b, jsonb_array_elements(b.records -> 'workers') w
      where b.company_id = p_company and w ->> 'place' = any (p_sites)
    union all
    select w ->> 'id' from public.changes c, jsonb_array_elements(case when jsonb_typeof(c.body -> 'hired') = 'array' then c.body -> 'hired' else '[]' end) w
      where c.company_id = p_company and c.day = p_day and c.removed_at is null and w ->> 'place' = any (p_sites)
    union all
    select m ->> 'workerId' from public.changes c, jsonb_array_elements(case when jsonb_typeof(c.body -> 'moves') = 'array' then c.body -> 'moves' else '[]' end) m
      where c.company_id = p_company and c.day = p_day and c.removed_at is null and (m ->> 'to' = any (p_sites) or m ->> 'from' = any (p_sites))
  ) t
$$;

/** Another site, cut down to its name. It is still needed to say where someone or something came from. */
create function private.stub_site(s jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', s -> 'id', 'name', s -> 'name', 'marathi', s -> 'marathi', 'kind', s -> 'kind', 'railMin', s -> 'railMin', 'stop', s -> 'stop'))
    || '{"hidden":true,"project":"","today":"","need":{"mason":0,"bar":0,"carpenter":0,"electrician":0,"plumber":0,"helper":0},"attendance":{"by":"","at":""},
         "workDone":0,"planned":0,"finish":"2099-12-31","stages":[],"budget":1,"spent":0,"received":0,"stock":{}}'::jsonb
$$;

create function private.for_supervisor(r jsonb, p_company uuid, p_day date, p_sites text[]) returns jsonb
language sql stable set search_path = '' as $$
  with m as (select private.without_money(r) - 'ledger' as r, private.reach(p_company, p_day, p_sites) as ids)
  select m.r || jsonb_build_object(
    'sites', coalesce((select jsonb_agg(case when s ->> 'id' = any (p_sites) then s else private.stub_site(s) end order by i)
      from jsonb_array_elements(m.r -> 'sites') with ordinality as t (s, i)), '[]'::jsonb),
    'workers', coalesce((select jsonb_agg(w - 'owed' order by i)
      from jsonb_array_elements(m.r -> 'workers') with ordinality as t (w, i) where w ->> 'id' = any (m.ids)), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(n order by i)
      from jsonb_array_elements(coalesce(m.r -> 'notes', '[]')) with ordinality as t (n, i) where not n ? 'site' or n ->> 'site' = any (p_sites)), '[]'::jsonb),
    'stakes', coalesce((select jsonb_object_agg(k, v) from jsonb_each(coalesce(m.r -> 'stakes', '{}')) as t (k, v) where split_part(k, ':', 1) = any (p_sites)), '{}'::jsonb),
    -- Suppliers are needed on site. The contractor's other contacts are not.
    'contacts', coalesce((select jsonb_agg(c order by i)
      from jsonb_array_elements(coalesce(m.r -> 'contacts', '[]')) with ordinality as t (c, i) where c ->> 'kind' = 'supplier'), '[]'::jsonb))
  from m
$$;

/** One of today's changes as a supervisor may see it, or null if none of it concerns them. */
create function private.change_for(a jsonb, p_sites text[], p_ids text[]) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare out jsonb := a - 'label' - 'moves' - 'transfers'; part text; list jsonb; cut boolean := false;
begin
  foreach part in array array['need', 'delivery', 'used', 'bought', 'expense', 'progress', 'stop', 'spot', 'work'] loop
    if out ? part and not coalesce((out -> part ->> 'site') = any (p_sites), false) then out := out - part; cut := true; end if;
  end loop;
  if out ? 'reported' and not coalesce((out ->> 'reported') = any (p_sites), false) then out := out - 'reported'; cut := true; end if;
  if out -> 'event' ? 'site' and not coalesce((out #>> '{event,site}') = any (p_sites), false) then out := out - 'event'; cut := true; end if;
  foreach part in array array['marks', 'moves'] loop
    select coalesce(jsonb_agg(x order by i), '[]') into list
      from jsonb_array_elements(case when jsonb_typeof(a -> part) = 'array' then a -> part else '[]' end) with ordinality as t (x, i) where x ->> 'workerId' = any (p_ids);
    if jsonb_typeof(a -> part) = 'array' and jsonb_array_length(a -> part) <> jsonb_array_length(list) then cut := true; end if;
    if part = 'moves' or list <> '[]' then out := out || jsonb_build_object(part, list); else out := out - part; end if;
  end loop;
  select coalesce(jsonb_agg(x order by i), '[]') into list
    from jsonb_array_elements(case when jsonb_typeof(a -> 'transfers') = 'array' then a -> 'transfers' else '[]' end) with ordinality as t (x, i)
    where x ->> 'from' = any (p_sites) or x ->> 'to' = any (p_sites);
  out := out || jsonb_build_object('transfers', list);
  if jsonb_typeof(a -> 'hired') = 'array' then
    select coalesce(jsonb_agg(x order by i), '[]') into list from jsonb_array_elements(a -> 'hired') with ordinality as t (x, i) where x ->> 'id' = any (p_ids);
    if list = '[]' then out := out - 'hired'; cut := true; else out := out || jsonb_build_object('hired', list); end if;
  end if;
  if out ? 'editWorker' and not coalesce((out #>> '{editWorker,id}') = any (p_ids), false) then out := out - 'editWorker'; cut := true; end if;
  foreach part in array array['removed', 'left'] loop
    if out ? part and not coalesce((out -> part ->> 'workerId') = any (p_ids), false) then out := out - part; cut := true; end if;
  end loop;
  if out ? 'contact' and (out #>> '{contact,kind}') is distinct from 'supplier' then out := out - 'contact'; cut := true; end if;
  if jsonb_typeof(out -> 'opened') = 'object' then
    out := out || jsonb_build_object('opened', case when (out #>> '{opened,id}') = any (p_sites)
      then (out -> 'opened') || '{"budget":1,"spent":0,"received":0}'::jsonb else private.stub_site(out -> 'opened') end);
  end if;
  if jsonb_typeof(out -> 'editSite') = 'object' then
    if (out #>> '{editSite,id}') = any (p_sites) then out := out || jsonb_build_object('editSite', (out -> 'editSite') - 'budget');
    elsif out -> 'editSite' ? 'name' then out := out || jsonb_build_object('editSite', jsonb_build_object('id', out #> '{editSite,id}', 'name', out #> '{editSite,name}'));
    else out := out - 'editSite'; cut := true;
    end if;
  end if;
  if out - 'moves' - 'transfers' = '{}' and out -> 'moves' = '[]' and out -> 'transfers' = '[]' then return null; end if;
  -- A label written for the office can name people and sites elsewhere.
  return out || jsonb_build_object('label', case when cut then 'Updated by the office' else a -> 'label' #>> '{}' end);
end $$;

create or replace function private.list_for(p_company uuid, p_day date, p_me uuid, p_role text, p_sites text[]) returns jsonb
language sql stable set search_path = '' as $$
  with r as (select case when p_role = 'supervisor' then private.reach(p_company, p_day, p_sites) else '{}'::text[] end as ids),
  seen as (
    select c.*, case when p_role <> 'supervisor' then c.body else private.change_for(c.body, p_sites, r.ids) end as told
    from public.changes c, r
    where c.company_id = p_company and c.day = p_day and c.removed_at is null
      and (p_role <> 'supervisor' or not (
        c.body ?| array['bill', 'payment', 'billPaid', 'bank', 'rates']
        or (c.body ? 'expense' and not c.body ? 'bought' and not (c.body #>> '{expense,site}') = any (p_sites)))))
  select coalesce(jsonb_agg(told || jsonb_build_object('id', id, 'by', by_name, 'at', at, 'own', made_by is not distinct from p_me) order by seq), '[]'::jsonb)
  from seen where told is not null
$$;

create or replace function public.get_book() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me public.members; b public.books; c public.companies;
begin
  select * into me from public.members where user_id = (select auth.uid());
  if not found then return null; end if;
  select * into b from public.books where company_id = me.company_id;
  select * into c from public.companies where id = me.company_id;
  return jsonb_build_object(
    'company', jsonb_build_object('id', c.id, 'name', c.name),
    'me', jsonb_build_object('id', me.user_id, 'name', me.name, 'role', me.role, 'sites', me.sites),
    'day', b.day, 'today', private.book_day(), 'version', b.version, 'edition', b.edition,
    'records', case when me.role = 'supervisor' then private.for_supervisor(b.records, me.company_id, b.day, me.sites) else b.records end,
    'list', private.list_for(me.company_id, b.day, me.user_id, me.role, me.sites));
end $$;

-- Photos follow the same line: a supervisor sees their sites and the people who are theirs today.
create function private.may_see_photo(p_subject text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m join public.books b on b.company_id = m.company_id
    where m.user_id = (select auth.uid()) and (m.role <> 'supervisor'
      or (p_subject like 'site:%' and substr(p_subject, 6) = any (m.sites))
      or (p_subject like 'worker:%' and split_part(p_subject, ':', 2) = any (private.reach(m.company_id, b.day, m.sites)))))
$$;
drop policy "members see photos" on public.photos;
create policy "members see photos" on public.photos for select to authenticated
  using (company_id = (select private.my_company()) and private.may_see_photo(subject));
drop policy "members see photo files" on storage.objects;
create policy "members see photo files" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select private.my_company())::text
    and ((select private.my_role()) <> 'supervisor' or owner_id = (select auth.uid())::text
      or exists (select 1 from public.photos p where p.path = storage.objects.name)));

revoke execute on function private.reach(uuid, date, text[]), private.stub_site(jsonb), private.for_supervisor(jsonb, uuid, date, text[]),
  private.change_for(jsonb, text[], text[]), private.may_see_photo(text) from public, anon, authenticated;
grant execute on function private.may_see_photo(text) to authenticated;
-- Closing the day reads the list as the server, so the server needs what the list is made with.
grant execute on function private.reach(uuid, date, text[]), private.stub_site(jsonb), private.change_for(jsonb, text[], text[]) to service_role;
