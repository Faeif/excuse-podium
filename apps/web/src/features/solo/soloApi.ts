import { type SoloTurnRequest, SoloTurnResponse } from '@ep/contracts'

const REQUEST_TIMEOUT_MS = 10_000

export type SoloMove = SoloTurnRequest['move']

/** Nothing when this story cannot be played alone. */
export async function sendSoloMove(
  id: string,
  request: SoloTurnRequest,
): Promise<SoloTurnResponse | null> {
  const response = await fetch(`/api/solo/${encodeURIComponent(id)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`solo turn ${response.status}`)
  return SoloTurnResponse.parse(await response.json())
}
