import { expect, test } from 'vitest'
import { createPcmDecoder } from './pcmStream.ts'

test('samples survive being cut in the middle by the network', () => {
  const samples = [0, 16_384, -32_768, 1]
  const bytes = new Uint8Array(new Int16Array(samples).buffer)
  const decode = createPcmDecoder()
  const heard = [bytes.slice(0, 3), bytes.slice(3, 4), bytes.slice(4)].flatMap((chunk) => [
    ...decode(chunk),
  ])
  expect(heard).toEqual(samples.map((value) => value / 32_768))
})
