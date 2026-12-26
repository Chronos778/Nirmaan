// A real Postgres, in memory, with the project's own migrations on it. Only the parts Supabase itself provides are stood in for.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readdirSync, readFileSync } from 'node:fs'

const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema extensions; create extension pgcrypto with schema extensions;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text unique, owner_id text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/')) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema auth, storage, extensions, public to anon, authenticated, service_role;
  grant select, insert, delete on storage.objects to authenticated;
  grant all on storage.objects, auth.users to service_role;
  create publication supabase_realtime;
`

export async function database() {
  // Dates and times as text and numbers as numbers, the way the REST API sends them.
  const db = new PGlite({ extensions: { pgcrypto }, parsers: { 20: Number, 1082: (v) => v, 1114: (v) => v, 1184: (v) => v } })
  await db.exec(SUPABASE)
  const dir = new URL('../supabase/migrations/', import.meta.url)
  for (const file of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(file, dir), 'utf8'))

  /** Runs one statement as a signed-in person, or as the server when `who` is 'service'. */
  const as = (who, sql, params = []) => db.transaction(async (tx) => {
    await tx.query(`set local role ${who === 'service' ? 'service_role' : who ? 'authenticated' : 'anon'}`)
    await tx.query(`select set_config('request.uid', $1, true)`, [who && who !== 'service' ? who : ''])
    return (await tx.query(sql, params)).rows
  })

  const shapes = new Map()
  /** Calls a function in `public` with named arguments, as the REST API does. */
  async function rpc(who, name, args = {}) {
    if (!shapes.has(name)) {
      const found = (await db.query(`select p.proargnames as names, p.pronargs as n, p.proretset,
        array(select format_type(t, null) from unnest(p.proargtypes) t) as types
        from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = $1`, [name])).rows[0]
      if (!found) throw Object.assign(new Error('not_found'), { code: '42883' })
      shapes.set(name, found)
    }
    const { names, types } = shapes.get(name)
    const used = Object.keys(args), values = []
    const list = used.map((key, i) => {
      const at = (names ?? []).indexOf(key)
      if (at < 0) throw Object.assign(new Error('bad_argument'), { code: '22023' })
      values.push(types[at] === 'jsonb' ? JSON.stringify(args[key]) : args[key])
      return `"${key}" => $${i + 1}::${types[at]}`
    })
    const [row] = await as(who, `select public."${name}"(${list.join(', ')}) as out`, values)
    return row.out
  }
  return { db, as, rpc }
}
