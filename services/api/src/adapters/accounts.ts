import { EMAIL_CODE_WAIT_SECONDS, mailboxOf } from '@ep/contracts'
import type { Pool } from 'pg'

/** Each letter carries a new number and new tries, so this also limits how much can be guessed. */
const LETTERS_A_DAY = 10

/** The same rule as `mailboxOf`, for addresses that are already stored. */
const MAILBOX = `
  CASE WHEN split_part(lower(email), '@', 2) IN ('gmail.com', 'googlemail.com')
    THEN replace(split_part(split_part(lower(email), '@', 1), '+', 1), '.', '') || '@gmail.com'
    ELSE split_part(split_part(lower(email), '@', 1), '+', 1) || '@' || split_part(lower(email), '@', 2)
  END`

/** Whether somebody already has an account that this address leads to. */
// shortcut: reads every account, add an index on the expression above some 100,000 of them.
export async function hasAccount(pool: Pool, email: string): Promise<boolean> {
  const { rowCount } = await pool.query(`SELECT 1 FROM "user" WHERE ${MAILBOX} = $1 LIMIT 1`, [
    mailboxOf(email),
  ])
  return rowCount === 1
}

/** Whether a number went out to this address a moment ago, so that nobody's mailbox gets flooded. */
export async function wasJustMailed(pool: Pool, email: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `SELECT 1 FROM verification
     WHERE identifier = $1 AND "createdAt" > now() - make_interval(secs => $2) LIMIT 1`,
    [`email-verification-otp-${email.trim().toLowerCase()}`, EMAIL_CODE_WAIT_SECONDS],
  )
  return rowCount === 1
}

/**
 * Notes that a letter was asked for, unless one was a moment ago or there were too many today.
 * Kept next to the library's own short-lived rows, which it clears away once they run out.
 */
export async function mayMail(pool: Pool, email: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `INSERT INTO verification (id, identifier, value, "expiresAt", "createdAt", "updatedAt")
     SELECT gen_random_uuid()::text, $1, '', now() + interval '1 day', now(), now()
     WHERE NOT EXISTS (SELECT 1 FROM verification
         WHERE identifier = $1 AND "createdAt" > now() - make_interval(secs => $2))
       AND (SELECT count(*) FROM verification
         WHERE identifier = $1 AND "createdAt" > now() - interval '1 day') < $3`,
    [`letter-${mailboxOf(email)}`, EMAIL_CODE_WAIT_SECONDS, LETTERS_A_DAY],
  )
  return rowCount === 1
}
