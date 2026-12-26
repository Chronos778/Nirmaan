-- Supervisors may add a material the site uses and who supplies it. Changing or removing either stays with the office.

/** A contact as it stands: the latest of today's changes, else the records. Null if there is none. */
create function private.contact_now(p_company uuid, p_day date, p_id text, p_not text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(
    (select body -> 'contact' from public.changes
      where company_id = p_company and day = p_day and removed_at is null and id <> p_not and body #>> '{contact,id}' = p_id order by seq desc limit 1),
    (select c from public.books b, jsonb_array_elements(coalesce(b.records -> 'contacts', '[]')) c where b.company_id = p_company and c ->> 'id' = p_id limit 1))
$$;

create or replace function private.refusal(me public.members, p_day date, a jsonb) returns text language plpgsql stable set search_path = '' as $$
declare part text; mark jsonb; old jsonb; new jsonb;
begin
  if jsonb_typeof(a) is distinct from 'object' or jsonb_typeof(a -> 'label') is distinct from 'string' or char_length(a ->> 'label') > 200
    or jsonb_typeof(a -> 'moves') is distinct from 'array' or jsonb_typeof(a -> 'transfers') is distinct from 'array'
    or octet_length(a::text) > 100000 then return 'It could not be read';
  end if;
  if me.role <> 'supervisor' then return null; end if;

  if a -> 'moves' <> '[]'::jsonb or a -> 'transfers' <> '[]'::jsonb
    or exists (select 1 from jsonb_object_keys(a) k where k <> all (array['id', 'by', 'at', 'own', 'lost', 'label', 'moves', 'transfers',
      'marks', 'reported', 'need', 'delivery', 'used', 'bought', 'expense', 'event', 'progress', 'stop', 'spot', 'work', 'material', 'contact']))
    then return 'Only the office can do this';
  end if;
  foreach part in array array['need', 'delivery', 'used', 'bought', 'expense', 'event', 'progress', 'stop', 'spot', 'work'] loop
    if a ? part and not coalesce((a -> part ->> 'site') = any (me.sites), false) then return 'It is for a site you don''t look after'; end if;
  end loop;
  if a ? 'reported' and not coalesce((a ->> 'reported') = any (me.sites), false) then return 'It is for a site you don''t look after'; end if;
  if a ? 'marks' then
    if jsonb_typeof(a -> 'marks') <> 'array' or jsonb_array_length(a -> 'marks') > 500 then return 'It could not be read'; end if;
    for mark in select * from jsonb_array_elements(a -> 'marks') loop
      if not coalesce(private.worker_place(me.company_id, p_day, mark ->> 'workerId') = any (me.sites), false) then return 'That worker is not at your site'; end if;
    end loop;
  end if;
  if a ? 'material' then
    if jsonb_typeof(a -> 'material') <> 'object' or jsonb_typeof(a #> '{material,id}') is distinct from 'string' or a -> 'material' ? 'removed'
      or exists (select 1 from public.books b, jsonb_array_elements(coalesce(b.records -> 'materials', '[]')) m where b.company_id = me.company_id and m ->> 'id' = a #>> '{material,id}')
      or exists (select 1 from public.changes c where c.company_id = me.company_id and c.day = p_day and c.id <> a ->> 'id' and c.body #>> '{material,id}' = a #>> '{material,id}')
    then return 'Only the office can change a material'; end if;
  end if;
  if a ? 'contact' then
    new := a -> 'contact';
    if jsonb_typeof(new) <> 'object' or jsonb_typeof(new -> 'id') is distinct from 'string' or new ->> 'kind' is distinct from 'supplier'
      or new ? 'removed' or jsonb_typeof(new -> 'items') is distinct from 'array'
    then return 'Only the office can do this'; end if;
    old := private.contact_now(me.company_id, p_day, new ->> 'id', a ->> 'id');
    -- A supplier already saved may only be given more to supply.
    if old is not null and (old ->> 'kind' is distinct from 'supplier' or old ->> 'name' is distinct from new ->> 'name'
      or old ->> 'phone' is distinct from new ->> 'phone' or not (new -> 'items') @> coalesce(old -> 'items', '[]'))
    then return 'Only the office can change a supplier'; end if;
  end if;
  return null;
end $$;

revoke execute on function private.contact_now(uuid, date, text, text) from public, anon, authenticated;
