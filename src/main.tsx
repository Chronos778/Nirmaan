import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/anek-latin/standard.css'
import '@fontsource-variable/anek-devanagari/standard.css'
import './tokens.css'
import './styles.css'
import { Gate } from './Gate'
import './components.css'
import { App } from './App'
import { Phone } from './Phone'
import { Safety } from './Safety'
import { useShared } from './store'

// The phone app is the main screen. The wide office view is at /#office.
const office = location.hash === '#office'
window.addEventListener('hashchange', () => { if ((location.hash === '#office') !== office) location.reload() })

// The office view puts every site side by side. A supervisor has one or two, so they always get the phone app.
function Main() {
  const { role } = useShared()
  return office && role !== 'supervisor' ? <App /> : <Phone />
}

createRoot(document.getElementById('root')!).render(<StrictMode><Safety><Gate><Main /></Gate></Safety></StrictMode>)
