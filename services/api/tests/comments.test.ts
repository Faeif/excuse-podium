import { readFileSync } from 'node:fs'
import { GameRules, type PlayerRole, RoomSnapshot } from '@ep/contracts'
import { Hono } from 'hono'
import { describe, expect, it, vi } from 'vitest'
import { signPlayerToken } from '../src/domain/roomToken.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerCommentRoutes } from '../src/routes/comments.ts'

const SECRET = 'c'.repeat(32)
const read = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../packages/${path}`, import.meta.url), 'utf8'))
const rules = GameRules.parse(read('scenarios/rules.json'))
const room = RoomSnapshot.parse({
  ...read('contracts/fixtures/room-snapshot.valid.json'),
  code: 'R327',
  phase: 'SHOWTIME',
  rules,
  players: [
    { id: 'host-1', seat: 0, role: 'host', displayName: 'โฮสต์', connected: true },
    { id: 'def-1', seat: 1, role: 'defendant', displayName: 'บอส', connected: true },
    { id: 'jury-1', seat: 4, role: 'jury', displayName: 'ปาล์ม', connected: true },
  ],
})

function setup(overrides: Partial<RoomSnapshot> = {}, kicked = false) {
  const waiting = new Set<string>()
  const postComment = vi.fn(async () => undefined)
  const app = new Hono<{ Variables: { requestId: string } }>()
  app.onError((err, c) =>
    err instanceof AppError ? c.json({ error: err.code }, err.status) : c.json({}, 500),
  )
  registerCommentRoutes(app, {
    store: {
      getSnapshot: async () => ({ ...room, ...overrides }),
      isPlayerKicked: async () => kicked,
      claimCommentTurn: async (_code, playerId) =>
        waiting.has(playerId) ? false : Boolean(waiting.add(playerId)),
    },
    hub: { postComment },
    roomTokenSecret: SECRET,
  })
  const send = (text: unknown, playerId = 'jury-1', role: PlayerRole = 'jury', code = 'R327') =>
    app.request('/api/rooms/R327/comments', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${signPlayerToken(
          { roomCode: code, playerId, role, seat: 4, exp: Math.floor(Date.now() / 1000) + 60 },
          SECRET,
        )}`,
      },
      body: JSON.stringify({ text }),
    })
  return { send, postComment }
}

describe('comments on the big screen', () => {
  it('shows a comment under the name the room knows, then makes that player wait', async () => {
    const { send, postComment } = setup()
    const first = await send('  โคตรแถ 555 ')
    expect(first.status).toBe(201)
    expect(await first.json()).toEqual({
      text: 'โคตรแถ 555',
      cooldownSeconds: rules.limits.heckleCooldownSeconds,
    })
    expect(postComment).toHaveBeenCalledWith('R327', 'ปาล์ม', 'โคตรแถ 555')
    expect((await send('อีกที')).status).toBe(429)
    expect((await send('ขอเถียง', 'def-1', 'defendant')).status).toBe(201)
    expect(postComment).toHaveBeenCalledTimes(2)
  })

  it('keeps rude words off the screen without costing the player a turn', async () => {
    const { send, postComment } = setup()
    for (const text of ['ไอ้เหี้ย', 'what the FUCK', 'โป๊']) {
      expect((await send(text)).status).toBe(422)
    }
    expect((await send('เก็บใส่หีบเลย')).status).toBe(201)
    expect(postComment).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['too long', 'ก'.repeat(rules.limits.heckleMaxChars + 1)],
    ['empty', '   '],
    ['invisible characters', 'a\u202eb'],
    ['not text', 7],
  ])('refuses a comment that is %s', async (_why, text) => {
    const { send, postComment } = setup()
    expect((await send(text)).status).toBe(400)
    expect(postComment).not.toHaveBeenCalled()
  })

  it('refuses strangers, removed players and closed rooms', async () => {
    expect((await setup().send('hi', 'ghost')).status).toBe(403)
    expect((await setup().send('hi', 'jury-1', 'jury', 'ABCD')).status).toBe(401)
    expect((await setup({}, true).send('hi')).status).toBe(401)
    expect((await setup({ phase: 'CLOSED' }).send('hi')).status).toBe(409)
  })
})
