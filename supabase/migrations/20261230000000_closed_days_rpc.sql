-- Read-only summary of closed days for the signed-in company.
-- Supervisors never receive financial totals; only headcounts and dates.
create or replace function public.get_closed_days(p_limit integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.members;
  lim integer := greatest(1, least(coalesce(p_limit, 30), 90));
begin
  select * into me from public.members where user_id = (select auth.uid());
  if not found then return '[]'::jsonb; end if;

  return coalesce((
    select jsonb_agg(row_data order by day desc)
    from (
      select
        cd.day,
        jsonb_build_object(
          'day', cd.day,
          'closedAt', cd.closed_at,
          'headcount', (
            select count(*)::integer
            from jsonb_array_elements(coalesce(cd.records -> 'workers', '[]'::jsonb)) w
            where coalesce((w ->> 'present')::boolean, false)
              and (me.role <> 'supervisor' or coalesce((w ->> 'place') = any (me.sites), false))
          ),
          'spent', case when me.role <> 'supervisor' then (
            select coalesce(sum((s ->> 'spent')::numeric), 0)
            from jsonb_array_elements(coalesce(cd.records -> 'sites', '[]'::jsonb)) s
          ) else null end,
          'bank', case when me.role <> 'supervisor' then coalesce((cd.records #>> '{cash,bank}')::numeric, 0) else null end
        ) as row_data
      from public.closed_days cd
      where cd.company_id = me.company_id
      order by cd.day desc
      limit lim
    ) q
  ), '[]'::jsonb);
end $$;

revoke execute on function public.get_closed_days(integer) from public, anon;
grant execute on function public.get_closed_days(integer) to authenticated;
