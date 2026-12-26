-- A supervisor must not see a budget the office corrects today.
create or replace function private.list_for(p_company uuid, p_day date, p_me uuid, p_role text, p_sites text[]) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(
    case when p_role <> 'supervisor' then c.body
      else (case when c.body ? 'expense' and not (c.body #>> '{expense,site}') = any (p_sites) then c.body - 'expense' else c.body end)
        || case when jsonb_typeof(c.body -> 'opened') = 'object' then jsonb_build_object('opened', (c.body -> 'opened') || '{"budget":1,"spent":0,"received":0}'::jsonb) else '{}'::jsonb end
        || case when jsonb_typeof(c.body -> 'editSite') = 'object' then jsonb_build_object('editSite', (c.body -> 'editSite') - 'budget') else '{}'::jsonb end
    end || jsonb_build_object('id', c.id, 'by', c.by_name, 'at', c.at, 'own', c.made_by is not distinct from p_me) order by c.seq), '[]'::jsonb)
  from public.changes c
  where c.company_id = p_company and c.day = p_day and c.removed_at is null
    and (p_role <> 'supervisor' or not (
      c.body ?| array['bill', 'payment', 'billPaid', 'bank', 'rates']
      or (c.body ? 'expense' and not c.body ? 'bought' and not (c.body #>> '{expense,site}') = any (p_sites))))
$$;
