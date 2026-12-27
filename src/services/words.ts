/*
 * What the screens say in each language, where a fixed label isn't enough: dates, counts and the app's own phrases.
 * Records are saved in English, so these are used only when drawing. Names and notes people typed pass through untouched.
 */
import { ITEM_NAME, TODAY, TRADE_NAME, type Item, type Trade } from '../domain/data'
import * as en from '../domain/dates'
import { getLang } from './i18n'
import { clock, qty, workday } from '../domain/ops'

/** Picks the text for the language in use. */
export const say = (english: string, marathi: string, hindi: string) => ({ en: english, mr: marathi, hi: hindi })[getLang()]

const local = (date: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(`${getLang()}-IN-u-nu-latn`, { ...o, timeZone: 'UTC' })
const inEnglish = () => getLang() === 'en'

export const shortDate = (date: string, year = false) => (inEnglish() ? en.shortDate(date, year) : local(date, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }))
export const longDate = (date: string) => (inEnglish() ? en.longDate(date) : `${local(date, { weekday: 'long' })} ${local(date, { day: 'numeric', month: 'long' })}`)
export const dayName = (date: string) => (inEnglish() ? en.dayName(date) : local(date, { weekday: 'short' }))
export const monthName = (month: string) => (inEnglish() ? en.monthName(month) : local(`${month}-01`, { month: 'long', year: 'numeric' }))
export const monthOnly = (month: string) => (inEnglish() ? en.monthName(month).split(' ')[0] : local(`${month}-01`, { month: 'long' }))
export const monthShort = (month: string) => (inEnglish() ? en.monthShort(month) : local(`${month}-01`, { month: 'short' }))
export const todayShort = () => `${dayName(TODAY)} ${shortDate(TODAY)}`
/** Calendar day n from today, as ops.dateLabel says it. */
export const dayLabel = (n: number) => {
  if (!n) return say('Today', 'आज', 'आज')
  const d = en.addDays(TODAY, n)
  return `${dayName(d)} ${n > 7 ? shortDate(d) : Number(d.slice(8))}`
}
export const time = (min: number) => {
  const [t, half] = clock(min).split(' ')
  return inEnglish() ? `${t} ${half}` : `${half === 'am' ? (min < 240 ? say('', 'रात्री', 'रात') : say('', 'सकाळी', 'सुबह')) : min < 960 ? say('', 'दुपारी', 'दोपहर') : min < 1140 ? say('', 'संध्याकाळी', 'शाम') : say('', 'रात्री', 'रात')} ${t}`
}

const TRADE: Record<Trade, [mr: string, hi: string]> = {
  mason: ['गवंडी', 'राजमिस्त्री'], bar: ['फिटर', 'सरिया मिस्त्री'], carpenter: ['सुतार', 'बढ़ई'],
  electrician: ['इलेक्ट्रिशियन', 'इलेक्ट्रीशियन'], plumber: ['प्लंबर', 'प्लंबर'], helper: ['हेल्पर', 'हेल्पर'],
}
export const tradeWord = (t: Trade, many = false) => say(TRADE_NAME[t][many ? 1 : 0], ...TRADE[t])
export const people = (n: number, t: Trade) => `${n} ${tradeWord(t, n !== 1)}`
export const itemWord = (i: Item) => (({ cement: say('Cement', 'सिमेंट', 'सीमेंट'), steel: say('Steel', 'लोखंड', 'सरिया'), blocks: say('Blocks', 'ब्लॉक', 'ब्लॉक') } as Record<string, string>)[i] ?? ITEM_NAME[i])
export const amountOf = (n: number, i: Item) => (inEnglish() || !['cement', 'steel', 'blocks'].includes(i) ? qty(n, i) : `${n.toLocaleString('en-IN')} ${({ cement: say('', 'पोती', 'बोरी'), steel: say('', 'किलो', 'किलो'), blocks: say('', 'ब्लॉक', 'ब्लॉक') } as Record<string, string>)[i]}`)

