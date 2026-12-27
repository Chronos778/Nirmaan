// Calling and messaging someone from their number.
import { Icon } from '../components/Icon'
import { say } from '../services/words'

/** The number without spaces or dashes, or nothing if it can't be a phone number. */
export function cleanPhone(typed: string) {
  const p = typed.replace(/[\s\-().]/g, '')
  return /^\+?\d{10,13}$/.test(p) ? p : ''
}
/** WhatsApp wants the country code. A number of ten digits is taken as Indian. */
const forWhatsApp = (p: string) => (/^\d{10}$/.test(p) ? `91${p}` : p.replace(/^\+|^0+/g, ''))

export function Reach({ phone, name, message = '' }: { phone: string; name: string; message?: string }) {
  const body = encodeURIComponent(message)
  return (
    <span className="reach">
      <a href={`tel:${phone}`} aria-label={`${say('Call', 'फोन करा', 'कॉल करें')} ${name}`}><Icon name="phone" />{say('Call', 'फोन', 'कॉल')}</a>
      <a href={`sms:${phone}${message ? `?body=${body}` : ''}`} aria-label={`SMS ${name}`}><Icon name="chat" />SMS</a>
      <a href={`https://wa.me/${forWhatsApp(phone)}${message ? `?text=${body}` : ''}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${name}`}>WhatsApp</a>
    </span>
  )
}
