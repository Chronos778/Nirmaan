/** Shared by the functions that run on the server. */
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void }

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })

/** An answer for the person, in a word the app knows how to put. */
export class Refuse extends Error {
  constructor(readonly status: number, readonly code: string) { super(code) }
}

export function serve(work: (body: Record<string, unknown>, req: Request) => Promise<unknown>, most = 10_000) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    try {
      if (req.method !== 'POST') throw new Refuse(405, 'post_only')
      const text = await req.text()
      if (text.length > most) throw new Refuse(413, 'too_much')
      let body: unknown
      try { body = text ? JSON.parse(text) : {} } catch { throw new Refuse(400, 'not_json') }
      if (!body || typeof body !== 'object') throw new Refuse(400, 'not_json')
      return reply(200, await work(body as Record<string, unknown>, req))
    } catch (e) {
      if (e instanceof Refuse) return reply(e.status, { error: e.code })
      console.error(e)
      return reply(500, { error: 'server' })
    }
  })
}

const url = () => Deno.env.get('SUPABASE_URL')!, key = () => Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

/** Calls the project's own API as the server. */
export async function api(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const r = await fetch(`${url()}${path}`, {
    method: init.method ?? 'POST', headers: { apikey: key(), authorization: `Bearer ${init.token ?? key()}`, 'content-type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const text = await r.text()
  return { ok: r.ok, status: r.status, data: text ? JSON.parse(text) : null }
}
export async function rpc<T>(name: string, body: unknown): Promise<T> {
  const r = await api(`/rest/v1/rpc/${name}`, { body })
  if (r.ok) return r.data as T
  if (['bad_code', 'already_in_a_company'].includes(r.data?.message)) throw new Refuse(400, r.data.message)
  throw new Error(`${name}: ${JSON.stringify(r.data)}`)
}

// Each has its own free allowance, so when one is used up, busy or withdrawn the next still answers.
const MODELS = ['gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']

/** Asks Google's models in turn and hands back the parts of the first answer. */
export async function gemini(key: string, body: unknown): Promise<{ text?: string; functionCall?: { name: string; args?: object } }[]> {
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: AbortSignal.timeout(12_000),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body),
    }).catch(() => null)
    if (r?.ok) return (await r.json())?.candidates?.[0]?.content?.parts ?? []
    if (r && ![404, 429, 500, 503].includes(r.status)) throw new Error(`${model}: ${r.status} ${(await r.text()).slice(0, 300)}`)
  }
  // A slow or busy listener is something to try again, not a fault.
  throw new Refuse(429, 'busy')
}
