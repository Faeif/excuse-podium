import { PackTransition, type PackTransitionStyle } from '../../stage/PackTransition.tsx'

export function Eyecatch(props: {
  visible: boolean
  stageId: string
  title: string
  subtitle?: string
  customStyle?: PackTransitionStyle
  onComplete?: () => void
}) {
  return <PackTransition {...props} />
}
