import { CAMP, TODAY, TRADES, type Site, type SiteId, type Trade, type Worker } from '../domain/data'
import { daysBetween, weekday } from '../domain/dates'
import { nextWorkday } from '../domain/day'
import type { Lang } from './i18n'
import * as ops from '../domain/ops'

/*
 * The evening call that tells each worker where to come on the next working day.
 * Tomorrow's place is today's last place, the same rule that closes the day.
 */

/** What a worker answered. `missed` never picked up, `silent` picked up and pressed nothing. */
export type Answer = 'calling' | 'coming' | 'cannot' | 'silent' | 'missed'
/** `told` is what the call said, to notice when the plan changed after it. */
export interface Told { answer: Answer; told: string }
export interface Call { worker: Worker; site: Site; /** The site is stopped that day, so the call says to stay away. */ off: boolean; told: string; text: string }

const WEEK: Record<Lang, string[]> = {
  en: ['on Monday', 'on Tuesday', 'on Wednesday', 'on Thursday', 'on Friday', 'on Saturday'],
  hi: ['सोमवार को', 'मंगलवार को', 'बुधवार को', 'गुरुवार को', 'शुक्रवार को', 'शनिवार को'],
  mr: ['सोमवारी', 'मंगळवारी', 'बुधवारी', 'गुरुवारी', 'शुक्रवारी', 'शनिवारी'],
}
const TOMORROW: Record<Lang, string> = { en: 'tomorrow', hi: 'कल', mr: 'उद्या' }
/** Sunday is off, so on a Saturday the next day of work has to be named. */
export function whichDay(lang: Lang) {
  const next = nextWorkday(TODAY)
  return daysBetween(TODAY, next) === 1 ? TOMORROW[lang] : WEEK[lang][weekday(next)]
}

function words(lang: Lang, company: string, name: string, site: string, hour: number, off: boolean) {
  const day = whichDay(lang)
  if (lang === 'hi') return `नमस्ते ${name}। यह ${company} की ओर से कॉल है। ` + (off
    ? `${day} ${site} साइट पर काम बंद है। साइट पर मत आइए। समझ गए तो एक दबाएं।`
    : `${day} सुबह ${hour} बजे ${site} साइट पर काम के लिए आना है। आ रहे हैं तो एक दबाएं। नहीं आ सकते तो दो दबाएं।`)
  if (lang === 'mr') return `नमस्कार ${name}. हा फोन ${company} कडून आहे. ` + (off
    ? `${day} ${site} साईटवर काम बंद आहे. साईटवर येऊ नका. समजले असेल तर एक दाबा.`
    : `${day} सकाळी ${hour} वाजता ${site} साईटवर कामाला यायचे आहे. येणार असाल तर एक दाबा. येऊ शकत नसाल तर दोन दाबा.`)
  return `Hello ${name}. This is a call from ${company}. ` + (off
    ? `There is no work at the ${site} site ${day}. Please do not come to the site. Press 1 if you understood.`
    : `Please come to work at the ${site} site ${day} at ${hour} in the morning. Press 1 if you are coming. Press 2 if you can't come.`)
}

const stays = (state: ops.State) => ops.everyone(state).filter((w) => !ops.isLeaving(state, w))
/** A stop counts today as its first day, so one day left means work starts again. */
const offNext = (state: ops.State, id: SiteId) => (ops.stopped(state, id)?.days ?? 0) > 1

/** Everyone with a site to go to. People at the camp have none yet, and anyone on their last day isn't called. */
export function callList(state: ops.State, lang: Lang, hour: number, company: string): Call[] {
  return ops.sites(state).flatMap((site) => {
    const off = offNext(state, site.id)
    return stays(state).filter((w) => ops.whereIs(state, w) === site.id).map((worker) => ({
      worker, site, off, told: `${nextWorkday(TODAY)} ${site.id} ${off ? 'off' : hour}`,
      text: words(lang, company, worker.name.split(' ')[0], lang === 'en' ? site.name : site.marathi || site.name, hour, off),
    }))
  })
}

export interface Gap { site: Site; trade: Trade; short: number; free: Worker[] }
/** Trades left short by the people who said no, and who is free at the camp to fill in. Nobody is offered twice. */
export function gaps(state: ops.State, cannot: ReadonlySet<number>): Gap[] {
  const free = stays(state).filter((w) => ops.whereIs(state, w) === CAMP.id)
  return ops.sites(state).filter((s) => !offNext(state, s.id)).flatMap((site) => TRADES.flatMap((trade) => {
    const crew = stays(state).filter((w) => ops.whereIs(state, w) === site.id && w.trade === trade)
    const out = crew.filter((w) => cannot.has(w.id)).length
    const short = Math.min(out, site.need[trade] - crew.length + out)
    if (short <= 0) return []
    const able = [...free.filter((w) => w.trade === trade), ...free.filter((w) => w.trade !== trade && w.also === trade)].slice(0, short)
    for (const w of able) free.splice(free.indexOf(w), 1)
    return [{ site, trade, short, free: able }]
  }))
}

/** A made-up answer for people without a real phone set up. The same person always gives the same one. */
export const pretend = (id: number): Answer => (id % 13 === 5 ? 'cannot' : id % 11 === 7 ? 'missed' : 'coming')
