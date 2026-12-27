/*
 * The backup when the listener can't be reached: the everyday commands, matched word by word with no AI.
 * It gives the same shape the listener does, so `plan` checks it and the person confirms it the same way.
 * shortcut: fixed phrases only, mostly English. Anything else asks the person to use the buttons.
 */
import { TRADES, type Item, type Site, type Trade, type Worker } from '../domain/data'
import type { Lang } from '../services/i18n'

export interface Names { sites: readonly Pick<Site, 'id' | 'name' | 'marathi'>[]; workers: readonly Pick<Worker, 'id' | 'name'>[] }

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
const TRADE_WORDS: Record<Trade, RegExp> = { mason: /\bmasons?\b/, bar: /\bbar ?benders?\b/, carpenter: /\bcarpenters?\b/, electrician: /\belectricians?\b/, plumber: /\bplumbers?\b/, helper: /\bhelpers?\b/ }
const ITEM_WORDS: [Item, RegExp][] = [['cement', /cement|सीमेंट|सिमेंट/], ['steel', /steel|सरिया|स्टील/], ['blocks', /blocks?\b|ब्लॉक/]]
const HOLIDAY = /holiday|no work today|छुट्टी|सुट्टी/
const RAIN = /rain|बारिश|पाऊस|पावसा/
const LATER = /tomorrow|\bkal\b|कल|उद्या/

export function quick(typed: string, { sites, workers }: Names, lang: Lang): Record<string, unknown> | null {
  const t = typed.toLowerCase().replace(/(\d),(?=\d)/g, '$1').replace(/[.!?।,]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t) return null
  const words = ` ${t} `
  const has = (name: string) => words.includes(` ${name.toLowerCase()} `)
  const site = sites.find((s) => has(s.name) || (!!s.marathi && t.includes(s.marathi)))?.id ?? ''
  // A full name picks one person. A first name offers everyone who has it.
  const full = workers.filter((w) => has(w.name))
  const firsts = new Map<string, number[]>()
  for (const w of workers) {
    const first = w.name.split(' ')[0]
    if (has(first) && !full.some((f) => f.name.startsWith(`${first} `))) firsts.set(first, [...(firsts.get(first) ?? []), w.id])
  }
  const people = [...full.map((w) => ({ said: w.name, ids: [w.id] })), ...[...firsts].map(([said, ids]) => ({ said, ids }))]
  const number = () => { const n = t.match(/\d+/)?.[0]; return n ? Number(n) : NUMBERS[Object.keys(NUMBERS).find(has) ?? ''] ?? 0 }
  const item = ITEM_WORDS.find(([, re]) => re.test(t))?.[0]
  const make = (what: string, more: Record<string, unknown> = {}) => ({ do: what, heard: typed.trim(), site, ...more })

  if (/who (is|are) (absent|missing|not here)|who (did not|didn't) come|कौन नहीं आया|कोण आले नाही|कोण आलं नाही/.test(t)) return make('question', { topic: 'attendance' })
  if (/how much (money|cash)|bank balance|cash left|कितना पैसा|कितने पैसे|किती पैसे/.test(t)) return make('question', { topic: 'money' })
  if (/who is short|short of|shortage|कहां कमी|कुठे कमी/.test(t)) return make('question', { topic: 'shortage' })
  if (item && /how much|how many|stock/.test(t)) return make('question', { topic: 'stock', item })

  if (/\b(all|everyone|everybody)\b.*\b(present|here|came)\b|सब (आए|हाज़िर)|सगळे (आले|हजर)/.test(t) && !/\btell\b|\bcall\b/.test(t)) {
    return make('attendance', { rest: 'present', people: /except|but |सिवाय|सोडून/.test(t) ? people.map((p) => ({ ...p, status: 'absent' })) : [] })
  }
  if (people.length && /\babsent\b|did not come|didn't come|not coming|नहीं आया|आला नाही/.test(t)) return make('attendance', { rest: 'unchanged', people: people.map((p) => ({ ...p, status: 'absent' })) })

  const telling = t.match(/(?:tell|inform|call) (?:everyone|everybody|all|the workers|workers)\b(?: (?:that|to))?(.*)$/)
  if (HOLIDAY.test(t) || telling || /सबको (बोलो|बता)|सगळ्यांना (सांगा|कळवा)/.test(t)) {
    const holiday = HOLIDAY.test(t), rain = RAIN.test(t), later = LATER.test(t)
    const speak = /[ऀ-ॿ]/.test(t) ? (lang === 'mr' ? 'mr' : 'hi') : lang
    if (holiday) {
      const message = {
        en: `${later ? 'Tomorrow' : 'Today'} is a holiday${rain ? ' because of heavy rain' : ''}. Please do not come to work.`,
        hi: `${later ? 'कल' : 'आज'}${rain ? ' भारी बारिश की वजह से' : ''} छुट्टी है। काम पर मत आइए।`,
        mr: `${later ? 'उद्या' : 'आज'}${rain ? ' मुसळधार पावसामुळे' : ''} सुट्टी आहे. कामावर येऊ नका.`,
      }[speak]
      return make('announce', { message, lang: speak, stopWork: !later, people: [] })
    }
    // With nothing to pass on, "call everyone" means the usual calls about where to come.
    const rest = telling?.[1].trim() ?? ''
    if (!rest) return make(telling ? 'work_calls' : 'unknown')
    return make('announce', { message: rest[0].toUpperCase() + rest.slice(1), lang: speak, stopWork: false, people: [] })
  }

  if (item && /arrived|received|delivered|came|reached|आया|आले/.test(t)) return make('material_arrived', { item, qty: number() })
  if (/\d+ ?(%|percent|per cent|प्रतिशत|टक्के)/.test(t)) return make('progress', { qty: Number(t.match(/(\d+) ?(%|percent|per cent|प्रतिशत|टक्के)/)![1]) })
  const trade = TRADES.find((x) => TRADE_WORDS[x].test(t))
  if (trade && /\bneeds?\b.*\b(more|fewer|less)\b/.test(t)) return make('need_people', { trade, qty: /fewer|less/.test(t) ? -number() : number() })
  if (/stop(ped)? (the )?work|work (is )?stopped|काम बंद/.test(t)) {
    return make('stop_work', { site: site || 'all', days: Number(t.match(/(\d+) days?/)?.[1] ?? 1), kind: rainOrPower(t) })
  }
  if (/(start|resume|restart) (the )?work|work (has )?(started|resumed)|काम (शुरू|सुरू)/.test(t)) return make('restart_work', { site: site || 'all' })
  if (/^(open|show)\b/.test(t)) {
    const screen = [['summary', /summary/], ['money', /money|cash/], ['attendance', /attendance/], ['calls', /calls?/], ['reports', /report/], ['contacts', /contacts?/], ['team', /team/], ['bill', /bill/], ['account', /account/]] as const
    const found = screen.find(([, re]) => re.test(t))?.[0]
    if (found) return make('open_screen', { screen: found })
    if (people.length === 1) return make('open_screen', { screen: 'worker', people })
    if (site) return make('open_screen', { screen: 'site' })
  }
  return null
}

const rainOrPower = (t: string) => (RAIN.test(t) ? 'Rain' : /power|light|बिजली|वीज/.test(t) ? 'No power' : /accident/.test(t) ? 'Accident' : /inspection/.test(t) ? 'Inspection' : 'Other')
