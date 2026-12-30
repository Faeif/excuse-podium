import {
  CommentListResponse,
  type CommentTargetKind,
  type CreateCommentRequest,
  type CreateLetterRequest,
  type CreatePlaylistRequest,
  type CreatePostRequest,
  type CreatorLetterItem,
  CreatorPage,
  type CreatorPlaylistItem,
  type CreatorPostItem,
  HandleCheckResponse,
  type Locale,
  NotificationListResponse,
  PostFeedResponse,
  type ReplyLetterRequest,
  type SocialCommentItem,
  type SocialReportRequest,
} from '@ep/contracts'

const TIMEOUT_MS = 12_000

async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(err.error ?? `HTTP ${res.status}`)
  }
  return (await res.json()) as T
}

/** Downscales giant mobile photos client-side before upload so mobile data & upload latency stay tiny. */
async function preResizeImage(file: File, maxDim = 2048): Promise<ArrayBuffer> {
  if (typeof createImageBitmap !== 'function' || file.size < 400_000) {
    return file.arrayBuffer()
  }
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height))
    if (scale >= 0.98) {
      bmp.close()
      return file.arrayBuffer()
    }
    const w = Math.max(1, Math.round(bmp.width * scale))
    const h = Math.max(1, Math.round(bmp.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bmp.close()
      return file.arrayBuffer()
    }
    ctx.drawImage(bmp, 0, 0, w, h)
    bmp.close()
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.88),
    )
    return blob ? blob.arrayBuffer() : file.arrayBuffer()
  } catch {
    return file.arrayBuffer()
  }
}

export async function uploadSocialImage(
  file: File,
  kind: 'avatar' | 'banner' | 'post-image',
): Promise<{ assetId: string; url: string; bytes: number }> {
  const bytes = await preResizeImage(file, kind === 'avatar' ? 1024 : 2048)
  const res = await fetch('/api/assets/upload', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-Asset-Kind': kind,
    },
    body: bytes,
    signal: AbortSignal.timeout(25_000),
  })
  return readJson<{ assetId: string; url: string; bytes: number }>(res)
}

export async function checkHandle(handle: string) {
  const res = await fetch(`/api/creator/handle-check?handle=${encodeURIComponent(handle)}`, {
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  return HandleCheckResponse.parse(await readJson(res))
}

export async function fetchCreatorByHandle(handle: string, locale: Locale) {
  const res = await fetch(
    `/api/creators/by-handle/${encodeURIComponent(handle)}?locale=${locale}`,
    {
      credentials: 'include',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  )
  return CreatorPage.parse(await readJson(res))
}

export async function fetchComments(opts: {
  targetKind: CommentTargetKind
  targetId: string
  sort?: 'top' | 'new'
  cursor?: string | null
}) {
  const qs = new URLSearchParams({
    targetKind: opts.targetKind,
    targetId: opts.targetId,
    sort: opts.sort ?? 'top',
  })
  if (opts.cursor) qs.set('cursor', opts.cursor)
  const res = await fetch(`/api/comments?${qs.toString()}`, {
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  return CommentListResponse.parse(await readJson(res))
}

export async function postComment(body: CreateCommentRequest): Promise<SocialCommentItem> {
  const res = await fetch('/api/comments', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const data = await readJson<{ comment: SocialCommentItem }>(res)
  return data.comment
}

export async function deleteComment(id: string): Promise<void> {
  const res = await fetch(`/api/comments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

export async function toggleCommentHeart(id: string, isOn: boolean): Promise<void> {
  const res = await fetch(`/api/comments/${encodeURIComponent(id)}/heart`, {
    method: isOn ? 'PUT' : 'DELETE',
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

export async function toggleCommentPin(id: string): Promise<boolean> {
  const res = await fetch(`/api/comments/${encodeURIComponent(id)}/pin`, {
    method: 'PATCH',
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const data = await readJson<{ isPinned: boolean }>(res)
  return data.isPinned
}

export async function fetchPosts(opts: {
  scope: 'latest' | 'following' | 'creator'
  creatorId?: string
  cursor?: string | null
}) {
  const qs = new URLSearchParams({ scope: opts.scope })
  if (opts.creatorId) qs.set('creatorId', opts.creatorId)
  if (opts.cursor) qs.set('cursor', opts.cursor)
  const res = await fetch(`/api/posts?${qs.toString()}`, {
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  return PostFeedResponse.parse(await readJson(res))
}

export async function createPost(body: CreatePostRequest): Promise<CreatorPostItem> {
  const res = await fetch('/api/posts', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const data = await readJson<{ post: CreatorPostItem }>(res)
  return data.post
}

export async function deletePost(id: string): Promise<void> {
  const res = await fetch(`/api/posts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

export async function togglePostHeart(id: string, isOn: boolean): Promise<void> {
  const res = await fetch(`/api/posts/${encodeURIComponent(id)}/heart`, {
    method: isOn ? 'PUT' : 'DELETE',
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

export async function fetchNotifications() {
  const res = await fetch('/api/notifications', {
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (res.status === 401) return null
  return NotificationListResponse.parse(await readJson(res))
}

export async function markNotificationsRead(): Promise<void> {
  await fetch('/api/notifications/read', {
    method: 'POST',
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => {})
}

export async function reportSocialItem(body: SocialReportRequest): Promise<void> {
  const res = await fetch('/api/social/report', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

export async function fetchCreatorLetters(creatorId: string): Promise<CreatorLetterItem[]> {
  const res = await fetch(`/api/creators/${encodeURIComponent(creatorId)}/letters`, {
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const data = await readJson<{ letters: CreatorLetterItem[] }>(res)
  return data.letters
}

export async function sendCreatorLetter(
  creatorId: string,
  body: CreateLetterRequest,
): Promise<CreatorLetterItem> {
  const res = await fetch(`/api/creators/${encodeURIComponent(creatorId)}/letters`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const data = await readJson<{ letter: CreatorLetterItem }>(res)
  return data.letter
}

export async function replyCreatorLetter(
  letterId: string,
  body: ReplyLetterRequest,
): Promise<{ id: string; replyBody: string; repliedAt: string; isPublic: boolean }> {
  const res = await fetch(`/api/creator-letters/${encodeURIComponent(letterId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  return readJson(res)
}

export async function deleteCreatorLetter(letterId: string): Promise<void> {
  const res = await fetch(`/api/creator-letters/${encodeURIComponent(letterId)}`, {
    method: 'DELETE',
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

export async function fetchCreatorPlaylists(creatorId: string): Promise<CreatorPlaylistItem[]> {
  const res = await fetch(`/api/creators/${encodeURIComponent(creatorId)}/playlists`, {
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const data = await readJson<{ playlists: CreatorPlaylistItem[] }>(res)
  return data.playlists
}

export async function createCreatorPlaylist(
  creatorId: string,
  body: CreatePlaylistRequest,
): Promise<CreatorPlaylistItem> {
  const res = await fetch(`/api/creators/${encodeURIComponent(creatorId)}/playlists`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const data = await readJson<{ playlist: CreatorPlaylistItem }>(res)
  return data.playlist
}

export async function deleteCreatorPlaylist(playlistId: string): Promise<void> {
  const res = await fetch(`/api/creator-playlists/${encodeURIComponent(playlistId)}`, {
    method: 'DELETE',
    credentials: 'include',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}
