import type {
  ProductionAuditReport,
  StoryBuildJobRequest,
  StoryBuildJobSnapshot,
  VisualDna,
} from '@ep/contracts'

export interface AnalyzedReference {
  assetId: string
  url: string
  sha256: string
  width: number
  height: number
  visualDna: VisualDna
  safetyVerdict: 'safe' | 'adult' | 'blocked'
  cached: boolean
}

export interface FreeCatalogItem {
  id: string
  bucket: string
  style: string
  mood: string
  timeOfDay: string
  labelEn: string
  labelTh: string
  pairedBgmId?: string
  durationMs?: number
  poses?: Record<string, string>
  tags: string[]
}

/** Downscales large browser images into WebP (max 1024px) before upload to save bandwidth & speed up bulk uploads. */
export async function compressImageClientSide(file: File, maxDim = 1024): Promise<Blob> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/')) return file
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height))
    const w = Math.max(1, Math.round(bmp.width * scale))
    const h = Math.max(1, Math.round(bmp.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bmp.close()
      return file
    }
    ctx.drawImage(bmp, 0, 0, w, h)
    bmp.close()
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.85),
    )
    return blob ?? file
  } catch {
    return file
  }
}

export async function analyzeReferenceFile(file: File): Promise<AnalyzedReference> {
  const payload = await compressImageClientSide(file, 1024)
  const res = await fetch('/api/create/analyze-reference', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': payload.type || 'image/webp' },
    body: payload,
  })
  if (!res.ok) throw new Error(`REFERENCE_ANALYSIS_FAILED:${res.status}`)
  return (await res.json()) as AnalyzedReference
}

/** Client-side bounded concurrency bulk uploader (max 3 parallel files) with per-file progress. */
export async function bulkUploadCreatorAssets(
  files: readonly File[],
  kind: 'story-ref' | 'post-image' | 'avatar' | 'banner' = 'post-image',
  onProgress?: (done: number, total: number, currentName: string) => void,
): Promise<Array<{ name: string; assetId: string; url: string }>> {
  const results: Array<{ name: string; assetId: string; url: string }> = []
  let completed = 0
  let cursor = 0
  const maxParallel = 3

  const worker = async () => {
    while (cursor < files.length) {
      const idx = cursor++
      const file = files[idx]
      if (!file) continue
      const body = file.type.startsWith('image/') ? await compressImageClientSide(file, 1280) : file
      const res = await fetch('/api/assets/upload', {
        method: 'POST',
        credentials: 'include',
        headers: { 'x-asset-kind': kind, 'Content-Type': body.type || 'application/octet-stream' },
        body,
      })
      if (res.ok) {
        const data = (await res.json()) as { assetId: string; url: string }
        results.push({ name: file.name, assetId: data.assetId, url: data.url })
      }
      completed += 1
      onProgress?.(completed, files.length, file.name)
    }
  }

  await Promise.all(Array.from({ length: Math.min(maxParallel, files.length) }, () => worker()))
  return results
}

export async function startBuildJob(
  req: StoryBuildJobRequest,
): Promise<
  { ok: true; job: StoryBuildJobSnapshot } | { ok: false; code: string; required?: number }
> {
  const res = await fetch('/api/create/build-jobs', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  })
  if (res.status === 402) {
    const body = (await res.json().catch(() => ({}))) as { required?: number }
    return { ok: false, code: 'INSUFFICIENT_COINS', required: body.required }
  }
  if (!res.ok) return { ok: false, code: `HTTP_${res.status}` }
  return { ok: true, job: (await res.json()) as StoryBuildJobSnapshot }
}

export async function pollBuildJob(jobId: string): Promise<StoryBuildJobSnapshot | null> {
  const res = await fetch(`/api/create/build-jobs/${encodeURIComponent(jobId)}`, {
    credentials: 'include',
  })
  if (!res.ok) return null
  return (await res.json()) as StoryBuildJobSnapshot
}

export async function listBuildJobs(storyId?: string): Promise<StoryBuildJobSnapshot[]> {
  const qs = storyId ? `?storyId=${encodeURIComponent(storyId)}` : ''
  const res = await fetch(`/api/create/build-jobs${qs}`, { credentials: 'include' })
  if (!res.ok) return []
  const body = (await res.json().catch(() => ({}))) as { jobs?: StoryBuildJobSnapshot[] }
  return body.jobs ?? []
}

/**
 * Opens an SSE stream to `/api/create/build-jobs/:jobId/stream` which executes & streams the
 * 6-stage build pipeline with 100% unthrottled Cloud Run CPU, falling back cleanly to polling on drop.
 */
export function streamBuildJob(
  jobId: string,
  onSnapshot: (snap: StoryBuildJobSnapshot) => void,
): () => void {
  let closed = false
  let pollTimer: number | null = null
  const url = `/api/create/build-jobs/${encodeURIComponent(jobId)}/stream`
  const es = new EventSource(url, { withCredentials: true })

  const startFallbackPoll = () => {
    if (closed || pollTimer !== null) return
    pollTimer = window.setInterval(() => {
      void pollBuildJob(jobId).then((snap) => {
        if (closed || !snap) return
        onSnapshot(snap)
        if (
          snap.status === 'completed' ||
          snap.status === 'failed' ||
          snap.status === 'cancelled'
        ) {
          if (pollTimer !== null) window.clearInterval(pollTimer)
        }
      })
    }, 2000)
  }

  es.addEventListener('progress', (event) => {
    if (closed) return
    try {
      const snap = JSON.parse((event as MessageEvent).data) as StoryBuildJobSnapshot
      const isTerminal =
        snap.status === 'completed' || snap.status === 'failed' || snap.status === 'cancelled'
      if (isTerminal) {
        closed = true
        es.close()
        if (pollTimer !== null) window.clearInterval(pollTimer)
      }
      onSnapshot(snap)
    } catch {
      // ignore malformed keepalive
    }
  })

  es.onerror = () => {
    if (closed) return
    es.close()
    startFallbackPoll()
  }

  return () => {
    closed = true
    es.close()
    if (pollTimer !== null) window.clearInterval(pollTimer)
  }
}

export async function runStoryAudit(storyId: string): Promise<{
  storyId: string
  slug: string
  report: ProductionAuditReport
} | null> {
  const res = await fetch(`/api/create/stories/${encodeURIComponent(storyId)}/audit`, {
    method: 'POST',
    credentials: 'include',
  })
  if (!res.ok) return null
  return (await res.json()) as { storyId: string; slug: string; report: ProductionAuditReport }
}

export async function fetchFreeAssetCatalog(params: {
  bucket?: string
  style?: string
  mood?: string
  timeOfDay?: string
  q?: string
  limit?: number
}): Promise<FreeCatalogItem[]> {
  const qs = new URLSearchParams()
  if (params.bucket) qs.set('bucket', params.bucket)
  if (params.style && params.style !== 'all') qs.set('style', params.style)
  if (params.mood && params.mood !== 'all') qs.set('mood', params.mood)
  if (params.timeOfDay && params.timeOfDay !== 'all') qs.set('timeOfDay', params.timeOfDay)
  if (params.q?.trim()) qs.set('q', params.q.trim())
  if (params.limit) qs.set('limit', String(params.limit))
  const res = await fetch(`/api/create/assets/catalog?${qs.toString()}`, {
    credentials: 'include',
  })
  if (!res.ok) return []
  const data = (await res.json()) as { items?: FreeCatalogItem[] }
  return data.items ?? []
}
