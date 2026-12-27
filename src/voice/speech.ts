/** The browser's own speech-to-text (Chrome, Edge, Safari), as a backup for the listener. It needs the internet too. */
import type { Lang } from '../services/i18n'

type Heard = { results: { 0: { transcript: string } }[] }
interface Listener { lang: string; onresult: (e: Heard) => void; onerror: () => void; onend: () => void; start: () => void }
const Make = (globalThis as { SpeechRecognition?: new () => Listener; webkitSpeechRecognition?: new () => Listener }).SpeechRecognition
  ?? (globalThis as { webkitSpeechRecognition?: new () => Listener }).webkitSpeechRecognition

export const browserHears = !!Make

export function hear(lang: Lang): Promise<string> {
  return new Promise((resolve, reject) => {
    const listener = new Make!()
    listener.lang = `${lang}-IN`
    listener.onresult = (e) => resolve(e.results[0][0].transcript)
    listener.onerror = () => reject(new Error('speech'))
    // Ends without a result when nothing was said.
    listener.onend = () => reject(new Error('speech'))
    listener.start()
  })
}
