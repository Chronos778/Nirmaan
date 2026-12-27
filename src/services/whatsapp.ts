import { ITEM_NAME, ITEMS, TODAY, TRADES, type Item, type Site } from '../domain/data'
import type { Lang } from './i18n'
import * as ops from '../domain/ops'

/** Shared by the practice chat and the signed webhook. No network or writes here. */
/** One site, several, or '*' for all. */
export type Access = { site: string | string[]; lang: Lang }
export type Pending = { code: string; expires: number; version: number; site: string; action: ops.Action; description: string }
type Reply = { text: string; pending?: Pending; save?: ops.Action }

const words = {
  en: {
    title: 'WhatsApp bot', send: 'Send', open: 'Open WhatsApp',
    intro: 'Practice only. Changes stay in this chat until you close it.', input: 'Type a command', reset: 'Reset',
    status: 'status', summary: 'summary', attendance: 'attendance', receive: 'receive', report: 'report',
    help: 'help', yes: 'yes', no: 'cancel', people: 'Workers in', done: 'Progress', short: 'Short', stopped: 'Work stopped',
    items: { cement: 'Cement (bags)', steel: 'Steel (kg)', blocks: 'Blocks' },
    full: 'present', half: 'half', absent: 'absent', pending: 'Attendance pending', reported: 'Attendance submitted',
    confirm: 'Check this update. Reply within 5 minutes', or: 'or', saved: 'Saved', cancelled: 'Cancelled. No changes made.',
    expired: 'Nothing confirmed. Send your update again.', unavailable: 'Site unavailable. Use summary for your sites.',
    invalid: 'Check the command, quantity or worker ID. Try help.', missing: 'This site does not track that material.',
    same: 'Already marked', submit: 'Submit attendance', cost: 'No expense recorded', try: 'Try these commands',
    offline: 'Could not verify the update. Check the app before trying again.', more: 'More in the app',
  },
  hi: {
    title: 'WhatsApp बॉट', send: 'भेजें', open: 'WhatsApp खोलें',
    intro: 'सिर्फ़ अभ्यास। चैट बंद करते ही यहाँ के बदलाव हट जाएँगे।', input: 'कमांड लिखें', reset: 'फिर से शुरू करें',
    status: 'स्थिति', summary: 'सारांश', attendance: 'हाजिरी', receive: 'प्राप्त', report: 'जमा',
    help: 'मदद', yes: 'हाँ', no: 'रद्द', people: 'उपस्थित', done: 'प्रगति', short: 'कमी', stopped: 'काम बंद',
    items: { cement: 'सीमेंट (बोरी)', steel: 'स्टील (किलो)', blocks: 'ब्लॉक' },
    full: 'उपस्थित', half: 'आधा', absent: 'अनुपस्थित', pending: 'हाजिरी बाकी', reported: 'हाजिरी जमा हो गई',
    confirm: 'बदलाव जाँचें। 5 मिनट में जवाब दें', or: 'या', saved: 'दर्ज हुआ', cancelled: 'रद्द किया। कोई बदलाव नहीं हुआ।',
    expired: 'पुष्टि नहीं हुई। फिर से भेजें।', unavailable: 'साइट उपलब्ध नहीं है। सूची के लिए सारांश भेजें।',
    invalid: 'कमांड, मात्रा या कर्मचारी का नंबर जाँचें। मदद भेजें।', missing: 'इस साइट पर इस सामग्री का रिकॉर्ड नहीं है।',
    same: 'पहले से दर्ज', submit: 'हाजिरी जमा करें', cost: 'खर्च दर्ज नहीं होगा', try: 'इन कमांड को आज़माएँ',
    offline: 'पुष्टि नहीं हो सकी। दोबारा भेजने से पहले ऐप जाँचें।', more: 'बाकी जानकारी ऐप में देखें',
  },
  mr: {
    title: 'WhatsApp बॉट', send: 'पाठवा', open: 'WhatsApp उघडा',
    intro: 'फक्त सरावासाठी. चॅट बंद केल्यावर इथले बदल काढले जातील.', input: 'कमांड लिहा', reset: 'पुन्हा सुरू करा',
    status: 'स्थिती', summary: 'सारांश', attendance: 'हजेरी', receive: 'आले', report: 'जमा',
    help: 'मदत', yes: 'हो', no: 'रद्द', people: 'हजर', done: 'प्रगती', short: 'कमतरता', stopped: 'काम बंद',
    items: { cement: 'सिमेंट (पोती)', steel: 'स्टील (किलो)', blocks: 'ब्लॉक' },
    full: 'हजर', half: 'अर्धा', absent: 'गैरहजर', pending: 'हजेरी बाकी', reported: 'हजेरी नोंदवली',
    confirm: 'बदल तपासा. 5 मिनिटांत उत्तर द्या', or: 'किंवा', saved: 'नोंद झाली', cancelled: 'रद्द केले. बदल झाले नाहीत.',
    expired: 'पुष्टी झाली नाही. पुन्हा पाठवा.', unavailable: 'ठिकाण उपलब्ध नाही. यादीसाठी सारांश पाठवा.',
    invalid: 'कमांड, प्रमाण किंवा कामगार क्रमांक तपासा. मदत पाठवा.', missing: 'इथे या साहित्याची नोंद ठेवली जात नाही.',
    same: 'आधीच नोंद आहे', submit: 'हजेरी नोंदवा', cost: 'खर्च नोंदवला जाणार नाही', try: 'या कमांड वापरून पहा',
    offline: 'पुष्टी करता आली नाही. पुन्हा पाठवण्यापूर्वी अ‍ॅप तपासा.', more: 'उरलेली माहिती अ‍ॅपमध्ये पहा',
  },
}
export const botWords = (lang: Lang) => words[lang]
const clean = (s: string) => s.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ')
const asciiDigits = (s: string) => s.replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966))
const choose = (site: Site, lang: Lang) => lang === 'en' ? site.name : site.marathi || site.name
const material: Record<string, Item> = {
  cement: 'cement', 'सिमेंट': 'cement', 'सीमेंट': 'cement', steel: 'steel', 'स्टील': 'steel', 'लोखंड': 'steel', 'सरिया': 'steel',
  blocks: 'blocks', 'ब्लॉक': 'blocks', 'विटा': 'blocks',
}
const statuses: Record<string, ops.AttendanceStatus> = {
  present: 'full', 'हजर': 'full', 'उपस्थित': 'full', half: 'half', 'अर्धा': 'half', 'आधा': 'half',
  absent: 'absent', 'गैरहजर': 'absent', 'अनुपस्थित': 'absent',
}
const crew = (state: ops.State, id: string) => ops.everyone(state).filter(w => ops.whereIs(state, w) === id)
const allowed = (state: ops.State, access: Access) => ops.sites(state).filter(s => access.site === '*' || [access.site].flat().includes(s.id))

