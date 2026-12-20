import { MotionConfig } from 'motion/react'
import { AppRouter } from './router.tsx'

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppRouter />
    </MotionConfig>
  )
}
