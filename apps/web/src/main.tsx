import '@fontsource/line-seed-sans-th/400.css'
import '@fontsource/line-seed-sans-th/700.css'
import '@fontsource/line-seed-sans-th/800.css'
import '@fontsource/mitr/latin-500.css'
import '@fontsource/mitr/latin-600.css'
import '@fontsource/mitr/latin-700.css'
import '@fontsource/mitr/thai-500.css'
import '@fontsource/mitr/thai-600.css'
import '@fontsource/mitr/thai-700.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './app/i18n.ts'
import { App } from './app/App.tsx'
import { initPwaRuntime } from './lib/pwa.ts'
import { wakeOnTouch } from './sfx/speakers.ts'
import './styles.css'

wakeOnTouch()
initPwaRuntime()

const root = document.getElementById('root')
if (!root) throw new Error('#root missing')
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