export function examples(state: ops.State, access: Access) {
  const t = words[access.lang], sites = allowed(state, access), site = sites[0], many = sites.length > 1
  if (!site) return [t.summary]
  const suffix = many ? ' ' + choose(site, access.lang) : ''
  const worker = crew(state, site.id)[0]
  const item = ITEMS.find(i => site.stock[i])
  const out = [t.status + suffix, t.summary, t.attendance + suffix]
  if (item) out.push([t.receive, t.items[item].split(' ')[0].toLowerCase(), 50].join(' ') + suffix)
  if (worker) out.push((ops.isIn(state, worker) ? t.absent : t.full) + ' ' + worker.id)
  const unreported = sites.find(s => !ops.hasReported(state, s.id))
  if (unreported) out.push(t.report + (many ? ' ' + choose(unreported, access.lang) : ''))
  return out
}

export function reply(state: ops.State, access: Access, message: string, version: number, pending?: Pending, now = Date.now()): Reply {
  const { lang } = access, t = words[lang]
  const sites = allowed(state, access)
  const [cmd, ...parts] = clean(message).split(' ')
  const arg = parts.join(' ')
  const find = (key: string) => {
    const matches = key ? sites.filter(s => [s.id, s.name, s.marathi].some(n => n && clean(n) === key)) : sites
    return matches.length === 1 ? matches[0] : undefined
  }
  const invalid = { text: t.invalid }, unknown = { text: t.unavailable }
  const limited = (lines: string[]) => {
    const text = lines.join('\n')
    return { text: text.length > 3900 ? text.slice(0, 3900) + '\n… ' + t.more : text }
  }
  if (['help', 'hi', 'hello', 'मदत', 'मदद', 'नमस्ते', 'नमस्कार'].includes(cmd)) {
    return limited([t.try, ...examples(state, access), t.full + ' / ' + t.half + ' / ' + t.absent + ' + ID'])
  }
  if (['cancel', 'no', 'रद्द', 'नहीं', 'नाही'].includes(cmd)) return { text: t.cancelled }
  if (['yes', 'हाँ', 'हां', 'हो'].includes(cmd)) {
    if (!pending || pending.code !== asciiDigits(arg) || pending.version !== version || now >= pending.expires
        || !sites.some(s => s.id === pending.site)) return { text: t.expired }
    return { text: t.saved + ' · ' + pending.description, save: pending.action }
  }
  if (!sites.length) return unknown

  function status(s: Site) {
    const name = choose(s, lang), n = ops.headcount(state, s.id)
    const gap = TRADES.reduce((sum, trade) => sum + ops.cell(state, s.id, trade).short, 0)
    const stock = ops.items(state).flatMap(item => {
      const st = ops.stockAt(state, s.id, item)
      return st ? [((t.items as Record<string, string>)[item] ?? ITEM_NAME[item]) + ' ' + st.have + (st.short ? ' · ' + t.short + ' ' + st.short : '')] : []
    })
    return [name + ' · ' + t.done + ' ' + ops.project(state, s.id).done + '%',
      t.people + ' ' + n + '/' + crew(state, s.id).length + (gap ? ' · ' + t.short + ' ' + gap : ''),
      ...(!ops.hasReported(state, s.id) ? [t.pending] : []), ...(ops.stopped(state, s.id) ? [t.stopped] : []), ...stock].join('\n')
  }
  if (['summary', 'सारांश'].includes(cmd) && !arg) return limited([TODAY, ...sites.map(status)])
  const s = find(arg)
  if (['status', 'stock', 'स्थिति', 'स्थिती', 'साठा', 'स्टॉक'].includes(cmd)) return s ? limited([status(s)]) : unknown
  if (['attendance', 'हजेरी', 'हाजिरी'].includes(cmd)) {
    if (!s) return unknown
    return limited([choose(s, lang) + ' · ' + (ops.hasReported(state, s.id) ? t.reported : t.pending),
      ...crew(state, s.id).map(w => w.id + ' ' + w.name + ' · ' + t[ops.statusOf(state, w)])])
  }

  function ask(site: Site, next: ops.State, detail: string): Reply {
    const action = next.at(-1)!
    const description = choose(site, lang) + ' · ' + detail
    if (action.label.length > 200 || description.length > 500) return invalid
    const code = String(1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000)
    return {
      text: description + '\n' + t.confirm + '\n' + t.yes + ' ' + code + ' ' + t.or + ' ' + t.no,
      pending: { code, expires: now + 300_000, version, site: site.id, action, description },
    }
  }
  if (['report', 'जमा'].includes(cmd)) {
    if (!s) return unknown
    if (ops.hasReported(state, s.id)) return { text: t.reported }
    return ask(s, ops.withAttendance(state, s.id, {}), t.submit + ' · ' + ops.headcount(state, s.id) + '/' + crew(state, s.id).length)
  }
  if (Object.hasOwn(statuses, cmd)) {
    if (!/^[0-9०-९]+$/.test(arg)) return invalid
    const w = ops.person(state, Number(asciiDigits(arg))), mark = statuses[cmd]
    const site = w && sites.find(row => row.id === ops.whereIs(state, w))
    if (!site) return invalid
    if (ops.statusOf(state, w) === mark) return { text: t.same + ' · ' + t[mark] }
    const ot = ops.otOf(state, w)
    return ask(site, ops.withMarkDetail(state, w.id, mark, ot), w.name + ' · ' + t[mark] + (ot && mark === 'absent' ? ' · OT → 0' : ''))
  }
  if (['receive', 'received', 'आले', 'प्राप्त'].includes(cmd)) {
    // Also accept “received 50 cement bags at Virar”. Units must agree with the material.
    const digits = /^[0-9०-९]+$/
    const [itemKey, qty] = digits.test(parts[0]) ? [parts[1], parts[0]] : parts
    // A company's own material goes by its name, when that is one word.
    const own = ops.materials(state).find((m) => m.name.toLowerCase() === itemKey)?.id
    const item = Object.hasOwn(material, itemKey) ? material[itemKey] : own
    if (!digits.test(qty) || !item) return invalid
    const n = Number(asciiDigits(qty))
    if (n < 1 || n > 1_000_000) return invalid
    const tail = parts.slice(2)
    const units: Record<string, string[]> = { cement: ['bag', 'bags'], steel: ['kg'], blocks: ['blocks'] }
    if (units[item]?.includes(tail[0])) tail.shift()
    if (tail[0] === 'at' && tail.length > 1) tail.shift()
    const site = find(tail.join(' '))
    if (!site) return unknown
    const stock = ops.stockAt(state, site.id, item)
    if (!stock) return { text: t.missing }
    return ask(site, ops.withBought(state, site.id, item, n, 0),
      ((t.items as Record<string, string>)[item] ?? ITEM_NAME[item]) + ' +' + n + ' (' + stock.have + ' → ' + (stock.have + n) + ')\n' + t.cost)
  }
  return invalid
}
