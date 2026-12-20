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
