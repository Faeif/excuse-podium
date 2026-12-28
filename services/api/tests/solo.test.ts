import { CreatedStory, GUEST_STORIES, type SoloState, SoloTurnResponse } from '@ep/contracts'
import { getSoloStory, loadStoryVoices } from '@ep/scenarios'
import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import { readSpokenLine, voiceBeats, writtenLines } from '../src/domain/soloVoice.ts'
import { parseApiEnv } from '../src/lib/env.ts'
import { AppError } from '../src/lib/errors.ts'
import { registerSoloRoutes } from '../src/routes/solo.ts'

const EPISODE = 's01-summoned-rider-hero'
const GUEST = async () => null

function buildApp(
  llm: Record<string, string> = {},
  fetchFn?: typeof fetch,
  getUserId: (request: Request) => Promise<string | null> = async () => 'player',
) {
  const app = new Hono<{ Variables: { requestId: string } }>()
  const env = parseApiEnv({
    ...llm,
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://ep:ep@127.0.0.1:5432/ep',
    REDIS_URL: 'redis://127.0.0.1:6379',
    BETTER_AUTH_SECRET: 'test-only-auth-secret-placeholder-value',
    ROOM_TOKEN_SECRET: SECRET,
  })
  registerSoloRoutes(app, { env, fetchFn, getUserId })
  app.onError((error, c) =>
    error instanceof AppError
      ? c.json({ error: error.code }, error.status)
      : c.json({ error: 'INTERNAL_ERROR' }, 500),
  )
  return app
}

const SECRET = 'test-only-room-secret-placeholder-value'
const writtenOnly = buildApp()

