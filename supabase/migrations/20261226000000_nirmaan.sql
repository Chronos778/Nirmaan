/*
 * Nirmaan. One company has one open book: the records as they stood this morning, and the list of changes since.
 * Phones never touch those two tables. They call the functions below, which check who is asking, and leave out
 * the money when it is a supervisor.
 */

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Tables

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  created_at timestamptz not null default now()
);

create table public.members (
  user_id uuid primary key references auth.users on delete cascade,
  company_id uuid not null references public.companies on delete cascade,
  role text not null check (role in ('owner', 'manager', 'supervisor')),
  name text not null check (char_length(name) between 2 and 40),
  sites text[] not null default '{}',
  joined_at timestamptz not null default now(),
  check (role <> 'supervisor' or cardinality(sites) > 0)
);
create index members_company on public.members (company_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies on delete cascade,
  code text not null unique,
  name text not null check (char_length(name) between 2 and 40),
  role text not null check (role in ('manager', 'supervisor')),
  sites text[] not null default '{}',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  check (role <> 'supervisor' or cardinality(sites) > 0)
);
create index invites_company on public.invites (company_id);

create table public.books (
  company_id uuid primary key references public.companies on delete cascade,
  day date not null,
  records jsonb not null,
  -- Goes up with every change, and `edition` only when the records themselves are replaced.
  version bigint not null default 1,
  edition bigint not null default 1
);

create table public.changes (
  company_id uuid not null references public.companies on delete cascade,
  id text not null check (char_length(id) <= 60),
  day date not null,
  seq bigint generated always as identity,
  made_by uuid references auth.users on delete set null,
  by_name text not null,
  at bigint not null,
  body jsonb not null,
  removed_at timestamptz,
  removed_by uuid references auth.users on delete set null,
  primary key (company_id, id)
);
create index changes_day on public.changes (company_id, day, seq);
create index changes_made_by on public.changes (made_by);
create index changes_removed_by on public.changes (removed_by);

-- How each finished day began. Its changes stay in the table above.
create table public.closed_days (
  company_id uuid not null references public.companies on delete cascade,
  day date not null,
  records jsonb not null,
  closed_at timestamptz not null default now(),
  primary key (company_id, day)
);

-- Tells phones that something is new, and nothing about what.
create table public.pulses (
  company_id uuid primary key references public.companies on delete cascade,
  version bigint not null default 1,
  photos bigint not null default 1
);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies on delete cascade,
  -- 'site:<id>' or 'worker:<id>:<name>'
  subject text not null check (char_length(subject) <= 160 and subject ~ '^(site|worker):.+'),
  path text not null unique,
  added_by uuid default auth.uid() references auth.users on delete set null,
  at timestamptz not null default now(),
  cover_at timestamptz not null default now()
);
create index photos_company on public.photos (company_id, at);
create index photos_added_by on public.photos (added_by);

-- Who is asking

create function private.my_company() returns uuid language sql stable security definer set search_path = '' as
$$ select company_id from public.members where user_id = (select auth.uid()) $$;
create function private.my_role() returns text language sql stable security definer set search_path = '' as
$$ select role from public.members where user_id = (select auth.uid()) $$;
create function private.my_sites() returns text[] language sql stable security definer set search_path = '' as
$$ select sites from public.members where user_id = (select auth.uid()) $$;

/** The day the book should be open for. Sunday is off and belongs to Saturday. */
create function private.book_day() returns date language sql stable set search_path = '' as $$
  select d - (extract(isodow from d) = 7)::int from (select (now() at time zone 'Asia/Kolkata')::date as d) t
$$;

/** Office staff can add any photo. A supervisor can add photos of their own sites and of workers. */
create function private.may_photo(p_subject text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m where m.user_id = (select auth.uid())
      and (m.role <> 'supervisor' or p_subject like 'worker:%' or substr(p_subject, 6) = any (m.sites)))
$$;

-- What may be read or written directly. Everything else goes through a function.