const DAYS: Record<string, [string, string]> = {
  Monday: ['सोमवार', 'सोमवार'], Tuesday: ['मंगळवार', 'मंगलवार'], Wednesday: ['बुधवार', 'बुधवार'], Thursday: ['गुरुवार', 'गुरुवार'],
  Friday: ['शुक्रवार', 'शुक्रवार'], Saturday: ['शनिवार', 'शनिवार'], today: ['आज', 'आज'],
}
/** "Tuesday" or "Tuesday after next", as ops.workday says it. */
export const dayWord = (day: string) => {
  const [name, ...later] = day.split(' ')
  return !DAYS[name] ? day : say(day, ...DAYS[name].map((d) => (later.length ? `${say('', 'पुढील आठवड्यातील', 'अगले हफ़्ते के')} ${d}` : d)) as [string, string])
}
export const workdayShort = (n: number) => (!n ? say('Today', 'आज', 'आज') : inEnglish() ? workday(n).slice(0, 3) : dayWord(workday(n).split(' ')[0]).replace('वार', ''))

const PHRASES: Record<string, [mr: string, hi: string]> = {
  'In the bank': ['बँकेत शिल्लक', 'बैंक में'], "This week's wages": ['या आठवड्याची मजुरी', 'इस हफ़्ते की मज़दूरी'],
  "Next week's wages": ['पुढच्या आठवड्याची मजुरी', 'अगले हफ़्ते की मज़दूरी'], 'Weekly wages': ['आठवड्याची मजुरी', 'हफ़्ते की मज़दूरी'],
  'Wages and costs': ['मजुरी आणि खर्च', 'मज़दूरी और खर्च'], 'Travel and extra pay': ['प्रवास आणि जादा पगार', 'आना-जाना और अतिरिक्त वेतन'],
  'Site expenses': ['साईट खर्च', 'साइट खर्च'], 'Every Saturday': ['दर शनिवारी', 'हर शनिवार'], Holiday: ['सुट्टी', 'छुट्टी'],
  'Holiday, on a Sunday': ['सुट्टी, रविवारी', 'छुट्टी, रविवार को'], 'Your date': ['तुमची तारीख', 'आपकी तारीख'],
  Finished: ['पूर्ण', 'पूरा'], 'Work starts again': ['काम पुन्हा सुरू', 'काम फिर शुरू'],
  'Cement truck': ['सिमेंटची गाडी', 'सीमेंट की गाड़ी'], 'Steel truck': ['लोखंडाची गाडी', 'सरिया की गाड़ी'], 'Blocks truck': ['ब्लॉकची गाडी', 'ब्लॉक की गाड़ी'],
  'Republic Day': ['प्रजासत्ताक दिन', 'गणतंत्र दिवस'], 'Id-ul-Fitr': ['रमजान ईद', 'ईद-उल-फ़ित्र'], Janmashtami: ['जन्माष्टमी', 'जन्माष्टमी'], Christmas: ['ख्रिसमस', 'क्रिसमस'], Holi: ['होळी', 'होली'], 'Good Friday': ['गुड फ्रायडे', 'गुड फ्राइडे'],
  'Ambedkar Jayanti': ['आंबेडकर जयंती', 'अंबेडकर जयंती'], 'Labour Day': ['कामगार दिन', 'मज़दूर दिवस'],
  'Bakri Eid': ['बकरी ईद', 'बकरीद'], 'Independence Day': ['स्वातंत्र्य दिन', 'स्वतंत्रता दिवस'], 'Ganesh Chaturthi': ['गणेश चतुर्थी', 'गणेश चतुर्थी'],
  'Gandhi Jayanti': ['गांधी जयंती', 'गांधी जयंती'], Dussehra: ['दसरा', 'दशहरा'], Diwali: ['दिवाळी', 'दिवाली'],
}
const PATTERNS: [RegExp, mr: string, hi: string][] = [
  [/^(.+) handover$/, '$1 ताबा', '$1 सौंपना'], [/^(.+) likely to finish$/, '$1 पूर्ण होण्याची शक्यता', '$1 पूरा होने का अनुमान'],
  [/^(\d+) trucks$/, '$1 गाड्या', '$1 गाड़ियां'], [/^(\d+) days after handover date$/, 'ताब्याच्या तारखेनंतर $1 दिवस', 'सौंपने की तारीख के $1 दिन बाद'],
  [/^(.+)\. On time$/, '$1. वेळेवर', '$1. समय पर'],
]
/** A line the app wrote itself. Anything it doesn't know was typed by someone, and stays as it is. */
export const phrase = (text: string) => {
  if (inEnglish()) return text
  if (PHRASES[text]) return say(text, ...PHRASES[text])
  const hit = PATTERNS.find(([re]) => re.test(text))
  return hit ? text.replace(hit[0], say('', hit[1], hit[2])) : text
}
