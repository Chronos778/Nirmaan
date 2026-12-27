import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/anek-latin/standard.css'
import '@fontsource-variable/anek-devanagari/standard.css'
import './styles/tokens.css'
import './styles/styles.css'
import { Gate } from './app/Gate'
import './styles/components.css'
import './styles/widgets.css'
import { App } from './app/App'
import { Phone } from './app/Phone'
import { Safety } from './app/Safety'
import { report } from './services/offline'
import { useShared } from './services/store'
import { currentView } from './app/view'

window.addEventListener('error', (e) => report(e.error ?? e.message))
window.addEventListener('unhandledrejection', (e) => report(e.reason))

// A computer opens the wide office view, a phone the phone app. Either can be chosen in the account menu.
const office = currentView() === 'office'
window.addEventListener('hashchange', () => { if ((currentView() === 'office') !== office) location.reload() })

// The office view puts every site side by side. A supervisor has one or two, so they always get the phone app.
function Main() {
  const { role } = useShared()
  return office && role !== 'supervisor' ? <App /> : <Phone />
}

createRoot(document.getElementById('root')!).render(<StrictMode><Safety><Gate><Main /></Gate></Safety></StrictMode>)

// Register the offline app-shell cache in production only so local Vite HMR stays untouched.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* ignore registration errors in private browsing */ })
  })
}
