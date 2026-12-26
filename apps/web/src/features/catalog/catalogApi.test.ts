import { afterEach, expect, test, vi } from 'vitest'
import { fetchCatalogEpisode } from './catalogApi.ts'

const answers = (...given: (Response | Error)[]) => {
  const fetch = vi.fn()
  for (const one of given) {
    if (one instanceof Error) fetch.mockRejectedValueOnce(one)
    else fetch.mockResolvedValueOnce(one)
  }
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

test('a server that was asleep is asked a second time', async () => {
  const slow = answers(new Error('timeout'), new Response(null, { status: 404 }))
  expect(await fetchCatalogEpisode('gone')).toBeNull()
  expect(slow).toHaveBeenCalledTimes(2)

  const broken = answers(new Response(null, { status: 503 }), new Response(null, { status: 503 }))
  await expect(fetchCatalogEpisode('gone')).rejects.toThrow('503')
  expect(broken).toHaveBeenCalledTimes(2)
})

test('an answer is not asked for again', async () => {
  const fetch = answers(new Response(null, { status: 404 }))
  expect(await fetchCatalogEpisode('gone')).toBeNull()
  expect(fetch).toHaveBeenCalledTimes(1)
})
