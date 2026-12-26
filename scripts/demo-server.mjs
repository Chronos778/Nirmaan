// Stands in for Supabase on this computer: the real migrations and server functions, with a made-up company already in them.
// Everything is held in memory and starts afresh each time. It only listens to this computer.
import { build } from 'esbuild'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { ACCOUNTS, COMPANY, records } from './demo-data.mjs'
import { database } from './demo-db.mjs'

export async function startDemo({ port = 54321, seed = true, quiet = false } = {}) {
  let db, people, tokens, files, fail = 0
  const base = `http://127.0.0.1:${port}`

  async function makeUser(email, password, name) {
    if ([...people.values()].some((p) => p.email === email)) return null
    const id = randomUUID()
    await db.db.query('insert into auth.users (id, email) values ($1, $2)', [id, email])
    people.set(id, { id, email, password, name })
    return people.get(id)
  }
  async function reset(empty = !seed) {
    db = await database(); people = new Map(); tokens = new Map(); files = new Map(); fail = 0
    if (empty) return
    const boss = await makeUser(ACCOUNTS.contractor.email, ACCOUNTS.contractor.password, ACCOUNTS.contractor.name)
    const day = await db.rpc(boss.id, 'today')
    await db.rpc(boss.id, 'create_company', { p_company: COMPANY, p_name: boss.name, p_records: await records(day) })
    for (const who of [ACCOUNTS.supervisor, ACCOUNTS.supervisor2]) {
      const code = await db.rpc(boss.id, 'create_invite', { p_name: who.name, p_role: 'supervisor', p_sites: who.sites })
      const them = await makeUser(who.email, who.password, who.name)
      await db.rpc(them.id, 'accept_invite', { p_code: code })
    }
  }

  // The two server functions, as written, with `Deno` stood in for.
  const functions = {}
  for (const name of ['join', 'open-day']) {
    await build({ entryPoints: [`supabase/source/${name}.ts`], bundle: true, format: 'esm', outfile: `node_modules/.cache/demo-${name}.mjs`, logLevel: 'error' })
    globalThis.Deno = { env: { get: (k) => (k === 'SUPABASE_URL' ? base : 'service') }, serve: (handler) => { functions[name] = handler } }
    await import(`../node_modules/.cache/demo-${name}.mjs?${Date.now()}`)
  }

  const session = (p) => {
    const exp = Math.floor(Date.now() / 1000) + 86400
    const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const access_token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: p.id, exp, role: 'authenticated' })}.${randomUUID().replaceAll('-', '')}`
    tokens.set(access_token, p.id)
    return { access_token, token_type: 'bearer', expires_in: 86400, expires_at: exp, refresh_token: access_token, user: user(p) }
  }
  const user = (p) => ({ id: p.id, email: p.email, aud: 'authenticated', role: 'authenticated', user_metadata: { name: p.name }, app_metadata: {}, created_at: new Date().toISOString() })

  const column = (s) => { if (!/^[a-z_]+$/.test(s)) throw Object.assign(new Error('bad_column'), { code: '22023' }); return `"${s}"` }
  const TABLES = ['members', 'invites', 'pulses', 'photos']
  async function table(who, method, name, query, body) {
    if (!TABLES.includes(name)) throw Object.assign(new Error('not_found'), { code: '42P01' })
    const values = [], where = []
    for (const [key, value] of query) {
      if (['select', 'order', 'limit', 'columns'].includes(key)) continue
      const [op, ...rest] = value.split('.')
      values.push(rest.join('.'))
      where.push(`${column(key)} ${{ eq: '=', gt: '>', lt: '<' }[op] ?? '='} $${values.length}`)
    }
    const cols = query.get('select') && query.get('select') !== '*' ? query.get('select').split(',').map(column).join(', ') : '*'
    const clause = where.length ? ` where ${where.join(' and ')}` : ''
    if (method === 'GET') {
      const [by, way] = (query.get('order') ?? '').split('.')
      return db.as(who, `select ${cols} from public.${name}${clause}${by ? ` order by ${column(by)} ${way === 'desc' ? 'desc' : 'asc'}` : ''} limit ${Math.min(1000, +query.get('limit') || 1000)}`, values)
    }
    if (method === 'POST') {
      const keys = Object.keys(body)
      await db.as(who, `insert into public.${name} (${keys.map(column).join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, keys.map((k) => body[k]))
      return []
    }
    if (method === 'PATCH') {
      const keys = Object.keys(body)
      const set = keys.map((k, i) => `${column(k)} = $${values.length + i + 1}`).join(', ')
      return db.as(who, `update public.${name} set ${set}${clause} returning ${cols}`, [...values, ...keys.map((k) => body[k])])
    }
    return db.as(who, `delete from public.${name}${clause} returning ${cols}`, values)
  }

  const server = createServer(async (req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
    const send = (status, body, type = 'application/json') => { res.writeHead(status, { ...cors, 'content-type': type }); res.end(type === 'application/json' ? JSON.stringify(body) : body) }
    if (req.method === 'OPTIONS') return send(200, {})
    try {
      const url = new URL(req.url, base), path = url.pathname
      const chunks = []; for await (const c of req) chunks.push(c)
      const raw = Buffer.concat(chunks)
      const json = () => { try { return raw.length ? JSON.parse(raw.toString()) : {} } catch { return {} } }
      const bearer = req.headers.authorization?.replace(/^Bearer /i, '')
      const who = bearer === 'service' ? 'service' : tokens.get(bearer) ?? null

      // Handles for tests.
      if (path === '/__reset') { await reset(url.searchParams.has('empty')); return send(200, { ok: true }) }
      if (path === '/__offline') { fail = Date.now() + Number(url.searchParams.get('ms') ?? 5000); return send(200, { ok: true }) }
      if (Date.now() < fail) return req.socket.destroy()

      if (path === '/auth/v1/token') {
        const body = json()
        if (url.searchParams.get('grant_type') === 'refresh_token') {
          const p = people.get(tokens.get(body.refresh_token))
          return p ? send(200, session(p)) : send(400, { code: 'refresh_token_not_found', error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' })
        }
        const p = [...people.values()].find((x) => x.email === String(body.email).toLowerCase() && x.password === body.password)
        return p ? send(200, session(p)) : send(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
      }
      if (path === '/auth/v1/signup') {
        const body = json()
        const p = await makeUser(String(body.email).toLowerCase(), body.password, body.data?.name ?? '')
        return p ? send(200, session(p)) : send(422, { code: 'user_already_exists', error_code: 'user_already_exists', msg: 'User already registered' })
      }
      if (path === '/auth/v1/admin/users') {
        const body = json()
        const p = await makeUser(String(body.email).toLowerCase(), body.password, body.user_metadata?.name ?? '')
        return p ? send(200, user(p)) : send(422, { error_code: 'email_exists' })
      }
      if (path.startsWith('/auth/v1/admin/users/') && req.method === 'DELETE') {
        const id = path.split('/').pop(); people.delete(id); await db.db.query('delete from auth.users where id = $1', [id]); return send(200, {})
      }
      if (path === '/auth/v1/user') {
        const p = people.get(who)
        if (!p) return send(401, { code: 'bad_jwt', msg: 'Not signed in' })
        if (req.method === 'PUT') { const { password } = json(); if (password) p.password = password }
        return send(200, user(p))
      }
      if (path === '/auth/v1/logout') { tokens.delete(bearer); return send(204, {}) }
      if (path.startsWith('/auth/v1/')) return send(200, {})

      if (path.startsWith('/functions/v1/')) {
        const fn = functions[path.split('/').pop()]
        if (!fn) return send(404, { error: 'not_found' })
        const out = await fn(new Request(base + path, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : raw }))
        return send(out.status, await out.text(), 'application/json; charset=utf-8')
      }
      if (path.startsWith('/rest/v1/rpc/')) return send(200, await db.rpc(who, path.split('/').pop(), json()) ?? null)
      if (path.startsWith('/rest/v1/')) return send(200, await table(who, req.method, path.split('/').pop(), url.searchParams, json()))

      // Photos.
      if (path.startsWith('/storage/v1/object/sign/photos')) {
        if (req.method === 'GET') return files.has(url.searchParams.get('token')) ? send(200, files.get(url.searchParams.get('token')), 'image/jpeg') : send(404, {})
        const paths = json().paths ?? []
        const seen = new Set((await db.as(who, 'select name from storage.objects where name = any($1)', [paths])).map((r) => r.name))
        return send(200, paths.map((p) => (seen.has(p) ? { path: p, signedURL: `/object/sign/photos/x?token=${encodeURIComponent(p)}`, error: null } : { path: p, signedURL: null, error: 'Not found' })))
      }
      if (path.startsWith('/storage/v1/object/photos')) {
        if (req.method === 'DELETE') {
          const gone = await db.as(who, 'delete from storage.objects where name = any($1) returning name', [json().prefixes ?? []])
          gone.forEach((g) => files.delete(g.name))
          return send(200, gone)
        }
        const name = decodeURIComponent(path.replace('/storage/v1/object/photos/', ''))
        await db.as(who, `insert into storage.objects (bucket_id, name, owner_id) values ('photos', $1, $2)`, [name, who])
        files.set(name, raw)
        return send(200, { Key: `photos/${name}` })
      }
      send(404, { message: 'not_found' })
    } catch (e) {
      const refused = e.code === '42501'
      if (!quiet && !/^[a-z_]+$/.test(e.message)) console.error(req.method, req.url, e.message)
      send(refused ? 403 : 400, { message: e.message, code: e.code ?? 'error' })
    }
  })

  await reset()
  await new Promise((done, stop) => server.once('error', stop).listen(port, '127.0.0.1', done))
  return { server, base, reset, get db() { return db }, close: () => new Promise((done) => server.close(done)) }
}