const post = (move: unknown, id = EPISODE, locale = 'th', app = writtenOnly) =>
  app.request(`/api/solo/${id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locale, move }),
  })

async function play(move: unknown, id?: string, locale?: string) {
  const response = await post(move, id, locale)
  expect(response.status).toBe(200)
  return SoloTurnResponse.parse(await response.json())
}

const words = getSoloStory(EPISODE, 'th')?.words ?? { must: [], banned: [] }
const excuseWith = (word: string) => `ข้าน้อยขอสาบานว่าเป็นเรื่องของ${word}ล้วนๆ`
const say = (state: SoloState, text: string) => play({ kind: 'say', state, text })

/** The first answer that nothing keeps shut. */
const openOption = ({ next }: SoloTurnResponse) =>
  next.kind === 'answer' ? (next.options.find(({ missing }) => !missing)?.index ?? 0) : 0

/** Taps on until the player may speak freely again. */
async function untilSpeech(turn: SoloTurnResponse) {
  let now = turn
  while (now.next.kind === 'answer' && !now.next.say) {
    now = await play({ kind: 'choice', state: now.state, option: openOption(now) })
  }
  return now.state
}

describe('solo play', () => {
  test('opens on the first scene and stops at the first answer', async () => {
    const turn = await play({ kind: 'start' })
    expect(turn.beats.some(({ who }) => who === 'you')).toBe(false)
    expect(turn.meters).toHaveLength(2)
    if (turn.next.kind !== 'answer') throw new Error('expected an answer')
    expect(turn.next.options.length).toBeGreaterThanOrEqual(2)
    expect(turn.next.say?.must.every(({ used }) => !used)).toBe(true)
  })

  test('someone reacts to a tapped answer before the next act', async () => {
    const { state } = await play({ kind: 'start' })
    const turn = await play({ kind: 'choice', state, option: 0 })
    expect(turn.beats[0]?.who).toBe('you')
    expect(turn.beats[1]?.say).toMatch(/ดาบที่เหี่ยวได้/)
    expect(turn.state.nodeId).not.toBe(state.nodeId)
  })

  test('own words with a mission word are believed once per word', async () => {
    const { state, meters } = await play({ kind: 'start' })
    const word = words.must[0] as string
    const first = await say(state, excuseWith(word))
    expect(first.verdict).toEqual({ believed: true, word })
    expect(first.meters[0]?.value).toBeGreaterThan(meters[0]?.value ?? 100)
    const second = await say(await untilSpeech(first), excuseWith(word))
    expect(second.verdict).toEqual({ believed: false, reason: 'no-word' })
  })

  test('a banned word gives the player away even next to a mission word', async () => {
    const { state } = await play({ kind: 'start' })
    const banned = words.banned[0] as string
    const turn = await say(state, `${excuseWith(words.must[0] as string)} ${banned}`)
    expect(turn.verdict).toEqual({ believed: false, reason: 'banned-word', word: banned })
  })

  test('a very short answer is doubted', async () => {
    const { state } = await play({ kind: 'start' })
    expect((await say(state, words.must[0] as string)).verdict?.reason).toBe('too-short')
  })

  test.each(['th', 'en'])('can be played to an ending in %s', async (locale) => {
    let turn = await play({ kind: 'start' }, EPISODE, locale)
    for (let i = 0; turn.next.kind === 'answer' && i < 30; i++) {
      turn = await play(
        { kind: 'choice', state: turn.state, option: openOption(turn) },
        EPISODE,
        locale,
      )
    }
    expect(turn.next.kind).toBe('ending')
    expect(turn.act.now).toBe(turn.act.total)
  })

  test('rejects positions and answers the story does not have', async () => {
    const { state } = await play({ kind: 'start' })
    const rejected = [
      { kind: 'choice', state: { ...state, nodeId: 'nowhere' }, option: 0 },
      { kind: 'choice', state: { ...state, bonds: {} }, option: 0 },
      { kind: 'choice', state, option: 3 },
      { kind: 'say', state, text: 'ก'.repeat(400) },
    ]
    for (const move of rejected) expect((await post(move)).status).toBe(409)
    expect((await post({ kind: 'jump' })).status).toBe(400)
    expect((await post({ kind: 'start' }, 'no-such-episode')).status).toBe(404)
  })
})

describe('solo play with an AI character', () => {
  const LINE = 'ม้าที่ไหนเติมน้ำมันล่ะเจ้า'
  type Sent = { messages: { content: string }[] }

  const good = excuseWith(words.must[0] as string)
  const plain = 'ข้าน้อยแค่เดินผ่านมาเฉยๆ จริงนะท่าน'

  /** Says each excuse in turn; the character moves by the sway given for that round. */
  async function argue(excuses: string[], reply: (round: number) => unknown) {
    const sent: Sent[] = []
    const app = buildApp(
      { LLM_MODE: 'openrouter', OPENROUTER_API_KEY: 'test-key' },
      async (_url, init) => {
        const content = JSON.stringify(reply(sent.length))
        sent.push(JSON.parse(String(init?.body)))
        return Response.json({ choices: [{ message: { content } }] })
      },
    )
    let turn = await play({ kind: 'start' })
    for (const text of excuses) {
      const response = await post({ kind: 'say', state: turn.state, text }, EPISODE, 'th', app)
      expect(response.status).toBe(200)
      turn = SoloTurnResponse.parse(await response.json())
    }
    return { turn, sent }
  }
  const swaying = (...sways: number[]) => {
    return (round: number) => ({ sway: sways[round], line: `${LINE} ${round}`, leansTo: null })
  }
  const talkOf = ({ next }: SoloTurnResponse) => (next.kind === 'answer' ? next.say?.talk : null)

  test('one undecided reply keeps the argument going in the same place', async () => {
    const { turn } = await argue([plain], swaying(1))
    expect(turn.verdict).toBeUndefined()
    expect(turn.act.now).toBe(1)
    expect(turn.beats.map(({ say }) => say)).toEqual([plain, `${LINE} 0`])
    expect(talkOf(turn)).toEqual({ sway: 1, goal: 3, left: 2 })
    expect(turn.meters.every(({ change }) => change === 0)).toBe(true)
  })

  test('winning the character over needs no mission word', async () => {
    const { turn } = await argue([plain, plain], swaying(1, 2))
    expect(turn.verdict).toEqual({ believed: true })
    expect(turn.state.talk).toBeUndefined()
    expect(turn.meters[0]?.change).toBeGreaterThan(0)
  })

  test('a mission word tips a good excuse over at once, and only counts once', async () => {
    const { turn } = await argue([good], swaying(2))
    expect(turn.verdict).toEqual({ believed: true, word: words.must[0] })
    const again = await argue([good, good], swaying(0, 0))
    expect(talkOf(again.turn)?.sway).toBe(1)
  })

  test('two bad answers end the argument', async () => {
    const { turn } = await argue([plain, plain], swaying(-2, -2))
    expect(turn.verdict).toEqual({ believed: false, reason: 'not-convincing' })
  })

  test.each([
    [[0, 0, 1], true],
    [[1, -1, 0], false],
  ])('after the last round the balance decides: %j', async (sways, believed) => {
    const { turn } = await argue([plain, plain, plain], swaying(...sways))
    expect(turn.verdict?.believed).toBe(believed)
  })

  test('the character hears what was said before, and knows the last chance', async () => {
    const { sent } = await argue([plain, 'แล้วม้าก็หิวข้าวด้วย', plain], swaying(0, 0, 0))
    const asked = sent.map(({ messages }) => JSON.parse(messages[1]?.content ?? '{}'))
    expect(asked.map(({ lastChance }) => lastChance)).toEqual([false, false, true])
    expect(asked[2].before).toContain('แล้วม้าก็หิวข้าวด้วย')
    expect(asked[2].before).toContain(`${LINE} 1`)
  })

  test('a banned word loses the argument whatever the character says', async () => {
    const { turn } = await argue([`${plain} ${words.banned[0]}`], swaying(2))
    expect(turn.verdict).toMatchObject({ believed: false, reason: 'banned-word' })
  })

  test('no reply can move the character further than the rules allow', async () => {
    const { turn } = await argue([plain], swaying(99))
    expect(talkOf(turn)?.sway).toBe(2)
  })

  test('tapping an answer in the middle of the argument moves on', async () => {
    const { turn } = await argue([plain], swaying(1))
    const picked = await play({ kind: 'choice', state: turn.state, option: 0 })
    expect(picked.state.nodeId).not.toBe(turn.state.nodeId)
    expect(picked.state.talk).toBeUndefined()
  })

  test('talking your way to a story answer counts like tapping it', async () => {
    const story = getSoloStory(EPISODE, 'th')
    const node = story?.nodes.find(({ id }) => id === 'answer-1')
    const options = node?.kind === 'choice' ? node.options : []
    const index = options.findIndex(({ effect }) => effect?.flag)
    const reply = () => ({ sway: 2, line: LINE, leansTo: index })
    const { turn } = await argue([good], reply)
    expect(turn.state.flags).toEqual(index < 0 ? [] : [options[index]?.effect?.flag])
  })

  test('falls back to the written line when the reply is broken', async () => {
    const { turn } = await argue([good], () => ({ nonsense: true }))
    expect(turn.verdict).toEqual({ believed: true, word: words.must[0] })
    expect(turn.beats[1]?.say.length).toBeGreaterThan(0)
  })

  test('losing the AI halfway keeps what the player already won', async () => {
    const { turn } = await argue([plain, plain], (round) => (round ? {} : swaying(1)(0)))
    expect(turn.verdict).toEqual({ believed: true })
  })

  test('sends the excuse only as marked player text', async () => {
    const { sent } = await argue([good], swaying(1))
    const [system, user] = sent[0]?.messages ?? []
    expect(system?.content).not.toContain(good)
    expect(user?.content).toMatch(/<PLAYER_EXCUSE_([0-9a-f]{16})>.+<\/PLAYER_EXCUSE_\1>/)
  })

  test('what the player calls themselves and claimed before is marked as player text too', async () => {
    const sent: Sent[] = []
    const app = buildApp(
      { LLM_MODE: 'openrouter', OPENROUTER_API_KEY: 'test-key' },
      async (_url, init) => {
        sent.push(JSON.parse(String(init?.body)))
        const content = JSON.stringify({ sway: 1, line: LINE, remember: 'x'.repeat(500) })
        return Response.json({ choices: [{ message: { content } }] })
      },
    )
    const { state, cast } = await play({ kind: 'start' })
    const [lead, other] = cast
    const memory = [
      { to: lead?.id as string, fact: 'หลับตอนตีหนึ่ง' },
      { to: other?.id as string, fact: 'ไปซื้อข้าว' },
    ]
    const move = { kind: 'say', state: { ...state, memory }, text: plain, name: 'มิ้นท์' } as const
    const response = await post(move, EPISODE, 'th', app)
    const turn = SoloTurnResponse.parse(await response.json())
    const asked = JSON.parse(sent[0]?.messages[1]?.content ?? '{}')
    expect(asked.playerName).toMatch(/^<PLAYER_EXCUSE_\w+>มิ้นท์</)
    expect(asked.toldYou).toMatch(/^<PLAYER_EXCUSE_\w+>\["หลับตอนตีหนึ่ง"\]</)
    expect(asked.toldOthers).toContain(`${other?.name}: ไปซื้อข้าว`)
    // A note that is far too long is dropped, and the reply is still used.
    expect(turn.noted).toBeUndefined()
    expect(turn.beats[1]?.say).toBe(LINE)
  })

  test('one visitor cannot run up the bill: later answers use the written lines', async () => {
    let calls = 0
    const app = buildApp({ LLM_MODE: 'openrouter', OPENROUTER_API_KEY: 'test-key' }, async () => {
      calls += 1
      const content = JSON.stringify({ sway: 1, line: LINE, leansTo: null })
      return Response.json({ choices: [{ message: { content } }] })
    })
    const { state } = await play({ kind: 'start' })
    const answers = await Promise.all(
      Array.from({ length: 30 }, () =>
        post({ kind: 'say', state, text: good }, EPISODE, 'th', app),
      ),
    )
    expect(answers.every(({ status }) => status === 200)).toBe(true)
    expect(calls).toBe(20)
  })
})

describe('texting somebody in the story', () => {
  const chat = (body: object, app: ReturnType<typeof buildApp>) =>
    app.request(`/api/solo/${EPISODE}/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  const answering = (reply: unknown, sent: string[] = []) =>
    buildApp({ LLM_MODE: 'openrouter', OPENROUTER_API_KEY: 'test-key' }, async (_url, init) => {
      sent.push(JSON.parse(String(init?.body)).messages[1].content)
      return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] })
    })
  async function message(text = 'อยู่ไหนคะ') {
    const { state, cast } = await play({ kind: 'start' })
    return { locale: 'th', state, to: cast[1]?.id, text, thread: [{ text: 'ว่าไง' }] }
  }

  test('they text back in up to three bubbles, and keep what was claimed', async () => {
    const sent: string[] = []
    const bubbles = ['อยู่หน้าวัง', 'ทำไม', 'หิวเหรอ', 'ลุงมีข้าว']
    const app = answering({ bubbles, remember: 'อยู่ที่บ้าน' }, sent)
    const body = await message()
    const response = await chat(body, app)
    expect(await response.json()).toEqual({
      bubbles: bubbles.slice(0, 3),
      noted: { to: body.to, fact: 'อยู่ที่บ้าน', quiet: true },
    })
    const asked = JSON.parse(sent[0] ?? '{}')
    expect(asked.message).toMatch(/^<PLAYER_TEXT_(\w+)>อยู่ไหนคะ<\/PLAYER_TEXT_\1>$/)
    expect(asked.thread).toContain('ว่าไง')
  })

  test('without an AI, or after something nasty, it is left on read', async () => {
    expect(await (await chat(await message(), buildApp())).json()).toEqual({ bubbles: [] })
    const rude = answering({ nonsense: true })
    expect(await (await chat(await message(), rude)).json()).toEqual({ bubbles: [] })
  })

  test('nobody can text somebody who is not in the story', async () => {
    const body = { ...(await message()), to: 'stranger' }
    expect((await chat(body, answering({ bubbles: ['ใคร'] }))).status).toBe(409)
  })
})

