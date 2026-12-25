import { Age, type Birthday } from '@ep/contracts'
import { useCallback, useEffect, useState } from 'react'

const TIMEOUT_MS = 10_000

export type KnownAge = Age['age'] | 'loading' | 'signed-out' | 'failed'

async function askServer(birthday?: Birthday): Promise<KnownAge> {
  try {
    const response = await fetch('/api/age', {
      credentials: 'include',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(birthday && {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(birthday),
      }),
    })
    if (response.status === 401) return 'signed-out'
    return response.ok ? Age.parse(await response.json()).age : 'failed'
  } catch {
    return 'failed'
  }
}

/** Whether this person said they are 18 or older, and the way to say it. */
export function useAge() {
  const [age, setAge] = useState<KnownAge>('loading')
  const ask = useCallback(async (birthday?: Birthday) => setAge(await askServer(birthday)), [])
  useEffect(() => void ask(), [ask])
  return { age, ask }
}
