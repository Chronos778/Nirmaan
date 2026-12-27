/*
 * Turns what the listener understood into something the app can show and the person can confirm. The listener is a
 * machine guessing, so every id and number is checked here, and nothing on this page saves or calls anyone.
 */
import { EXPENSE_KINDS, ITEM_NAME, KIND_NAME, STOP_REASONS, TODAY, TRADES, TRADE_NAME, type Site, type SiteId, type Trade, type Worker } from '../domain/data'
import { daysBetween, shortDate } from '../domain/dates'
import { readHeard } from './heard'
import type { Lang } from '../services/i18n'
import * as ops from '../domain/ops'
import { cleanPhone } from '../app/reach'
import { lastDate } from '../domain/settle'
import type { Sheet } from '../app/shared'

export interface Where { state: ops.State; sites: readonly Site[]; money: boolean; office: boolean }
export type Plan =
  | { kind: 'change'; next: ops.State; notes: string[] }
  | { kind: 'call'; lang: Lang; message: string; people: Worker[]; stop: ops.State | null }
  | { kind: 'sheet'; sheet: Sheet; say: string }
  | { kind: 'answer'; lines: string[]; sheet?: Sheet }
  | { kind: 'sorry'; why: string }

class No extends Error {}
const no = (why: string): never => { throw new No(why) }

/** The names and ids the listener may choose from: only what this person can see on screen. */
export function known({ state, sites, money }: Where) {
  return {
    sites: sites.map((s) => ({ id: s.id, name: s.name, marathi: s.marathi })),
    workers: ops.everyone(state).map((w) => ({ id: w.id, name: w.name, trade: w.trade, site: ops.whereIs(state, w) })),
    items: ops.items(state).map((id) => ({ id, name: ITEM_NAME[id] })),
    payments: money ? ops.payments(state).map((p) => ({ id: p.id, what: p.what, amount: p.amount, inDays: p.inDays })) : [],
  }
}