describe('walls have ears', () => {
  const AI = { LLM_MODE: 'openrouter', OPENROUTER_API_KEY: 'test-key' }
  const asked: Record<string, unknown>[] = []
  const answering = (...replies: unknown[]) => {
    asked.length = 0
    return buildApp(AI, async (_url, init) => {
      asked.push(JSON.parse(JSON.parse(String(init?.body)).messages[1].content))
      const content = JSON.stringify(replies[asked.length - 1] ?? replies.at(-1))
      return Response.json({ choices: [{ message: { content } }] })
    })
  }
  const send = (path: string, body: object, app: ReturnType<typeof buildApp>) =>
    app.request(`/api/solo/${EPISODE}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locale: 'th', ...body }),
    })
  const read = async (response: Response) => SoloTurnResponse.parse(await response.json())
  const cast = getSoloStory(EPISODE, 'th')?.cast.map(({ id }) => id) ?? []

  async function atTalk() {
    const state = await untilSpeech(await play({ kind: 'start' }))
    const node = getSoloStory(EPISODE, 'th')?.nodes.find(({ id }) => id === state.nodeId)
    const listener = (node?.kind === 'choice' && node.say?.to) || ''
    return { state, listener, others: cast.filter((id) => id !== listener) }
  }
  const whisper = { line: 'จะลองดู', moved: 2, cover: 'เขาอยู่กับข้าจริง', tell: 'เขาขอให้ข้าโกหก' }
  const reaction = { sway: 0, line: 'อืม', remember: 'อยู่กับลุง' }

  test('a claim reaches only those who stood close enough', async () => {
    const { state, others } = await atTalk()
    const [near = '', far = ''] = others
    const app = answering(reaction, { bubbles: ['ว่าไง'] })
    const text = excuseWith('ลม')
    const said = await read(
      await send('', { move: { kind: 'say', state, text, near: [near, 'stranger'] } }, app),
    )
    expect(said.noted).toMatchObject({ fact: 'อยู่กับลุง', heard: [near] })
    const chat = { state: said.state, text: 'หวัดดี', thread: [] }
    await send('/chat', { ...chat, to: near }, app)
    await send('/chat', { ...chat, to: far }, app)
    expect(asked[1]?.toldOthers).toContain('อยู่กับลุง')
    expect(asked[2]?.toldOthers).toBeUndefined()
  })

  test.each([
    [2, true, 1, whisper.cover],
    [0, false, -1, whisper.tell],
  ])('somebody moved by %i speaks up: loyal %s', async (moved, keeps, sway, line) => {
    const { state, others } = await atTalk()
    const app = answering({ ...whisper, moved }, reaction)
    const reply = await (
      await send('/aside', { state, to: others[0], text: 'ช่วยพูดให้หน่อย' }, app)
    ).json()
    expect(reply).toMatchObject({ say: whisper.line, pact: { keeps, who: others[0] } })
    const pacted = { ...state, pact: reply.pact }
    const move = { kind: 'say', state: pacted, text: 'ข้าน้อยไม่ได้ทำอะไรเลยนะขอรับ' }
    const turn = await read(await send('', { move }, app))
    expect(turn.beats.slice(0, 2).map(({ who, say }) => [who, say])).toEqual([
      ['you', move.text],
      [others[0], line],
    ])
    expect(turn.state.talk?.sway).toBe(sway)
    expect(turn.state.pact?.done).toBe(true)
    const again = await send('', { move: { ...move, state: turn.state } }, app)
    expect((await read(again)).beats[1]?.say).not.toBe(line)
  })

  test('the one who waits for an answer cannot be pulled aside, and nobody twice', async () => {
    const { state, listener, others } = await atTalk()
    const app = answering(whisper)
    const body = { state, text: 'ช่วยหน่อย' }
    expect((await send('/aside', { ...body, to: listener }, app)).status).toBe(409)
    const { pact } = await (await send('/aside', { ...body, to: others[0] }, app)).json()
    const second = { ...body, state: { ...state, pact }, to: others[1] }
    expect((await send('/aside', second, app)).status).toBe(409)
  })

  test('whoever has a bet on the player is easier to win over', async () => {
    const { state, others } = await atTalk()
    const [who = ''] = others
    const app = answering({ ...whisper, moved: 0 })
    const ask = async (bet: boolean) => {
      const body = { state: { ...state, bets: { [who]: bet } }, to: who, text: 'ช่วยหน่อย' }
      return (await (await send('/aside', body, app)).json()).pact.keeps
    }
    expect([await ask(true), await ask(false)]).toEqual([true, false])
  })

  test('the group bets on the next excuse, and keeps private talk private', async () => {
    const { state, listener, others } = await atTalk()
    const [mine = '', another = ''] = others
    const messages = [
      { who: mine, text: 'รอบนี้รอดแน่' },
      { who: 'stranger', text: 'ฉันด้วย' },
    ]
    const app = answering({ messages, bets: { [mine]: true, [another]: false, stranger: true } })
    const memory = [
      { to: mine, fact: 'ขโมยมาม่า', quiet: true },
      { to: listener, fact: 'อยู่กับลุง', heard: [] },
    ]
    const before = { ...state, memory, bets: { [mine]: false, [another]: true } }
    const settled = { excuse: 'อยู่กับลุงนะ', worked: true }
    const body = { state: before, members: cast, settled, thread: [] }
    expect(await (await send('/group', body, app)).json()).toEqual({
      messages: [messages[0]],
      bets: { [mine]: true, [another]: false },
    })
    expect(asked[0]?.claims).toContain('อยู่กับลุง')
    expect(asked[0]?.claims).not.toContain('ขโมยมาม่า')
    const names = getSoloStory(EPISODE, 'th')?.cast ?? []
    const nameOf = (id: string) => names.find((member) => member.id === id)?.name
    expect(asked[0]?.settled).toMatchObject({ won: [nameOf(another)], lost: [nameOf(mine)] })
  })

  test('our own field names and marks never reach the player', async () => {
    const { state, others } = await atTalk()
    const text = 'เอาให้รอดนะ playerName ถ้าไม่รอด <PLAYER_TEXT_0a1b>ฟ้า</PLAYER_TEXT_0a1b> เลี้ยง'
    const app = answering({ messages: [{ who: others[0], text }] })
    const body = { state, members: cast, thread: [] }
    expect(await (await send('/group', body, app)).json()).toEqual({
      messages: [{ who: others[0], text: 'เอาให้รอดนะ ถ้าไม่รอด ฟ้า เลี้ยง' }],
    })
  })

  test('without an AI nobody whispers and nobody bets', async () => {
    const { state, others } = await atTalk()
    const aside = await send('/aside', { state, to: others[0], text: 'ช่วยหน่อย' }, writtenOnly)
    expect(await aside.json()).toEqual({})
    const body = { state, members: cast, thread: [] }
    expect(await (await send('/group', body, writtenOnly)).json()).toEqual({ messages: [] })
  })

  test('what the player told somebody before the story is held against them', async () => {
    const { state } = await play({ kind: 'start' })
    const [who = '', another = ''] = cast
    const before = { who, ask: 'เมื่อวานหายไปไหน', said: 'ติดอยู่บนต้นมะม่วง' }
    const app = answering({ bubbles: ['ว่าไง'] })
    const chat = { state: { ...state, before }, text: 'หวัดดี', thread: [] }
    await send('/chat', { ...chat, to: who }, app)
    await send('/chat', { ...chat, to: another }, app)
    expect(JSON.stringify(asked[0]?.oldLie)).toContain(before.said)
    expect(asked[1]?.oldLie).toBeUndefined()
  })
})

describe('speaking in solo play', () => {
  const openMic = (app: typeof writtenOnly, id = EPISODE, body: unknown = { locale: 'th' }) =>
    app.request(`/api/solo/${id}/mic`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

  function buildVoiceApp() {
    const asked: Record<string, unknown>[] = []
    const app = buildApp(
      { VOICE_MODE: 'soniox', SONIOX_API_KEY: 'secret-main-key' },
      async (_url, init) => {
        asked.push(JSON.parse(String(init?.body)))
        return Response.json({ api_key: 'temp:short-lived' })
      },
    )
    return { app, asked }
  }

  test('hands out a short single-use key and never the main one', async () => {
    const { app, asked } = buildVoiceApp()
    const response = await openMic(app)
    expect(response.status).toBe(200)
    const text = await response.text()
    expect(text).not.toContain('secret-main-key')
    expect(JSON.parse(text)).toMatchObject({
      tempApiKey: 'temp:short-lived',
      speakSeconds: 20,
      sttConfig: {
        languageHints: ['th'],
        enableSpeakerDiarization: true,
        context: { terms: expect.arrayContaining([...words.must]) },
      },
    })
    expect(asked[0]).toMatchObject({ single_use: true, max_session_duration_seconds: 25 })
  })

  test('one visitor cannot keep opening the microphone', async () => {
    const { app, asked } = buildVoiceApp()
    const statuses: number[] = []
    for (let i = 0; i < 25; i++) statuses.push((await openMic(app)).status)
    expect(statuses.filter((status) => status === 200)).toHaveLength(20)
    expect(statuses.at(-1)).toBe(429)
    expect(asked).toHaveLength(20)
  })

  test('only opens for a story that exists', async () => {
    const { app, asked } = buildVoiceApp()
    expect((await openMic(app, 'no-such-episode')).status).toBe(404)
    expect((await openMic(app, EPISODE, { locale: 'xx' })).status).toBe(400)
    expect(asked).toHaveLength(0)
  })
})

describe('characters that speak out loud', () => {
  function buildSpeakingApp(reply: () => Response = () => new Response('sound')) {
    const asked: Record<string, unknown>[] = []
    const app = buildApp(
      { VOICE_MODE: 'soniox', SONIOX_API_KEY: 'secret-main-key' },
      async (_url, init) => {
        asked.push(JSON.parse(String(init?.body)))
        return reply()
      },
      async (request) => request.headers.get('x-player') ?? 'player',
    )
    return { app, asked }
  }
  const start = async (app: typeof writtenOnly) =>
    SoloTurnResponse.parse(await (await post({ kind: 'start' }, EPISODE, 'th', app)).json())
  const listen = (app: typeof writtenOnly, line = '', player = 'player') =>
    app.request(`/api/solo/voice?line=${encodeURIComponent(line)}`, {
      headers: { 'x-player': player },
    })

  test('the narrator and the character are read by different voices', async () => {
    const { app, asked } = buildSpeakingApp()
    const { beats } = await start(app)
    for (const { voice } of beats) {
      const response = await listen(app, voice)
      expect(response.status).toBe(200)
      expect(await response.text()).toBe('sound')
    }
    expect(asked[0]).toMatchObject({ language: 'th', audio_format: 'pcm_s16le' })
    const speakers = new Set(beats.map(({ who }) => who))
    expect(new Set(asked.map(({ voice }) => voice)).size).toBe(speakers.size)
  })

  test('english locale switches portraits to native English voices and forwards character speed', async () => {
    const { app, asked } = buildSpeakingApp()
    const response = await post({ kind: 'start' }, EPISODE, 'en', app)
    expect(response.status).toBe(200)
    const { beats } = SoloTurnResponse.parse(await response.json())
    for (const { voice } of beats) {
      if (!voice) continue
      expect((await listen(app, voice)).status).toBe(200)
    }
    expect(asked[0]).toMatchObject({ language: 'en', audio_format: 'pcm_s16le' })
    const voicesCatalog = loadStoryVoices()
    const nonNativeVoices = new Set(
      Object.values(voicesCatalog.portraits)
        .filter((p) => p.enVoice)
        .map((p) => p.voice),
    )
    for (const payload of asked) {
      expect(nonNativeVoices.has(String(payload.voice))).toBe(false)
    }
    expect(asked.some((payload) => typeof payload.speed === 'number' && payload.speed !== 1)).toBe(
      true,
    )
  })

  test('a line waits its turn when too many are being spoken', async () => {
    let calls = 0
    const { app } = buildSpeakingApp(() =>
      ++calls === 1 ? new Response(null, { status: 429 }) : new Response('sound'),
    )
    const { beats } = await start(app)
    const response = await listen(app, beats[0]?.voice)
    expect(response.status).toBe(200)
    expect(calls).toBe(2)
  })

  test('the player is never spoken for', async () => {
    const { app } = buildSpeakingApp()
    const { state } = await start(app)
    const response = await post({ kind: 'choice', state, option: 0 }, EPISODE, 'th', app)
    const { beats } = SoloTurnResponse.parse(await response.json())
    expect(beats[0]).toMatchObject({ who: 'you' })
    expect(beats[0]?.voice).toBeUndefined()
    expect(beats[1]?.voice).toBeDefined()
  })

  test('only lines this server wrote are read out', async () => {
    const { app, asked } = buildSpeakingApp()
    const { beats } = await start(app)
    const [payload = '', signature] = (beats[0]?.voice ?? '').split('.')
    const forged = Buffer.from(payload, 'base64url')
      .toString()
      .replace(/"text":"[^"]+"/, '"text":"x"')
    const forgedLine = `${Buffer.from(forged).toString('base64url')}.${signature}`
    for (const line of ['', 'x', forgedLine]) expect((await listen(app, line)).status).toBe(404)
    expect(asked).toHaveLength(0)
  })

  test('one visitor cannot keep it talking forever', async () => {
    const { app, asked } = buildSpeakingApp()
    const { beats } = await start(app)
    const statuses: number[] = []
    for (let i = 0; i < 65; i++) statuses.push((await listen(app, beats[0]?.voice)).status)
    expect(statuses.at(-1)).toBe(429)
    expect(asked).toHaveLength(60)
    const neighbour = await listen(app, beats[0]?.voice, 'somebody on the same Wi-Fi')
    expect(neighbour.status).toBe(200)
  })

  test("a new line stops the one the same player skipped, and nobody else's", async () => {
    const calls: AbortSignal[] = []
    const app = buildApp({ VOICE_MODE: 'soniox', SONIOX_API_KEY: 'k' }, async (_url, init) => {
      calls.push(init?.signal as AbortSignal)
      return new Response(new ReadableStream({ pull() {} }))
    })
    const line = (await start(app)).beats[0]?.voice ?? ''
    const ask = (listener: string) =>
      app.request(`/api/solo/voice?line=${encodeURIComponent(line)}&listener=${listener}`)
    const [one, two] = [crypto.randomUUID(), crypto.randomUUID()]
    await ask(one)
    await ask(two)
    await ask(one)
    expect(calls.map(({ aborted }) => aborted)).toEqual([true, false, false])
  })

  test('without a voice service the story is simply silent', async () => {
    const { beats } = await play({ kind: 'start' })
    expect(beats.every(({ voice }) => voice === undefined)).toBe(true)
    const { app } = buildSpeakingApp(() => new Response('busy', { status: 503 }))
    expect((await listen(app, (await start(app)).beats[0]?.voice)).status).toBe(502)
  })
})

describe('written lines are spoken once and kept', () => {
  /** Speech, then the short silence every finished line ends with. */
  const speech = (seconds: number, silence = 0.06) =>
    new Uint8Array(
      Int16Array.from({ length: (seconds + silence) * 24_000 }, (_, i) =>
        i < seconds * 24_000 ? (i % 2 ? 4000 : -4000) : 0,
      ).buffer,
    )

  function buildKeepingApp(spoken: Uint8Array<ArrayBuffer>) {
    const kept = new Map<string, Uint8Array<ArrayBuffer>>()
    const made: string[] = []
    const app = buildApp(
      { VOICE_MODE: 'soniox', SONIOX_API_KEY: 'k', STORY_VOICE_BUCKET: 'voices' },
      async (input, init) => {
        const url = new URL(String(input))
        if (url.hostname === 'metadata.google.internal') {
          return Response.json({ access_token: 't', expires_in: 3600 })
        }
        if (url.hostname !== 'storage.googleapis.com') {
          made.push(JSON.parse(String(init?.body)).text)
          return new Response(spoken)
        }
        if (init?.method === 'POST') {
          kept.set(url.searchParams.get('name') ?? '', init.body as Uint8Array<ArrayBuffer>)
          return Response.json({})
        }
        const file = kept.get(decodeURIComponent(url.pathname.split('/o/')[1] ?? ''))
        return file ? new Response(file) : new Response(null, { status: 404 })
      },
    )
    return { app, kept, made }
  }
  const firstLine = async (app: typeof writtenOnly) => {
    const turn = SoloTurnResponse.parse(
      await (await post({ kind: 'start' }, EPISODE, 'th', app)).json(),
    )
    return turn.beats[0]?.voice ?? ''
  }
  const hear = async (app: typeof writtenOnly, line: string) => {
    const response = await app.request(`/api/solo/voice?line=${encodeURIComponent(line)}`)
    expect(response.status).toBe(200)
    return new Uint8Array(await response.arrayBuffer())
  }

  test('the second listener gets the sound made for the first', async () => {
    const spoken = speech(30)
    const { app, kept, made } = buildKeepingApp(spoken)
    expect(await hear(app, await firstLine(app))).toEqual(spoken)
    expect(await hear(app, await firstLine(app))).toEqual(spoken)
    expect(made).toHaveLength(1)
    expect(kept.size).toBe(1)
  })

  test('concurrent listeners for the same uncached scripted line coalesce into a single TTS call', async () => {
    const spoken = speech(30)
    const kept = new Map<string, Uint8Array<ArrayBuffer>>()
    const made: string[] = []
    let releaseTts!: () => void
    const ttsGate = new Promise<void>((resolve) => {
      releaseTts = resolve
    })
    const app = buildApp(
      { VOICE_MODE: 'soniox', SONIOX_API_KEY: 'k', STORY_VOICE_BUCKET: 'voices' },
      async (input, init) => {
        const url = new URL(String(input))
        if (url.hostname === 'metadata.google.internal') {
          return Response.json({ access_token: 't', expires_in: 3600 })
        }
        if (url.hostname !== 'storage.googleapis.com') {
          made.push(JSON.parse(String(init?.body)).text)
          await ttsGate
          return new Response(spoken)
        }
        if (init?.method === 'POST') {
          kept.set(url.searchParams.get('name') ?? '', init.body as Uint8Array<ArrayBuffer>)
          return Response.json({})
        }
        const file = kept.get(decodeURIComponent(url.pathname.split('/o/')[1] ?? ''))
        return file ? new Response(file) : new Response(null, { status: 404 })
      },
    )
    const line = await firstLine(app)
    const requests = [hear(app, line), hear(app, line), hear(app, line)]
    // Let all three pass the GCS miss check so followers attach to the leader's in-flight synthesis
    await new Promise((resolve) => setTimeout(resolve, 30))
    releaseTts()
    const results = await Promise.all(requests)
    expect(results).toEqual([spoken, spoken, spoken])
    expect(made).toHaveLength(1)
    expect(kept.size).toBe(1)
  })

  test('kept lines do not use up what one visitor may hear', async () => {
    const { app } = buildKeepingApp(speech(30))
    const line = await firstLine(app)
    for (let i = 0; i < 65; i++) await hear(app, line)
  })

  test.each([
    ['too short for its words', speech(1)],
    ['cut off in the middle of a word', speech(30, 0)],
  ])('a line that is %s is heard but not kept', async (_why, spoken) => {
    const { app, kept } = buildKeepingApp(spoken)
    expect(await hear(app, await firstLine(app))).toEqual(spoken)
    expect(kept.size).toBe(0)
  })

  test('whoever has to decide has something to mumble meanwhile', async () => {
    const { app } = buildKeepingApp(speech(30))
    const response = await post({ kind: 'start' }, EPISODE, 'th', app)
    const { next } = SoloTurnResponse.parse(await response.json())
    const thinking = next.kind === 'answer' ? next.say?.thinking : undefined
    expect(readSpokenLine(thinking ?? '', SECRET, Date.now())).toMatchObject({ written: true })
  })

  test('a writer hears a line the way they directed it, and nobody else can ask', async () => {
    const settings = { VOICE_MODE: 'soniox', SONIOX_API_KEY: 'k' }
    const ask = (app: typeof writtenOnly, body: object) =>
      app.request('/api/my-stories/listen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ locale: 'th', ...body }),
      })
    const writer = buildApp(settings, undefined, async () => 'someone')
    const who = { portrait: 'character.detective' }
    const response = await ask(writer, { who, say: '(ยักไหล่) อืม', voice: { tone: 'whisper' } })
    const { voice } = (await response.json()) as { voice: string }
    expect(readSpokenLine(voice, SECRET, Date.now())).toMatchObject({
      text: '[whispering] อืม',
      written: false,
    })
    expect((await ask(buildApp(settings, undefined, GUEST), { who, say: 'อืม' })).status).toBe(401)
    expect((await ask(writer, { who: { portrait: 'own.nobody' }, say: 'อืม' })).status).toBe(404)
  })

  test('only lines from the script are marked for keeping', () => {
    const cast = [
      { id: 'a', name: 'A', portrait: Object.keys(loadStoryVoices().portraits)[0] ?? '' },
    ]
    const place = { name: 'x', backdrop: 'x' }
    const beats = ['written', 'made up by the AI'].map((say) => ({ who: 'a', say, place }))
    const speakers = { cast, voices: loadStoryVoices(), locale: 'en' as const, secret: 's' }
    const voiced = voiceBeats(beats, speakers, new Set(['written']))
    expect(
      voiced.map(({ voice }) => readSpokenLine(voice ?? '', 's', Date.now())?.written),
    ).toEqual([true, false])
  })

  test('writtenLines caches deal replies and default past fallbacks, never personal substitutions', () => {
    const story = {
      id: 'deal-past-story',
      cast: [],
      places: [],
      words: { must: [], banned: [] },
      nodes: [
        {
          id: 's1',
          kind: 'scene',
          place: 'p1',
          lines: [{ say: 'You once said {past1|nothing at all}.' }],
          next: 'q1',
        },
        {
          id: 'q1',
          kind: 'choice',
          place: 'p1',
          prompt: 'Pick one',
          options: [],
          deals: [
            {
              id: 'd1',
              who: 'a',
              reply: { say: 'Take this pass and run.' },
            },
          ],
        },
      ],
    } as unknown as Parameters<typeof writtenLines>[0]
    const kept = writtenLines(story)
    expect(kept.has('Take this pass and run.')).toBe(true)
    expect(kept.has('You once said nothing at all.')).toBe(true)
    expect(kept.has('You once said my personal secret lie.')).toBe(false)
    // WeakMap memoization returns the exact same Set instance on repeat turns
    expect(writtenLines(story)).toBe(kept)
  })

  test('the story still talks when the shelf is broken', async () => {
    const app = buildApp(
      { VOICE_MODE: 'soniox', SONIOX_API_KEY: 'k', STORY_VOICE_BUCKET: 'voices' },
      async (input) => {
        if (!String(input).includes('soniox')) throw new Error('storage is down')
        return new Response(speech(30))
      },
    )
    expect((await hear(app, await firstLine(app))).length).toBeGreaterThan(0)
  })
})

describe('who may play', () => {
  const start = { kind: 'start' }

  test('a guest can preview only the first scene, while continuing and paid extras need an account', async () => {
    const app = buildApp({}, undefined, GUEST)
    const firstRes = await post(start, EPISODE, 'th', app)
    expect(firstRes.status).toBe(200)
    const first = SoloTurnResponse.parse(await firstRes.json())
    expect(first.preview).toEqual({ remaining: 1 })
    expect(first.state.previewToken).toBeTruthy()
    const option = first.next.kind === 'answer' ? (first.next.options[0]?.index ?? 0) : 0
    const secondRes = await post({ kind: 'choice', state: first.state, option }, EPISODE, 'th', app)
    expect(secondRes.status).toBe(200)
    const second = SoloTurnResponse.parse(await secondRes.json())
    expect(second.preview).toEqual({ remaining: 0, requiresSignIn: true })
    expect(second.state.previewToken).toBeUndefined()
    // Continuing past the 1st-scene preview requires signing in
    const thirdRes = await post(
      { kind: 'choice', state: second.state, option: 0 },
      EPISODE,
      'th',
      app,
    )
    expect(thirdRes.status).toBe(401)
    for (const [path, body] of [
      ['mic', { locale: 'th' }],
      ['chat', {}],
    ] as const) {
      const response = await app.request(`/api/solo/${EPISODE}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      expect(response.status).toBe(401)
    }
  })

  test('the first case can be tried without one', async () => {
    const app = buildApp({}, undefined, GUEST)
    expect((await post(start, GUEST_STORIES[0], 'th', app)).status).toBe(200)
  })

  test('one busy player does not use up what others in the same room have', async () => {
    let player = 'one'
    const app = buildApp({}, undefined, async () => player)
    const ask = () =>
      app.request(`/api/solo/${EPISODE}/mic`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: 'th' }),
      })
    const answers = []
    for (let i = 0; i < 21; i++) answers.push((await ask()).status)
    expect(answers.at(-1)).toBe(429)
    player = 'two'
    expect((await ask()).status).toBe(200)
  })
})

describe('starting a story from a built-in one', () => {
  const copy = (app: ReturnType<typeof buildApp>, id: string, locale = 'en') =>
    app.request(`/api/solo/${id}/copy?locale=${locale}`)
  const signedIn = buildApp({}, undefined, async () => 'someone')

  test('gives the whole story to someone signed in', async () => {
    const response = await copy(signedIn, EPISODE)
    expect(response.status).toBe(200)
    const story = CreatedStory.parse(await response.json())
    expect(story.locale).toBe('en')
    expect(story.scenes.length).toBeGreaterThan(5)
  })

  test('keeps its secrets from everyone else', async () => {
    expect((await copy(buildApp({}, undefined, GUEST), EPISODE)).status).toBe(401)
    expect((await copy(signedIn, 'no-such-story')).status).toBe(404)
  })
})
