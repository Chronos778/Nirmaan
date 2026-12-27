import { Icon } from './Icon'
import { useApp } from '../app/shared'
import { say } from '../services/words'
import '../sheets/assistant.css'

/** The mic on every screen. */
export function AskButton() {
  const { open } = useApp()
  return <button type="button" className="askfab" aria-label={say('Ask Nirmaan', 'निर्माणला सांगा', 'निर्माण से कहें')} onClick={() => open({ kind: 'assistant' })}><Icon name="mic" /></button>
}