type Said = Record<string, unknown>
const str = (v: unknown, most = 60) => (typeof v === 'string' ? v.trim().slice(0, most) : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

export function plan(raw: unknown, where: Where): Plan {
  try { return work((raw ?? {}) as Said, where) } catch (e) {
    if (e instanceof No) return { kind: 'sorry', why: e.message }
    throw e
  }
}

function work(said: Said, where: Where): Plan {
  const { state, sites, money, office } = where
  const what = str(said.do)
  const people = (Array.isArray(said.people) ? said.people : []) as Said[]
  const change = (next: ops.State, notes: string[] = []): Plan => (next.length > state.length ? { kind: 'change', next, notes } : no('That is already how it is. Nothing to change.'))
  const officeOnly = () => { if (!office) no('Only the office can do that.') }
  const moneyOnly = () => { if (!money) no('Only the office can see or change money.') }

  const named = str(said.site)
  const siteOf = (id: string) => sites.find((s) => s.id === id)
  const theSite = (id = named) => siteOf(id) ?? (!id && sites.length === 1 ? sites[0] : no('Say which site.'))
  const worker = (p: Said | undefined): Worker => {
    if (!p) return no('Say which worker.')
    const could = ops.everyone(state).filter((w) => Array.isArray(p.ids) && p.ids.includes(w.id))
    const name = str(p.said) || 'that name'
    if (!could.length) return no(`I found no worker called ${name}.`)
    if (could.length > 1) return no(`More than one worker could be ${name}: ${could.slice(0, 5).map((w) => `${w.name} (${ops.placeName(state, ops.whereIs(state, w))})`).join(', ')}. Say the full name.`)
    return could[0]
  }
  const trade = (): Trade | undefined => TRADES.find((t) => t === said.trade)
  const item = () => ops.items(state).find((i) => i === said.item) ?? no('Say which material: cement, steel, blocks or one of yours.')
  const amount = () => { const n = Math.round(num(said.amount) ?? 0); return n > 0 && n <= 1e9 ? n : no('Say how much money.') }
  const count = () => { const n = Math.round(num(said.qty) ?? 0); return n > 0 && n <= 1e6 ? n : no('Say how many.') }
  const date = () => { const d = str(said.date, 10); return /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && d >= TODAY && d <= lastDate() ? d : '' }
  const payment = () => ops.payments(state).find((p) => p.id === said.payment) ?? no('I could not tell which payment. Say what it is for.')

  switch (what) {
    case 'attendance': {
      const got = readHeard(said, sites.map((s) => ({ id: s.id, crew: ops.everyone(state).filter((w) => ops.whereIs(state, w) === s.id) })))
      if (got === 'no_site') return no('Say which site too.')
      if (got === 'nothing') return no('I did not catch who came.')
      return { kind: 'sheet', sheet: { kind: 'attendance', site: got.site, heard: got }, say: `Check the ticks for ${theSite(got.site).name}, then press Send.` }
    }
    case 'add_worker': {
      officeOnly()
      const name = str(said.name)
      if (name.length < 2) no('Say the name of the new worker.')
      const t = trade() ?? no(`Say ${name}'s trade too: mason, carpenter, bar bender, electrician, plumber or helper.`)
      return change(ops.withHire(state, name, t, siteOf(named)?.id ?? 'camp', cleanPhone(str(said.phone, 20)) || undefined))
    }
    case 'edit_worker': {
      officeOnly()
      const w = worker(people[0]), name = str(said.name), phone = cleanPhone(str(said.phone, 20)), rate = Math.round(num(said.amount) ?? 0), t = trade()
      const to = { ...(name.length > 1 && name !== w.name ? { name } : {}), ...(t && t !== w.trade ? { trade: t } : {}), ...(phone ? { phone } : {}), ...(rate >= 100 && rate <= 10_000 ? { rate } : {}) }
      if (!Object.keys(to).length) no(`Say what to change for ${w.name}.`)
      return change(ops.withWorkerEdit(state, w.id, to), [Object.entries(to).map(([k, v]) => `${k}: ${v}`).join(', ')])
    }
    case 'remove_worker': officeOnly(); return change(ops.withWorkerRemoved(state, worker(people[0]).id), ['This removes them from the company list.'])
    case 'advance': { moneyOnly(); const n = Math.min(amount(), 1e6); return change(ops.withAdvance(state, worker(people[0]).id, n)) }
    case 'move_workers': {
      const to = theSite(str(said.to) || named), t = trade()
      let next: ops.State = state
      const notes: string[] = []
      if (people.length) {
        for (const p of people) {
          const w = worker(p), from = ops.whereIs(next, w)
          if (from === to.id) notes.push(`${w.name} is already at ${to.name}.`)
          else if (!ops.canMove(next, w)) notes.push(`${w.name} can't be moved: marked absent, or their site has not sent attendance.`)
          else if (ops.travelMin(next, from, to.id) > ops.SAME_DAY) notes.push(`${w.name} is too far to reach ${to.name} today.`)
          else next = ops.withMoves(next, to.id, t ?? ops.tryMove(next, w.id, to.id).as, [w.id])
        }
      } else {
        if (!t) no('Say who to send, or how many of which trade.')
        const wanted = count(), ids: number[] = []
        while (ids.length < wanted) {
          const best = ops.candidates(state, to.id, t!, ids).find((c) => !ids.includes(c.worker.id) && c.from !== to.id && !c.leavesShort)
          if (!best) break
          ids.push(best.worker.id)
        }
        if (ids.length < wanted) notes.push(`Only ${ids.length} of ${wanted} can go without leaving another site short.`)
        if (ids.length) next = ops.withMoves(state, to.id, t!, ids)
      }
      return next === state ? no(notes.join(' ') || 'Nobody can be sent.') : change(next, notes)
    }
    case 'need_people': {
      const s = theSite(), t = trade() ?? no('Say which trade.'), more = Math.round(num(said.qty) ?? 0)
      if (!more || Math.abs(more) > 500) no('Say how many more or fewer.')
      if (ops.stopped(state, s.id)) no(`${s.name} is stopped, so it needs nobody until work starts again.`)
      return change(ops.withNeed(state, s.id, t, Math.max(more, -ops.cell(state, s.id, t).need)))
    }
    case 'add_site': {
      officeOnly()
      const kind = (Object.keys(KIND_NAME) as Site['kind'][]).find((k) => k === str(said.kind).toLowerCase())
      const budget = Math.round(num(said.amount) ?? 0)
      return {
        kind: 'sheet', say: 'Pick its place on the map, check the rest, then confirm.',
        sheet: { kind: 'start', draft: { name: str(said.name, 24) || undefined, kind, budget: budget > 0 ? budget : undefined, finish: date() || undefined } },
      }
    }
    case 'stop_work': case 'restart_work': {
      const stopping = what === 'stop_work'
      const all = named === 'all' ? sites : [theSite()]
      const days = stopping ? Math.min(60, Math.max(1, Math.round(num(said.days) ?? 1))) : 0
      const why = STOP_REASONS.find((r) => r.toLowerCase() === str(said.kind).toLowerCase()) ?? 'Other'
      let next: ops.State = state
      for (const s of all) {
        const now = ops.stopped(state, s.id)
        if (stopping ? !s.handedOver && !(now?.days === days && now.why === why) : !!now) next = ops.withStop(next, s.id, stopping ? why : now!.why, days)
      }
      return change(next)
    }
    case 'progress': {
      const s = theSite(), done = Math.round(num(said.qty) ?? -1)
      if (done < 0 || done > 100) no('Say how much is built, from 0 to 100 percent.')
      return done === ops.project(state, s.id).done ? no(`${s.name} is already ${done}% built.`) : change(ops.withProgress(state, s.id, done))
    }
    case 'todays_work': {
      const s = theSite(), text = str(said.name)
      return change(text.length > 1 ? ops.withWork(state, s.id, text) : no('Say what the work is.'))
    }
    case 'material_arrived': {
      const s = theSite(), i = item(), n = count(), paid = money ? Math.max(0, Math.round(num(said.amount) ?? 0)) : 0
      const plan = ops.stockAt(state, s.id, i) ? undefined : { perDay: ops.guessUse(n), days: ops.TRUCK_EVERY }
      return change(ops.withBought(state, s.id, i, n, paid, plan))
    }
    case 'material_used': {
      const s = theSite(), i = item(), n = count(), k = ops.stockAt(state, s.id, i) ?? no(`${s.name} has none of that.`)
      return n > k.have ? no(`${s.name} only has ${ops.qty(k.have, i)}.`) : change(ops.withUse(state, s.id, i, n))
    }
    case 'send_material': {
      const to = theSite(str(said.to)), i = item()
      const from = siteOf(named) ?? ops.stockSource(state, to.id, i) ?? no('Say which site to take it from.')
      if (from.id === to.id) no('Say two different sites.')
      const n = count(), have = ops.stockAt(state, from.id, i)?.have ?? 0
      return n > have ? no(`${from.name} only has ${ops.qty(have, i)}.`) : change(ops.withStock(state, from.id, to.id, i, n))
    }
    case 'truck_delay': {
      const s = theSite(), i = item(), k = ops.stockAt(state, s.id, i) ?? no(`${s.name} has no ${i} delivery listed.`)
      const days = Math.round(num(said.days) ?? 0)
      if (!days || Math.abs(days) > 60) no('Say how many days late or early.')
      return change(ops.withDelay(state, s.id, i, Math.max(days, 1 - k.days)))
    }
    case 'add_bill': {
      moneyOnly()
      const name = str(said.name, 40), d = date()
      if (name.length < 2) no('Say what the bill is for.')
      const inDays = d ? daysBetween(TODAY, d) : Math.round(num(said.days) ?? 2)
      if (inDays < 0 || inDays > 90) no('Bills can be dated up to 90 days ahead.')
      return change(ops.withBill(state, name, said.direction === 'receive' ? amount() : -amount(), inDays, siteOf(named)?.id))
    }
    case 'add_expense': {
      const s = theSite(), kind = EXPENSE_KINDS.find((k) => k.toLowerCase() === str(said.kind).toLowerCase()) ?? 'Other'
      return change(ops.withExpense(state, s.id, kind, amount()))
    }
    case 'bill_paid': { moneyOnly(); const p = payment(); return change(ops.withBillPaid(state, p.id, num(said.amount) ? amount() : Math.abs(p.amount))) }
    case 'delay_payment': {
      moneyOnly()
      const p = payment(), days = Math.round(num(said.days) ?? 0)
      if (!days || Math.abs(days) > 60) no('Say by how many days.')
      return change(ops.withLatePayment(state, p.id, Math.max(days, -p.inDays)))
    }
    case 'set_bank': moneyOnly(); return change(ops.withBank(state, amount()))
    case 'hand_over': {
      officeOnly()
      const s = theSite()
      if (s.handedOver) no(`${s.name} is already handed over.`)
      const done = ops.project(state, s.id).done
      return change(ops.withHandover(state, s.id), done < 100 ? [`Only ${done}% is recorded as built. Handing over sets it to 100%.`] : [])
    }
    case 'reopen': { officeOnly(); const s = theSite(); return s.handedOver ? change(ops.withReopened(state, s.id)) : no(`${s.name} is not handed over.`) }
    case 'add_date': {
      const title = str(said.name, 40), d = date()
      if (title.length < 2) no('Say what the date is for.')
      if (!d) no('Say which date.')
      return change(ops.withEvent(state, d, title, siteOf(named)?.id ?? (office ? undefined : theSite().id)))
    }
    case 'announce': {
      officeOnly()
      const message = str(said.message, 420), lang = (['en', 'hi', 'mr'] as const).find((l) => l === said.lang) ?? 'hi'
      if (message.length < 4) no('Say what the workers should be told.')
      const some = people.length ? people.map(worker) : null
      const only = siteOf(named)
      const who = (some ?? ops.everyone(state).filter((w) => !only || ops.whereIs(state, w) === only.id)).filter((w) => !ops.isLeaving(state, w))
      if (!who.length) no('There is nobody to call.')
      let stop: ops.State = state
      if (said.stopWork === true && !some) for (const s of only ? [only] : sites) if (!s.handedOver && !ops.stopped(state, s.id)) stop = ops.withStop(stop, s.id, /rain|बारिश|पाऊस/i.test(`${message} ${str(said.heard, 300)}`) ? 'Rain' : 'Other', 1)
      return { kind: 'call', lang, message, people: who, stop: stop === state ? null : stop }
    }
    case 'work_calls': officeOnly(); return { kind: 'sheet', sheet: { kind: 'calls' }, say: 'Check who will be called, then press Call.' }
    case 'question': return answer(said, where, siteOf(named), people.length ? worker(people[0]) : undefined)
    case 'open_screen': return screen(said, where, siteOf(named), people.length ? worker(people[0]) : undefined)
    default: return no('I did not understand that. Try saying it another way.')
  }
}

function answer(said: Said, { state, sites, money }: Where, one: Site | undefined, who: Worker | undefined): Plan {
  const topic = said.topic, list = one ? [one] : sites
  const crew = (id: SiteId) => ops.everyone(state).filter((w) => ops.whereIs(state, w) === id)
  if (topic === 'worker' || who) {
    const w = who ?? no('Say which worker.')
    return { kind: 'answer', sheet: { kind: 'person', id: w.id }, lines: [`${w.name}, ${TRADE_NAME[w.trade][0]}`, `At ${ops.placeName(state, ops.whereIs(state, w))}, ${ops.statusOf(state, w) === 'absent' ? 'absent' : ops.statusOf(state, w) === 'half' ? 'half day' : 'present'} today`, ...(w.phone ? [w.phone] : [])] }
  }
  switch (topic) {
    case 'attendance': return {
      kind: 'answer', lines: list.map((s) => {
        const all = crew(s.id), out = all.filter((w) => !ops.isIn(state, w))
        return `${s.name}: ${all.length - out.length} of ${all.length} in${out.length ? `. Absent: ${out.map((w) => w.name).join(', ')}` : ''}${ops.hasReported(state, s.id) ? '' : ' (attendance not sent yet)'}`
      }),
    }
    case 'money': {
      if (!money) no('Only the office can see money.')
      const { lowest, first } = ops.cashbook(state)
      return {
        kind: 'answer', sheet: { kind: 'cash' }, lines: [
          `Bank ${ops.rupees(ops.bankOf(state))}. After today ${ops.rupees(ops.cashToday(state))}.`,
          first ? `Money runs short ${first.day}, for ${first.what}.` : `It lasts for everything listed. Lowest ${ops.rupees(lowest.balance)}, ${lowest.day}.`,
        ],
      }
    }
    case 'payments': {
      if (!money) no('Only the office can see money.')
      const due = [...ops.payments(state)].sort((a, b) => a.inDays - b.inDays).slice(0, 6)
      return { kind: 'answer', sheet: { kind: 'payment' }, lines: due.length ? due.map((p) => `${p.what}: ${ops.rupees(Math.abs(p.amount))} ${p.amount < 0 ? 'to pay' : 'coming in'}, ${ops.dateLabel(p.inDays)}`) : ['No payments are listed.'] }
    }
    case 'shortage': {
      const lines = list.flatMap((s) => TRADES.flatMap((t) => { const c = ops.cell(state, s.id, t); return c.short ? [`${s.name}: short ${ops.count(c.short, t)}`] : [] }))
      return { kind: 'answer', lines: lines.length ? lines : [`Nobody is short${one ? ` at ${one.name}` : ''}.`] }
    }
    case 'stock': {
      const items = ops.items(state).filter((i) => !said.item || i === said.item)
      const lines = list.flatMap((s) => items.flatMap((i) => { const k = ops.stockAt(state, s.id, i); return k ? [`${s.name}: ${ops.qty(k.have, i)}${i === 'blocks' ? '' : ` ${i}`}, ${k.short ? `short before the truck ${k.truck}` : `truck ${k.truck}`}`] : [] }))
      return { kind: 'answer', lines: lines.length ? lines.slice(0, 12) : ['No material is recorded there.'] }
    }
    case 'progress': return {
      kind: 'answer', lines: list.map((s) => {
        const f = ops.finishDate(state, s.id)
        return `${s.name}: ${ops.project(state, s.id).done}% built, handover ${shortDate(f.planned)}${(f.late ?? 0) > 0 ? `, likely ${f.late} days late` : ''}`
      }),
    }
    default: return no('I can answer about attendance, money, payments, who is short, material, progress or a worker.')
  }
}

function screen(said: Said, { money, office }: Where, one: Site | undefined, who: Worker | undefined): Plan {
  const open = (sheet: Sheet, say = 'Opened.'): Plan => ({ kind: 'sheet', sheet, say })
  const shut = (ok: boolean, sheet: Sheet) => (ok ? open(sheet) : no('Only the office can open that.'))
  switch (said.screen) {
    case 'site': return one ? open({ kind: 'place', place: one.id }) : no('Say which site.')
    case 'worker': return who ? open({ kind: 'person', id: who.id }) : no('Say which worker.')
    case 'attendance': return open(one ? { kind: 'attendance', site: one.id } : { kind: 'who' })
    case 'money': return shut(money, { kind: 'cash' })
    case 'bill': return shut(money, { kind: 'bill' })
    case 'rates': return shut(money, { kind: 'rates' })
    case 'summary': return open({ kind: 'summary' })
    case 'reports': return shut(office, { kind: 'data' })
    case 'contacts': return open({ kind: 'contacts' })
    case 'calls': return shut(office, { kind: 'calls' })
    case 'team': return shut(office, { kind: 'team' })
    case 'import': return shut(office, { kind: 'import' })
    case 'register': return open({ kind: 'register' })
    case 'account': return open({ kind: 'account' })
    case 'calendar_date': return open({ kind: 'date' })
    case 'todo': return open({ kind: 'todo' })
    case 'whatsapp': return open({ kind: 'whatsapp' })
    default: return open({ kind: 'report' })
  }
}

/** The words a worker hears for an announcement, with who is calling and how to say it was heard. */
export function spoken(lang: Lang, company: string, message: string) {
  const [hello, press] = {
    en: [`Hello. This is a call from ${company}.`, 'Press 1 if you understood.'],
    hi: [`नमस्ते। यह ${company} की ओर से कॉल है।`, 'समझ गए तो एक दबाएं।'],
    mr: [`नमस्कार. हा फोन ${company} कडून आहे.`, 'समजले असेल तर एक दाबा.'],
  }[lang]
  return `${hello} ${message} ${press}`.slice(0, 600)
}