alter table public.companies enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.books enable row level security;
alter table public.changes enable row level security;
alter table public.closed_days enable row level security;
alter table public.pulses enable row level security;
alter table public.photos enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.members, public.invites, public.pulses, public.photos to authenticated;
grant insert (id, company_id, subject, path), delete on public.photos to authenticated;
grant update (cover_at) on public.photos to authenticated;
grant all on all tables in schema public to service_role;

create policy "members see their colleagues" on public.members for select to authenticated
  using (company_id = (select private.my_company()));
create policy "owners see invites" on public.invites for select to authenticated
  using (company_id = (select private.my_company()) and (select private.my_role()) = 'owner');
create policy "members hear about changes" on public.pulses for select to authenticated
  using (company_id = (select private.my_company()));

create policy "members see photos" on public.photos for select to authenticated
  using (company_id = (select private.my_company()));
create policy "members add photos" on public.photos for insert to authenticated
  with check (company_id = (select private.my_company()) and private.may_photo(subject) and split_part(path, '/', 1) = company_id::text);
create policy "members choose covers" on public.photos for update to authenticated
  using (company_id = (select private.my_company()) and private.may_photo(subject))
  with check (company_id = (select private.my_company()));
create policy "office or whoever added it removes photos" on public.photos for delete to authenticated
  using (company_id = (select private.my_company()) and ((select private.my_role()) <> 'supervisor' or added_by = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 3145728, array['image/jpeg']) on conflict (id) do nothing;

create policy "members see photo files" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select private.my_company())::text);
create policy "members add photo files" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select private.my_company())::text);
create policy "office or whoever added it removes photo files" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select private.my_company())::text
    and ((select private.my_role()) <> 'supervisor' or owner_id = (select auth.uid())::text));

-- Pulses

create function private.on_book() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.pulses (company_id, version) values (new.company_id, new.version)
  on conflict (company_id) do update set version = excluded.version;
  return null;
end $$;
create trigger book_pulse after insert or update on public.books for each row execute function private.on_book();

create function private.on_photo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.pulses set photos = photos + 1 where company_id = coalesce(new.company_id, old.company_id);
  return null;
end $$;
create trigger photo_pulse after insert or update or delete on public.photos for each row execute function private.on_photo();

alter publication supabase_realtime add table public.pulses;

-- Reading the book

