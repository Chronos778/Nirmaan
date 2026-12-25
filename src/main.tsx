import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/anek-latin/standard.css'
import '@fontsource-variable/anek-devanagari/standard.css'
import './tokens.css'
import './styles.css'
import './components.css'
import { App } from './App'
import { Phone } from './Phone'
import { Safety } from './Safety'

// The phone app is the main screen. The wide office view is at /#office.
const office = location.hash === '#office'
window.addEventListener('hashchange', () => location.reload())

createRoot(document.getElementById('root')!).render(<StrictMode><Safety>{office ? <App /> : <Phone />}</Safety></StrictMode>)
