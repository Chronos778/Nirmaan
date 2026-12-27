import type { Dataset } from '../../src/domain/data'
import { rollTo } from '../../src/domain/day'
import type { Entry } from '../../src/domain/ops'
import { api, Refuse, rpc, serve } from './http'

/** Closes the last open day and opens today's. The first phone of the morning asks for it, whoever is holding it. */
serve(async (_, req) => {
  const token = req.headers.get('authorization')?.replace(/^Bearer /i, '')
  const user = token ? await api('/auth/v1/user', { method: 'GET', token }) : null
  if (!user?.ok) throw new Refuse(401, 'not_signed_in')

  for (let i = 0; i < 4; i++) {
    const b = await rpc<{ company: string; day: string; today: string; version: number; records: Dataset; list: Entry[] } | null>('server_book', { p_user: user.data.id })
    if (!b) throw new Refuse(403, 'not_a_member')
    if (b.day >= b.today) return { day: b.day }
    const records = rollTo(b.records, b.day, b.list, b.today)
    if (await rpc<boolean>('server_open_day', { p_company: b.company, p_from: b.day, p_version: b.version, p_to: b.today, p_records: records })) return { day: b.today }
  }
  throw new Error('The book kept changing')
})
