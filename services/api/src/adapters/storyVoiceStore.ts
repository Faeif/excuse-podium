import { fetchMetadataAccessToken } from './pubsubPublish.ts'

const STORAGE_URL = 'https://storage.googleapis.com'
const READ_TIMEOUT_MS = 10_000
const SAVE_TIMEOUT_MS = 5_000

/** Keeps spoken story lines, so each one is paid for once. */
export function createStoryVoiceStore(bucket: string, fetchFn: typeof fetch = fetch) {
  const objects = `storage/v1/b/${encodeURIComponent(bucket)}/o`
  const authorize = async () => ({
    Authorization: `Bearer ${await fetchMetadataAccessToken(fetchFn)}`,
  })
  return {
    async read(name: string): Promise<ReadableStream<Uint8Array> | null> {
      const url = `${STORAGE_URL}/${objects}/${encodeURIComponent(name)}?alt=media`
      const response = await fetchFn(url, {
        headers: await authorize(),
        signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      })
      if (response.status === 404) return null
      if (!response.ok) throw new Error(`story voice read answered ${response.status}`)
      return response.body
    },
    async save(name: string, sound: Uint8Array<ArrayBuffer>): Promise<void> {
      const query = new URLSearchParams({ uploadType: 'media', name })
      const response = await fetchFn(`${STORAGE_URL}/upload/${objects}?${query}`, {
        method: 'POST',
        headers: { ...(await authorize()), 'Content-Type': 'application/octet-stream' },
        body: sound,
        signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
      })
      if (!response.ok) throw new Error(`story voice save answered ${response.status}`)
    },
  }
}
