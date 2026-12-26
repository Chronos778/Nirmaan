// Prioritised operational decisions, one-action fix planning, selective undo deps, and impact previews.
import { TRADES, TRADE_NAME, type Item, type SiteId, type Trade , ITEM_NAME } from '../data'
import { shortDate } from '../dates'
import { add, count, dayCount, listOf, qty, rupees, site, sites, type Entry, type State } from './core'
import { cell, everyone, headcount, stakes, stopped, suggest, withMoves } from './people'
import { items } from './book'
import { stockAt, stockSource, withStock } from './stock'
import { actionCost, cashbook, cashWhy, finishDate, project, ratesOf, weeklyWages } from './finance'

// What needs deciding

export type SiteDecision =
  | { kind: 'gap'; site: SiteId; trade: Trade; short: number; cost: number }
  | { kind: 'stock'; site: SiteId; item: Item; short: number }
export type Decision = SiteDecision | { kind: 'cash'; short: number; day: string }

export function siteDecisions(state: State, only?: SiteId): SiteDecision[] {
  const list = sites(state).filter((s) => !s.handedOver && (!only || s.id === only))
  const gaps = list.flatMap((s) => TRADES.map((trade) => ({
    kind: 'gap' as const, site: s.id, trade, short: cell(state, s.id, trade).short, cost: stakes(state, s.id, trade).cost,
  }))).filter((g) => g.short > 0).sort((a, b) => b.cost - a.cost)
  const stock = list.flatMap((s) => items(state).map((item) => ({
    kind: 'stock' as const, site: s.id, item, short: stockAt(state, s.id, item)?.short ?? 0,
  }))).filter((c) => c.short > 0)
  return [...gaps, ...stock]
}
export function decisions(state: State): Decision[] {
  const { first } = cashbook(state)
  return [
    ...(first ? [{ kind: 'cash' as const, short: -first.balance, day: first.day }] : []),
    ...siteDecisions(state),
  ]
}

/**
 * Every fix a site can get right now, as one action with one undo. Worked out one at a time,
 * so nobody is sent twice and nothing is taken from a site that would then go short.
 */
export function fixAll(state: State, id: SiteId) {
  let s = state
  for (const d of siteDecisions(state, id)) {
    if (d.kind === 'gap') s = withMoves(s, id, d.trade, suggest(s, id, d.trade))
    else {
      const from = stockSource(s, id, d.item)
      if (from) s = withStock(s, from.id, id, d.item, d.short)
    }
  }
  const steps = s.slice(state.length)
  const moves = steps.flatMap((a) => a.moves), transfers = steps.flatMap((a) => a.transfers)
  if (!steps.length) return null
  const parts = [
    ...(moves.length ? [`${moves.length} ${moves.length === 1 ? 'worker' : 'workers'}`] : []),
    ...(transfers.length ? [`${transfers.length} ${transfers.length === 1 ? 'load' : 'loads'}`] : []),
  ]
  const after = add(state, `${listOf(parts)} to ${site(state, id).name}`, { moves, transfers })
  return { after, what: listOf(parts), steps: steps.length, cost: actionCost(after.at(-1)!), left: siteDecisions(after, id).length }
}

/** Later changes that only make sense while this one stands. */
export function dependents(state: readonly Entry[], id: string): Entry[] {
  const idx = state.findIndex((a) => a.id === id)
  if (idx < 0) return []
  const target = state[idx]
  const addedSites = new Set((target.opened ? [target.opened.id] : []) as SiteId[])
  const addedWorkers = new Set((target.hired ?? []).map((w) => w.id))
  const addedBills = new Set(target.bill ? [target.bill.id] : [])
  // A site or worker added today takes everything recorded for it along.
  if (!addedSites.size && !addedWorkers.size && !addedBills.size) return []
  return state.slice(idx + 1).filter((a) =>
    (a.reported && addedSites.has(a.reported))
    || (a.need && addedSites.has(a.need.site))
    || (a.delivery && addedSites.has(a.delivery.site))
    || (a.used && addedSites.has(a.used.site))
    || (a.bought && addedSites.has(a.bought.site))
    || (a.expense && addedSites.has(a.expense.site))
    || (a.progress && addedSites.has(a.progress.site))
    || (a.stop && addedSites.has(a.stop.site))
    || (a.spot && addedSites.has(a.spot.site))
    || (a.work && addedSites.has(a.work.site))
    || (a.left && addedWorkers.has(a.left.workerId))
    || (a.payment && addedBills.has(a.payment.id))
    || (a.billPaid && addedBills.has(a.billPaid.id))
    || a.moves.some((m) => addedWorkers.has(m.workerId) || addedSites.has(m.to) || (m.from !== 'camp' && addedSites.has(m.from)))
    || a.transfers.some((t) => addedSites.has(t.from) || addedSites.has(t.to))
    || (a.marks ?? []).some((m) => addedWorkers.has(m.workerId)),
  )
}

