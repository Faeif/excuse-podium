import { soloVoiceUrl } from './soloApi.ts'

/** More than the longest line, so that a line held back still arrives whole. */
const HOLD_BYTES = 4 * 1024 * 1024

/** Keeps taking a line in while nobody listens yet, so the server is done with it soon. */
function hold(response: Response): Response {
  if (!response.ok || !response.body) return response
  const room = new ByteLengthQueuingStrategy({ highWaterMark: HOLD_BYTES })
  return new Response(response.body.pipeThrough(new TransformStream(undefined, undefined, room)))
}

/** The next line is fetched while this one is still being heard, so that talk does not stall. */
export function createLineHolder() {
  let held: { voice: string; response: Promise<Response>; stop: AbortController } | undefined
  const drop = () => {
    held?.stop.abort()
    held = undefined
  }
  return {
    drop,
    fetchAhead(voice: string) {
      if (held?.voice === voice) return
      drop()
      const stop = new AbortController()
      const response = fetch(soloVoiceUrl(voice), { signal: stop.signal }).then(hold)
      // Whoever plays the line sees the failure; a line never played has nobody to tell.
      response.catch(() => undefined)
      held = { voice, response, stop }
    },
    /** The line when it was fetched ahead, or where to get it. */
    take(voice: string): Promise<Response> | string {
      const { voice: ready, response } = held ?? {}
      if (ready !== voice || !response) drop()
      held = undefined
      return ready === voice && response ? response : soloVoiceUrl(voice)
    },
  }
}
