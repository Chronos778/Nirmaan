/* Each company sets its own day rates. They are kept with the records, and supervisors never receive them. */

create or replace function private.without_money(r jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select (r - 'rates') || jsonb_build_object(
    'cash', '{"bank":0,"coming":[]}'::jsonb,
    'sites', coalesce((
      select jsonb_agg(s || '{"budget":1,"spent":0,"received":0}'::jsonb || case when jsonb_typeof(s -> 'history') = 'array' then
        jsonb_build_object('history', (select coalesce(jsonb_agg(h || '{"spent":0}'::jsonb order by n), '[]'::jsonb) from jsonb_array_elements(s -> 'history') with ordinality as x (h, n)))
        else '{}'::jsonb end order by i)
      from jsonb_array_elements(r -> 'sites') with ordinality as t (s, i)), '[]'::jsonb))
$$;

create or replace function private.list_for(p_company uuid, p_day date, p_me uuid, p_role text, p_sites text[]) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(
    case when p_role <> 'supervisor' then c.body
      else (case when c.body ? 'expense' and not (c.body #>> '{expense,site}') = any (p_sites) then c.body - 'expense' else c.body end)
        || case when jsonb_typeof(c.body -> 'opened') = 'object' then jsonb_build_object('opened', (c.body -> 'opened') || '{"budget":1,"spent":0,"received":0}'::jsonb) else '{}'::jsonb end
    end || jsonb_build_object('id', c.id, 'by', c.by_name, 'at', c.at, 'own', c.made_by is not distinct from p_me) order by c.seq), '[]'::jsonb)
  from public.changes c
  where c.company_id = p_company and c.day = p_day and c.removed_at is null
    and (p_role <> 'supervisor' or not (
      c.body ?| array['bill', 'payment', 'billPaid', 'bank', 'rates']
      or (c.body ? 'expense' and not c.body ? 'bought' and not (c.body #>> '{expense,site}') = any (p_sites))))
$$;
