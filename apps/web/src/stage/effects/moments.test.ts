import { expect, test } from 'vitest'
import { layerOf } from './catalogue.ts'
import { MOMENTS } from './moments.ts'

test.each(Object.entries(MOMENTS))(
  '%s never puts two effects on one layer',
  (_, { effects = [] }) => {
    const layers = effects.map(({ id }) => layerOf(id))
    expect(new Set(layers).size).toBe(layers.length)
  },
)