/** The records without anything a supervisor shouldn't see: bank, bills, budgets and what was spent. */
create function private.without_money(r jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select r || jsonb_build_object(
    'cash', '{"bank":0,"coming":[]}'::jsonb,
    'sites', coalesce((
      select jsonb_agg(s || '{"budget":1,"spent":0,"received":0}'::jsonb || case when jsonb_typeof(s -> 'history') = 'array' then
        jsonb_build_object('history', (select coalesce(jsonb_agg(h || '{"spent":0}'::jsonb order by n), '[]'::jsonb) from jsonb_array_elements(s -> 'history') with ordinality as x (h, n)))
        else '{}'::jsonb end order by i)
      from jsonb_array_elements(r -> 'sites') with ordinality as t (s, i)), '[]'::jsonb))
$$;

/** Today's changes in order. A supervisor gets no bills, and no expenses from other sites. */
create function private.list_for(p_company uuid, p_day date, p_me uuid, p_role text, p_sites text[]) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(
    case when p_role <> 'supervisor' then c.body
      else (case when c.body ? 'expense' and not (c.body #>> '{expense,site}') = any (p_sites) then c.body - 'expense' else c.body end)
        || case when jsonb_typeof(c.body -> 'opened') = 'object' then jsonb_build_object('opened', (c.body -> 'opened') || '{"budget":1,"spent":0,"received":0}'::jsonb) else '{}'::jsonb end
    end || jsonb_build_object('id', c.id, 'by', c.by_name, 'at', c.at, 'own', c.made_by is not distinct from p_me) order by c.seq), '[]'::jsonb)
  from public.changes c
  where c.company_id = p_company and c.day = p_day and c.removed_at is null
    and (p_role <> 'supervisor' or not (
      c.body ?| array['bill', 'payment', 'billPaid', 'bank']
      or (c.body ? 'expense' and not c.body ? 'bought' and not (c.body #>> '{expense,site}') = any (p_sites))))
$$;

/** Everything a phone needs to start, or null for someone who isn't in a company yet. */
create function public.get_book() returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
    'records', case when me.role = 'supervisor' then private.without_money(b.records) else b.records end,
    'list', private.list_for(me.company_id, b.day, me.user_id, me.role, me.sites));
end $$;

-- Writing to the book

/** Where a worker is after today's moves, worked out the way the app does it: a move only counts from where they were. */
create function private.worker_place(p_company uuid, p_day date, p_worker text) returns text language plpgsql stable set search_path = '' as $$
declare place text; m record;
begin
  select w ->> 'place' into place from public.books b, jsonb_array_elements(b.records -> 'workers') w
    where b.company_id = p_company and w ->> 'id' = p_worker;
  if place is null then
    select w ->> 'place' into place from public.changes c, jsonb_array_elements(c.body -> 'hired') w
      where c.company_id = p_company and c.day = p_day and c.removed_at is null and jsonb_typeof(c.body -> 'hired') = 'array' and w ->> 'id' = p_worker limit 1;
  end if;
  for m in select v ->> 'from' as "from", v ->> 'to' as "to" from public.changes c, jsonb_array_elements(c.body -> 'moves') with ordinality as t (v, n)
    where c.company_id = p_company and c.day = p_day and c.removed_at is null and v ->> 'workerId' = p_worker order by c.seq, n
  loop
    if m."from" = place then place := m."to"; end if;
  end loop;
  return place;
end $$;

/** Why this person can't make this change, or null if they can. */
create function private.refusal(me public.members, p_day date, a jsonb) returns text language plpgsql stable set search_path = '' as $$
declare part text; mark jsonb;
begin
  if jsonb_typeof(a) is distinct from 'object' or jsonb_typeof(a -> 'label') is distinct from 'string' or char_length(a ->> 'label') > 200
    or jsonb_typeof(a -> 'moves') is distinct from 'array' or jsonb_typeof(a -> 'transfers') is distinct from 'array'
    or octet_length(a::text) > 100000 then return 'It could not be read';
  end if;
  if me.role <> 'supervisor' then return null; end if;

  if a -> 'moves' <> '[]'::jsonb or a -> 'transfers' <> '[]'::jsonb
    or exists (select 1 from jsonb_object_keys(a) k where k <> all (array['id', 'by', 'at', 'own', 'lost', 'label', 'moves', 'transfers',
      'marks', 'reported', 'need', 'delivery', 'used', 'bought', 'expense', 'event', 'progress', 'stop', 'spot', 'work']))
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
  return null;
end $$;

/**
 * Adds and takes back changes, and returns the list as it now stands. Sending the same thing twice does nothing, since a
 * phone sends again when a reply gets lost. What isn't allowed is left out and named in `refused`.
 */
create function public.save_changes(p_day date, p_add jsonb default '[]', p_remove text[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.members; b public.books; a jsonb; why text; refused jsonb := '[]'; n int; touched boolean := false;
begin
  select * into me from public.members where user_id = (select auth.uid());
  if not found then raise exception 'not_a_member' using errcode = '42501'; end if;
  if jsonb_typeof(p_add) is distinct from 'array' or jsonb_array_length(p_add) > 500 or cardinality(p_remove) > 2000 then raise exception 'too_much' using errcode = '22023'; end if;
  -- One at a time for a company, so the first to arrive is first on every screen.
  select * into b from public.books where company_id = me.company_id for update;
  if b.day <> p_day then raise exception 'day_closed'; end if;

  for a in select * from jsonb_array_elements(p_add) loop
    if jsonb_typeof(a -> 'id') is distinct from 'string' or char_length(a ->> 'id') not between 1 and 60 then continue; end if;
    why := private.refusal(me, b.day, a);
    if why is not null then
      refused := refused || jsonb_build_object('id', a ->> 'id', 'label', left(coalesce(a ->> 'label', ''), 200), 'why', why);
      continue;
    end if;
    insert into public.changes (company_id, id, day, made_by, by_name, at, body)
    values (me.company_id, a ->> 'id', b.day, me.user_id, me.name,
      least(case when jsonb_typeof(a -> 'at') = 'number' then (a ->> 'at')::numeric else 9e15 end, extract(epoch from now()) * 1000)::bigint,
      a - array['id', 'by', 'at', 'own', 'lost'])
    on conflict do nothing;
    get diagnostics n = row_count; touched := touched or n > 0;
  end loop;

  -- A change taken back before it ever arrived leaves a mark, so it can't turn up later.
  insert into public.changes as c (company_id, id, day, made_by, by_name, at, body, removed_at, removed_by)
  select me.company_id, x, b.day, me.user_id, me.name, 0, '{}', now(), me.user_id
  from (select distinct unnest(p_remove) as x) t where char_length(x) between 1 and 60
  on conflict (company_id, id) do update set removed_at = now(), removed_by = me.user_id
    where c.removed_at is null and c.day = b.day and (me.role <> 'supervisor' or c.made_by = me.user_id);
  get diagnostics n = row_count; touched := touched or n > 0;

  if touched then update public.books set version = version + 1 where company_id = me.company_id returning * into b; end if;
  return jsonb_build_object('version', b.version, 'edition', b.edition, 'refused', refused,
    'list', private.list_for(me.company_id, b.day, me.user_id, me.role, me.sites));
end $$;

create function private.check_records(r jsonb) returns void language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(r) is distinct from 'object' or jsonb_typeof(r -> 'sites') is distinct from 'array' or jsonb_typeof(r -> 'workers') is distinct from 'array'
    or jsonb_typeof(r #> '{cash,bank}') is distinct from 'number' or jsonb_typeof(r #> '{cash,coming}') is distinct from 'array' then
    raise exception 'bad_records' using errcode = '22023';
  end if;
  if octet_length(r::text) > 3000000 then raise exception 'too_much' using errcode = '22023'; end if;
end $$;

/** Swaps the records for new ones and starts today's list again. Owners only. */
create function public.replace_records(p_records jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me public.members;
begin
  select * into me from public.members where user_id = (select auth.uid());
  if me.role is distinct from 'owner' then raise exception 'owners_only' using errcode = '42501'; end if;
  perform private.check_records(p_records);
  update public.books set records = p_records, version = version + 1, edition = edition + 1 where company_id = me.company_id;
  update public.changes c set removed_at = now(), removed_by = me.user_id from public.books b
    where b.company_id = me.company_id and c.company_id = b.company_id and c.day = b.day and c.removed_at is null;
end $$;

-- Companies and people

create function public.today() returns date language sql stable set search_path = '' as $$ select private.book_day() $$;

create function public.create_company(p_company text, p_name text, p_records jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if exists (select 1 from public.members where user_id = me) then raise exception 'already_in_a_company'; end if;
  perform private.check_records(p_records);
  insert into public.companies (name) values (trim(p_company)) returning id into c;
  insert into public.members (user_id, company_id, role, name) values (me, c, 'owner', trim(p_name));
  insert into public.books (company_id, day, records) values (c, private.book_day(), p_records);
end $$;

create function private.owner_company() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if private.my_role() is distinct from 'owner' then raise exception 'owners_only' using errcode = '42501'; end if;
  return private.my_company();
end $$;

/** A code someone can join with, once, within a week. No letters or digits that look alike. */
create function public.create_invite(p_name text, p_role text, p_sites text[] default '{}') returns text language plpgsql security definer set search_path = '' as $$
declare c uuid := private.owner_company(); code text; letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if (select count(*) from public.invites where company_id = c and expires_at > now()) >= 50 then raise exception 'too_many_invites'; end if;
  delete from public.invites where company_id = c and expires_at <= now();
  select string_agg(substr(letters, get_byte(extensions.gen_random_bytes(1), 0) % 32 + 1, 1), '') into code from generate_series(1, 10) g where g is not null;
  insert into public.invites (company_id, code, name, role, sites)
  values (c, code, trim(p_name), p_role, case when p_role = 'supervisor' then p_sites else '{}' end);
  return code;
end $$;

create function public.cancel_invite(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin delete from public.invites where id = p_id and company_id = private.owner_company(); end $$;

create function public.set_member(p_user uuid, p_role text, p_sites text[] default '{}') returns void language plpgsql security definer set search_path = '' as $$
declare c uuid := private.owner_company();
begin
  if p_role not in ('manager', 'supervisor') then raise exception 'bad_role' using errcode = '22023'; end if;
  update public.members set role = p_role, sites = case when p_role = 'supervisor' then p_sites else '{}' end
    where user_id = p_user and company_id = c and role <> 'owner';
  -- Their phone reloads and shows what they may now see.
  update public.books set version = version + 1, edition = edition + 1 where company_id = c;
end $$;

create function public.remove_member(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid := private.owner_company();
begin
  delete from public.members where user_id = p_user and company_id = c and role <> 'owner';
  update public.books set version = version + 1, edition = edition + 1 where company_id = c;
end $$;

create function public.rename_me(p_name text) returns void language sql security definer set search_path = '' as
$$ update public.members set name = trim(p_name) where user_id = (select auth.uid()) $$;

/** Uses up a code. Only one person can win it. */
create function private.take_invite(p_code text, p_user uuid, p_name text) returns void language plpgsql security definer set search_path = '' as $$
declare i public.invites;
begin
  if exists (select 1 from public.members where user_id = p_user) then raise exception 'already_in_a_company'; end if;
  delete from public.invites where code = upper(regexp_replace(p_code, '[^a-zA-Z0-9]', '', 'g')) and expires_at > now() returning * into i;
  if not found then raise exception 'bad_code'; end if;
  insert into public.members (user_id, company_id, role, name, sites) values (p_user, i.company_id, i.role, coalesce(nullif(trim(p_name), ''), i.name), i.sites);
end $$;

/** Joining for someone who already has an account. */
create function public.accept_invite(p_code text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  perform private.take_invite(p_code, (select auth.uid()), '');
end $$;

-- For the edge functions, which hold the service key

create function public.server_peek_invite(p_code text) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('company', c.name, 'name', i.name, 'role', i.role,
    'sites', (select coalesce(jsonb_agg(s ->> 'name'), '[]') from public.books b, jsonb_array_elements(b.records -> 'sites') s where b.company_id = c.id and s ->> 'id' = any (i.sites)))
  from public.invites i join public.companies c on c.id = i.company_id
  where i.code = upper(regexp_replace(p_code, '[^a-zA-Z0-9]', '', 'g')) and i.expires_at > now()
$$;
create function public.server_take_invite(p_code text, p_user uuid, p_name text) returns void language sql set search_path = '' as
$$ select private.take_invite(p_code, p_user, p_name) $$;

/** The whole book of the company this person is in, with the day it should be open for. */
create function public.server_book(p_user uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('company', b.company_id, 'day', b.day, 'today', private.book_day(), 'version', b.version, 'records', b.records,
    'list', private.list_for(b.company_id, b.day, null, 'owner', '{}'))
  from public.members m join public.books b on b.company_id = m.company_id where m.user_id = p_user
$$;
/** Closes the day, unless someone changed or closed it in the meantime. */
create function public.server_open_day(p_company uuid, p_from date, p_version bigint, p_to date, p_records jsonb) returns boolean language plpgsql set search_path = '' as $$
declare old public.books;
begin
  select * into old from public.books where company_id = p_company for update;
  if old.day <> p_from or old.version <> p_version or p_to <= p_from or p_to > private.book_day() then return false; end if;
  insert into public.closed_days (company_id, day, records) values (p_company, old.day, old.records);
  update public.books set day = p_to, records = p_records, version = version + 1, edition = edition + 1 where company_id = p_company;
  return true;
end $$;

-- Nobody can call anything unless it is named here.
revoke execute on all functions in schema public, private from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on all functions in schema public, private to service_role;
grant execute on function public.get_book(), public.save_changes(date, jsonb, text[]), public.replace_records(jsonb), public.today(),
  public.create_company(text, text, jsonb), public.create_invite(text, text, text[]), public.cancel_invite(uuid), public.set_member(uuid, text, text[]),
  public.remove_member(uuid), public.rename_me(text), public.accept_invite(text) to authenticated;
grant execute on function private.my_company(), private.my_role(), private.my_sites(), private.may_photo(text), private.book_day() to authenticated;
