import { StageContent, StageSpec } from '@ep/contracts'

const specs = import.meta.glob('../../../packages/scenarios/stages/*/stage.json', {
  eager: true,
  import: 'default',
})
const texts = import.meta.glob('../../../packages/scenarios/stages/*/th.json', {
  eager: true,
  import: 'default',
})

export type StageView = { spec: StageSpec; text: StageContent }

export const stages: StageView[] = Object.entries(specs).map(([path, raw]) => ({
  spec: StageSpec.parse(raw),
  text: StageContent.parse(texts[path.replace('stage.json', 'th.json')]),
}))