/** Plain list of what else changes between two states. Shown before anything is confirmed. Without `money` it leaves costs out. */
export function consequences(before: State, after: State, money = true): { text: string; bad: boolean; why?: string }[] {
  const out: { text: string; bad: boolean; why?: string }[] = []
  // New rates touch every site a little. What matters is Saturday's total and the bank.
  const paid = ratesOf(before) !== ratesOf(after)
  if (paid && money) out.push({ text: `This week's wages come to ${rupees(weeklyWages(after))}, ${weeklyWages(after) >= weeklyWages(before) ? 'up' : 'down'} from ${rupees(weeklyWages(before))}`, bad: false })
  for (const s of paid ? [] : sites(after)) {
    // A site that starts with this change has nothing to compare with.
    const old = sites(before).some((x) => x.id === s.id)
    const stop = stopped(after, s.id)
    if (stop && stop.days !== stopped(before, s.id)?.days) {
      out.push({ text: `${s.name} stops for ${dayCount(stop.days)}. Its ${headcount(after, s.id)} people are paid for today and free to send`, bad: true })
    }
    const nobody = !old && !everyone(after).length
    if (nobody) {
      const n = TRADES.reduce((sum, t) => sum + cell(after, s.id, t).short, 0)
      if (n) out.push({ text: `${s.name} needs ${n} ${n === 1 ? 'person' : 'people'}. You can add your workers next`, bad: false })
    }
    for (const t of nobody ? [] : TRADES) {
      const a = old ? cell(before, s.id, t).short : 0, b = cell(after, s.id, t).short
      const now = cell(after, s.id, t), why = `${now.need} needed, ${now.crew.length} there.`
      if (b > a) out.push({ text: `${s.name} will be ${count(b, t)} short. ${stakes(after, s.id, t).risk}`, bad: true, why })
      if (b < a && !stop) out.push(b ? { text: `${s.name} is still ${count(b, t)} short`, bad: true, why } : { text: `${s.name} has all its ${TRADE_NAME[t][1]}`, bad: false })
    }
    for (const i of items(after)) {
      const b = stockAt(after, s.id, i)
      if (!b) continue
      const a = { short: old ? stockAt(before, s.id, i)?.short ?? 0 : 0 }
      if (b.short > a.short) out.push({ text: `${s.name} runs out of ${ITEM_NAME[i].toLowerCase()} before ${b.truck}, ${qty(b.short, i)} short`, bad: true })
      if (b.short < a.short) out.push({ text: b.short ? `${s.name} is still ${qty(b.short, i)} short` : `${s.name} has enough ${ITEM_NAME[i].toLowerCase()} until ${b.truck}`, bad: b.short > 0 })
    }
    if (!old) continue
    const p = project(before, s.id), q = project(after, s.id)
    if (money && q.today !== p.today) {
      out.push({ text: `${s.name} costs ${rupees(Math.abs(q.today - p.today))} ${q.today > p.today ? 'more' : 'less'}`, bad: false })
    }
    if (!money && q.done !== p.done) out.push({ text: `${s.name} is ${q.done}% built`, bad: false })
    if (money && (q.spentPct !== p.spentPct || q.done !== p.done)) {
      const over = q.spentPct - q.done > 5
      out.push({ text: `${s.name} is ${q.done}% built with ${q.spentPct}% of the budget spent`, bad: over, ...(over && { why: 'Money is being spent faster than the work is getting done.' }) })
    }
    const f = finishDate(before, s.id), g = finishDate(after, s.id)
    if (f.likely !== g.likely) {
      out.push(g.finished ? { text: `${s.name} is finished`, bad: false } : g.likely
        ? { text: `${s.name} should now finish around ${shortDate(g.likely, true)}${g.late! > 0 ? `, ${g.late} days late` : ', on time'}`, bad: g.late! > 0, ...(g.late! > 0 && { why: 'Worked out from how fast the work has gone so far, against the handover date.' }) }
        : { text: `${s.name} has no finish date without progress`, bad: true })
    }
  }
  if (!money) return out
  const cash = (s: State) => {
    const { first, lowest } = cashbook(s)
    if (!first) return `Lowest cash becomes ${rupees(lowest.balance)}, ${lowest.day}`
    return `Cash runs out: ${rupees(-first.balance)} short on ${first.day}${lowest === first ? '' : `, ${rupees(-lowest.balance)} by ${lowest.day}`}`
  }
  if (cash(before) !== cash(after)) {
    const was = cashbook(before).first, now = cashbook(after).first
    // A shortfall that was there already must not look like the work of this change.
    if (was && now && was.day === now.day) {
      const by = now.balance - was.balance
      out.push({ text: `Cash was already short before this. It is now ${rupees(-now.balance)} short on ${now.day === 'Today' ? 'today' : now.day}, ${rupees(Math.abs(by))} ${by > 0 ? 'less' : 'more'}`, bad: by < 0, why: cashWhy(after) })
    } else out.push({ text: cash(after), bad: !!now, why: cashWhy(after) })
  }
  return out
}
