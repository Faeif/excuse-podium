import type { Pool, PoolClient } from 'pg'

export const MAX_OUTBOX_ATTEMPTS = 5

export type OutboxInsert = {
  topic: string
  payload: Record<string, unknown>
  dedupeKey?: string
}

export type OutboxRow = {
  id: string
  topic: string
  payload: Record<string, unknown>
  attempts: number
}

export type OutboxRelaySummary = {
  claimed: number
  published: number
  retried: number
  deadLettered: number
}

/**
 * Enqueue an event inside an existing Postgres transaction (e.g. alongside wallet_ledger insert)
 * so state commit and event emission succeed or roll back atomically.
 */
export async function enqueueOutboxEvent(
  client: Pick<PoolClient, 'query'>,
  event: OutboxInsert,
): Promise<boolean> {
  const res = await client.query(
    `INSERT INTO outbox_events (topic, dedupe_key, payload)
     VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (dedupe_key) DO NOTHING`,
    [event.topic, event.dedupeKey ?? null, JSON.stringify(event.payload)],
  )
  return (res.rowCount ?? 0) > 0
}

/**
 * Multi-instance-safe outbox relay using `FOR UPDATE SKIP LOCKED` with exponential backoff
 * and automatic dead-lettering after MAX_OUTBOX_ATTEMPTS.
 */
export async function relayPendingOutboxEvents(
  pool: Pick<Pool, 'connect'>,
  publish: (row: OutboxRow) => Promise<void>,
  batchSize = 50,
): Promise<OutboxRelaySummary> {
  const summary: OutboxRelaySummary = { claimed: 0, published: 0, retried: 0, deadLettered: 0 }
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const claimed = await client.query<OutboxRow>(
      `SELECT id, topic, payload, attempts
       FROM outbox_events
       WHERE status = 'pending' AND next_attempt_at <= NOW()
       ORDER BY next_attempt_at ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED`,
      [batchSize],
    )
    summary.claimed = claimed.rows.length

    for (const row of claimed.rows) {
      try {
        await publish(row)
        await client.query(
          `UPDATE outbox_events
           SET status = 'published', published_at = NOW(), last_error = NULL
           WHERE id = $1`,
          [row.id],
        )
        summary.published += 1
      } catch (err) {
        const nextAttempts = row.attempts + 1
        const errMsg = (err instanceof Error ? err.message : String(err)).slice(0, 300)
        if (nextAttempts >= MAX_OUTBOX_ATTEMPTS) {
          await client.query(
            `UPDATE outbox_events
             SET status = 'dead_letter', attempts = $2, last_error = $3
             WHERE id = $1`,
            [row.id, nextAttempts, errMsg],
          )
          summary.deadLettered += 1
        } else {
          const backoffSec = Math.min(300, 5 * 2 ** (nextAttempts - 1))
          await client.query(
            `UPDATE outbox_events
             SET attempts = $2,
                 last_error = $3,
                 next_attempt_at = NOW() + make_interval(secs => $4)
             WHERE id = $1`,
            [row.id, nextAttempts, errMsg, backoffSec],
          )
          summary.retried += 1
        }
      }
    }

    await client.query('COMMIT')
    return summary
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}
