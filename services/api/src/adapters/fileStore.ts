import { fetchMetadataAccessToken } from './pubsubPublish.ts'

const STORAGE_URL = 'https://storage.googleapis.com'
const READ_TIMEOUT_MS = 10_000
const SAVE_TIMEOUT_MS = 5_000

/** Private files the server keeps: spoken story lines and people's own pictures. */
export function createFileStore(bucket: string, fetchFn: typeof fetch = fetch) {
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
      if (!response.ok) throw new Error(`file read answered ${response.status}`)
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
      if (!response.ok) throw new Error(`file save answered ${response.status}`)
    },
    /** A file that is not there is as good as removed. */
    async remove(name: string): Promise<void> {
      const response = await fetchFn(`${STORAGE_URL}/${objects}/${encodeURIComponent(name)}`, {
        method: 'DELETE',
        headers: await authorize(),
        signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
      })
      if (!response.ok && response.status !== 404)
        throw new Error(`file remove answered ${response.status}`)
    },
    /** Every file whose name starts like this. */
    async removeAll(prefix: string): Promise<void> {
      for (;;) {
        const query = new URLSearchParams({ prefix, fields: 'items(name)', maxResults: '100' })
        const response = await fetchFn(`${STORAGE_URL}/${objects}?${query}`, {
          headers: await authorize(),
          signal: AbortSignal.timeout(READ_TIMEOUT_MS),
        })
        if (!response.ok) throw new Error(`file list answered ${response.status}`)
        const { items = [] } = (await response.json()) as { items?: { name: string }[] }
        if (items.length === 0) return
        await Promise.all(items.map(({ name }) => this.remove(name)))
      }
    },
  }
}
export type FileStore = ReturnType<typeof createFileStore>
