import '@fontsource/ibm-plex-sans-thai/latin-400.css'
import '@fontsource/ibm-plex-sans-thai/latin-600.css'
import '@fontsource/ibm-plex-sans-thai/thai-400.css'
import '@fontsource/ibm-plex-sans-thai/thai-600.css'
import '@fontsource/kanit/latin-400.css'
import '@fontsource/kanit/latin-600.css'
import '@fontsource/kanit/latin-900-italic.css'
import '@fontsource/kanit/thai-400.css'
import '@fontsource/kanit/thai-600.css'
import '@fontsource/kanit/thai-900-italic.css'
import { MotionConfig } from 'motion/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './app/i18n.ts'
import { StagePreview } from './stage/StagePreview.tsx'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root missing')
createRoot(root).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <StagePreview />
    </MotionConfig>
  </StrictMode>,
)
