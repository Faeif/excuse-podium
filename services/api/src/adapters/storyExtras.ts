import {
  type ChallengeReplyItem,
  type ChallengeView,
  type CharacterInboxResponse,
  type CharacterMemoryItem,
  type CharacterMemoryKind,
  type CharacterMessageItem,
  type CharacterThread,
  type ChatChannel,
  type CreateChallengeRequest,
  CreatedStory,
  coverOf,
  type Locale,
  type SoulConfig,
  type SpeakerKind,
  type StoryPresentation,
  type TrophyItem,
  type TrophyShelfResponse,
  type WeeklyPromptEntry,
  type WeeklyPromptView,
} from '@ep/contracts'
import { activeWeeklyPrompt, createdSoloStory, getSoloStory, type SoloStory } from '@ep/scenarios'
import type { Pool } from 'pg'
import { z } from 'zod'
import {
  buildCompactSummary,
  classifyNewMemory,
  inferImportance,
  MAX_ACTIVE_MEMORIES_PER_THREAD,
  type MemoryVisibility,
  ROLLING_SUMMARY_INTERVAL,
  type StoredMemory,
} from '../domain/memoryEngine.ts'
import { keepsakeForEnding } from '../domain/soloPlay.ts'
import { findPublishedStory } from '../routes/createdStories.ts'
import { withUserScope } from './postgres.ts'
import type { ProgressRow, StoryProgressStore } from './storyProgress.ts'

const MAX_CHALLENGE_REPLIES = 30
const MAX_INBOX_STORIES = 18
const MAX_MESSAGES_PER_THREAD = 30

export async function resolveStoryForExtras(
  pool: Pool | undefined,
  slug: string,
  locale: Locale,
  version?: number | null,
): Promise<{
  story: SoloStory
  isCreatorStory: boolean
  soulConfig?: SoulConfig | undefined
  presentation?: StoryPresentation | undefined
} | null> {
  const written = getSoloStory(slug, locale)
  if (written) return { story: written, isCreatorStory: false }
  if (!pool || !z.uuid().safeParse(slug).success) return null
  const published = await findPublishedStory(pool, slug, version ?? undefined)
  if (!published) return null
  return {
    story: createdSoloStory(published.story),
    isCreatorStory: true,
    ...(published.story.soulConfig ? { soulConfig: published.story.soulConfig } : {}),
    ...(published.story.presentation ? { presentation: published.story.presentation } : {}),
  }
}

export async function buildTrophyShelf(
  pool: Pool | undefined,
  progress: StoryProgressStore,
  userId: string,
  locale: Locale,
): Promise<TrophyShelfResponse> {
  const rows = await progress.detailed(userId, 200)
  const trophies: TrophyItem[] = []
  for (const row of rows) {
    const resolved = await resolveStoryForExtras(pool, row.story, locale)
    const story = resolved?.story
    const isCreatorStory = resolved?.isCreatorStory ?? z.uuid().safeParse(row.story).success
    const storyTitle = story?.title ?? row.last.storyTitle ?? row.story
    for (const endingId of row.endings) {
      const saved = row.keepsakes[endingId]
      const node = story?.nodes.find((n) => n.kind === 'ending' && n.id === endingId)
      if (saved) {
        trophies.push({
          story: row.story,
          storyTitle: saved.storyTitle ?? storyTitle,
          endingId,
          endingTitle: saved.endingTitle,
          tone: saved.tone,
          asset: saved.asset,
          name: saved.name,
          unlockedAt: saved.unlockedAt,
          ...(isCreatorStory && { isCreatorStory: true }),
        })
        continue
      }
      if (node && node.kind === 'ending' && story) {
        const fallback = keepsakeForEnding(story, node)
        trophies.push({
          story: row.story,
          storyTitle,
          endingId,
          endingTitle: node.title,
          tone: node.tone,
          asset: fallback.asset,
          name: fallback.name,
          unlockedAt: row.updatedAt,
          ...(isCreatorStory && { isCreatorStory: true }),
        })
        continue
      }
      trophies.push({
        story: row.story,
        storyTitle,
        endingId,
        endingTitle: row.last.ending === endingId ? row.last.title : endingId,
        tone: row.last.ending === endingId && row.last.tone ? row.last.tone : 'good',
        asset: 'prop.golden-trophy',
        name: (row.last.ending === endingId ? row.last.title : endingId).slice(0, 60),
        unlockedAt: row.updatedAt,
        ...(isCreatorStory && { isCreatorStory: true }),
      })
    }
  }
  trophies.sort((a, b) => b.unlockedAt.localeCompare(a.unlockedAt))
  return { trophies, total: trophies.length }
}

interface ChallengeRow {
  id: string
  creator_id: string | null
  story_id: string
  version: number | null
  locale: Locale
  node_id: string
  story_title: string
  prompt: string
  listener_id: string
  listener_name: string
  listener_portrait: string
  backdrop: string
  challenger_name: string
  challenger_answer: string
  challenger_reply: string
  challenger_believed: boolean
  created_at: Date
}

interface ChallengeReplyRow {
  id: string
  responder_name: string
  answer: string
  reply: string
  believed: boolean
  created_at: Date
}

function toChallengeView(row: ChallengeRow, replies: ChallengeReplyRow[]): ChallengeView {
  return {
    id: row.id,
    storyId: row.story_id,
    version: row.version,
    locale: row.locale,
    storyTitle: row.story_title,
    prompt: row.prompt,
    listenerName: row.listener_name,
    listenerPortrait: row.listener_portrait,
    backdrop: row.backdrop,
    challengerName: row.challenger_name,
    challengerAnswer: row.challenger_answer,
    challengerReply: row.challenger_reply,
    challengerBelieved: row.challenger_believed,
    createdAt: row.created_at.toISOString(),
    replies: replies.map((item) => ({
      id: item.id,
      responderName: item.responder_name,
      answer: item.answer,
      reply: item.reply,
      believed: item.believed,
      createdAt: item.created_at.toISOString(),
    })),
  }
}

export async function insertChallenge(
  pool: Pool,
  creatorId: string | null,
  input: CreateChallengeRequest,
  resolved: { nodeId: string; listenerId: string },
): Promise<ChallengeView> {
  const { rows } = await pool.query<ChallengeRow>(
    `INSERT INTO story_challenges(
       creator_id, story_id, version, locale, node_id, story_title, prompt,
       listener_id, listener_name, listener_portrait, backdrop,
       challenger_name, challenger_answer, challenger_reply, challenger_believed
     ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     RETURNING *`,
    [
      creatorId,
      input.storyId,
      input.version ?? null,
      input.locale,
      resolved.nodeId,
      input.storyTitle,
      input.prompt,
      resolved.listenerId,
      input.listenerName,
      input.listenerPortrait,
      input.backdrop,
      input.challengerName,
      input.challengerAnswer,
      input.challengerReply,
      input.challengerBelieved,
    ],
  )
  return toChallengeView(rows[0] as ChallengeRow, [])
}

export async function loadChallenge(
  pool: Pool,
  id: string,
): Promise<{
  view: ChallengeView
  nodeId: string
  listenerId: string
  creatorId: string | null
} | null> {
  const { rows } = await pool.query<ChallengeRow>('SELECT * FROM story_challenges WHERE id=$1', [
    id,
  ])
  const row = rows[0]
  if (!row) return null
  const replies = await pool.query<ChallengeReplyRow>(
    `SELECT id, responder_name, answer, reply, believed, created_at
     FROM story_challenge_replies
     WHERE challenge_id=$1
     ORDER BY created_at DESC
     LIMIT $2`,
    [id, MAX_CHALLENGE_REPLIES],
  )
  return {
    view: toChallengeView(row, replies.rows),
    nodeId: row.node_id,
    listenerId: row.listener_id,
    creatorId: row.creator_id,
  }
}

export async function insertChallengeReply(
  pool: Pool,
  challengeId: string,
  userId: string | null,
  reply: { responderName: string; answer: string; reply: string; believed: boolean },
): Promise<ChallengeReplyItem> {
  const { rows } = await pool.query<ChallengeReplyRow>(
    `INSERT INTO story_challenge_replies(challenge_id, user_id, responder_name, answer, reply, believed)
     VALUES($1,$2,$3,$4,$5,$6)
     RETURNING id, responder_name, answer, reply, believed, created_at`,
    [challengeId, userId, reply.responderName, reply.answer, reply.reply, reply.believed],
  )
  const item = rows[0] as ChallengeReplyRow
  return {
    id: item.id,
    responderName: item.responder_name,
    answer: item.answer,
    reply: item.reply,
    believed: item.believed,
    createdAt: item.created_at.toISOString(),
  }
}

function pickInboxCharacter(story: SoloStory, row: ProgressRow) {
  const preferredId = row.last.told?.who ?? row.last.memory?.[0]?.to
  return story.cast.find(({ id }) => id === preferredId) ?? story.cast[0]
}

/** Grounded follow-up opener written from the player's actual ending and quoted lie. */
export function buildCharacterOpener(
  story: SoloStory,
  row: ProgressRow,
  characterName: string,
  locale: Locale,
): string {
  const said = row.last.told?.said?.trim()
  const endingTitle = row.last.title
  if (locale !== 'th') {
    if (said) {
      return `Hey, still thinking about “${endingTitle}”. I haven't forgotten you telling me “${said}” — want to explain yourself now?`
    }
    return `Hey, it's ${characterName} from ${story.title}. After “${endingTitle}”, I figured I'd check in — still sticking to your story?`
  }
  if (said) {
    return `นี่ ${characterName} นะ จบเรื่อง “${endingTitle}” ไปแล้วยังคาใจประโยคที่เธอพูดว่า “${said}” อยู่เลย ตกลงจริงหรือแถกันแน่?`
  }
  return `ทักมาจาก ${characterName} เรื่อง “${story.title}” หลังจบแบบ “${endingTitle}” เป็นไงบ้าง ยังจะยืนยันคำเดิมอยู่ไหม?`
}

/** Strips internal bracketed prefixes like `[Party 3-16P]` from display titles. */
function cleanDisplayTitle(title: string): string {
  return title.replace(/^\[[^\]]+\]\s*/, '').trim() || title
}

function buildDirectChatOpener(story: SoloStory, characterName: string, locale: Locale): string {
  const firstSpoken = story.nodes
    .flatMap((n) => (n.kind === 'scene' ? n.lines : []))
    .find((b) => Boolean(b.who) && b.say.trim().length >= 8)?.say
  const cleanTitle = cleanDisplayTitle(story.title)
  if (firstSpoken) return firstSpoken.slice(0, 220)
  if (locale !== 'th') {
    return `Hey, I'm ${characterName} from “${cleanTitle}”. What's on your mind?`
  }
  return `หวัดดี เรา ${characterName} จากเรื่อง “${cleanTitle}” ทักมามีอะไรอยากคุยหรืออยากลองของเหรอ?`
}

interface CharacterThreadRow {
  story: string
  character_id: string
  started_at: Date
  hidden_at: Date | null
  summary: string | null
  summary_msg_count: number
  player_persona: string | null
}

async function loadCharacterThreadRows(pool: Pool, userId: string): Promise<CharacterThreadRow[]> {
  try {
    const res = await withUserScope(pool, userId, (db) =>
      db.query<CharacterThreadRow>(
        `SELECT story, character_id, started_at, hidden_at,
                summary, COALESCE(summary_msg_count, 0) AS summary_msg_count, player_persona
         FROM character_threads
         WHERE user_id=$1
         ORDER BY started_at DESC
         LIMIT $2`,
        [userId, MAX_INBOX_STORIES * 2],
      ),
    )
    return res.rows
  } catch (error) {
    const code = (error as { code?: string } | null)?.code
    if (code === '42P01') return []
    if (code === '42703') {
      // Fallback for databases before migration 030.
      const res = await withUserScope(pool, userId, (db) =>
        db.query<{ story: string; character_id: string; started_at: Date; hidden_at: Date | null }>(
          `SELECT story, character_id, started_at, hidden_at
           FROM character_threads WHERE user_id=$1 ORDER BY started_at DESC LIMIT $2`,
          [userId, MAX_INBOX_STORIES * 2],
        ),
      )
      return res.rows.map((r) => ({
        ...r,
        summary: null,
        summary_msg_count: 0,
        player_persona: null,
      }))
    }
    throw error
  }
}

export async function startCharacterThread(
  pool: Pool,
  userId: string,
  storyId: string,
  characterId: string,
): Promise<void> {
  await withUserScope(pool, userId, (db) =>
    db.query(
      `INSERT INTO character_threads(user_id, story, character_id, started_at, hidden_at)
       VALUES($1, $2, $3, now(), NULL)
       ON CONFLICT (user_id, story)
       DO UPDATE SET character_id = EXCLUDED.character_id, hidden_at = NULL, started_at = now()`,
      [userId, storyId, characterId],
    ),
  )
}

export async function updateCharacterPersona(
  pool: Pool,
  userId: string,
  storyId: string,
  characterId: string,
  persona: string,
): Promise<string | null> {
  const clean = persona.trim() || null
  await withUserScope(pool, userId, (db) =>
    db.query(
      `INSERT INTO character_threads(user_id, story, character_id, started_at, hidden_at, player_persona)
       VALUES($1, $2, $3, now(), NULL, $4)
       ON CONFLICT (user_id, story)
       DO UPDATE SET player_persona = EXCLUDED.player_persona, hidden_at = NULL`,
      [userId, storyId, characterId, clean],
    ),
  )
  return clean
}

export async function deleteCharacterThread(
  pool: Pool,
  userId: string,
  storyId: string,
  opts?: { resetOnly?: boolean | undefined; channel?: ChatChannel | undefined },
): Promise<void> {
  await withUserScope(pool, userId, async (db) => {
    if (opts?.channel) {
      await db.query(
        `DELETE FROM character_messages WHERE user_id=$1 AND story=$2 AND channel=$3`,
        [userId, storyId, opts.channel],
      )
    } else {
      await db.query(`DELETE FROM character_messages WHERE user_id=$1 AND story=$2`, [
        userId,
        storyId,
      ])
    }
    if (!opts?.resetOnly) {
      await db.query(
        `INSERT INTO character_threads(user_id, story, character_id, started_at, hidden_at)
         VALUES($1, $2, 'lead', now(), now())
         ON CONFLICT (user_id, story)
         DO UPDATE SET hidden_at = now()`,
        [userId, storyId],
      )
    }
  })
}

interface StoredMessageRow {
  id: string
  story: string
  character_id: string
  sender: 'character' | 'player'
  body: string
  created_at: Date
  channel?: ChatChannel
  speaker_id?: string | null
  speaker_kind?: SpeakerKind
}

async function queryStoredMessages(pool: Pool, userId: string): Promise<StoredMessageRow[]> {
  try {
    const res = await withUserScope(pool, userId, (db) =>
      db.query<StoredMessageRow>(
        `SELECT id, story, character_id, sender, body, created_at, channel, speaker_id, speaker_kind
         FROM character_messages
         WHERE user_id=$1
         ORDER BY created_at ASC, id ASC`,
        [userId],
      ),
    )
    return res.rows
  } catch (error) {
    if ((error as { code?: string } | null)?.code === '42703') {
      const res = await withUserScope(pool, userId, (db) =>
        db.query<StoredMessageRow>(
          `SELECT id, story, character_id, sender, body, created_at
           FROM character_messages WHERE user_id=$1 ORDER BY created_at ASC`,
          [userId],
        ),
      )
      return res.rows
    }
    throw error
  }
}

export async function loadChannelMessages(
  pool: Pool,
  userId: string,
  storyId: string,
  channel: ChatChannel,
  castNameOf: (id: string) => string | undefined,
  cursor?: string | null,
  limit = 30,
): Promise<{ messages: CharacterMessageItem[]; nextCursor: string | null }> {
  const safeLimit = Math.max(1, Math.min(60, limit))
  let beforeIso: string | null = null
  if (cursor) {
    const parsed = new Date(cursor)
    if (!Number.isNaN(parsed.getTime())) beforeIso = parsed.toISOString()
  }
  const res = await withUserScope(pool, userId, (db) =>
    db.query<StoredMessageRow>(
      `SELECT id, story, character_id, sender, body, created_at, channel, speaker_id, speaker_kind
       FROM character_messages
       WHERE user_id=$1 AND story=$2 AND channel=$3
         AND ($4::timestamptz IS NULL OR created_at < $4::timestamptz)
       ORDER BY created_at DESC, id DESC
       LIMIT $5`,
      [userId, storyId, channel, beforeIso, safeLimit + 1],
    ),
  )
  const hasMore = res.rows.length > safeLimit
  const slice = res.rows.slice(0, safeLimit).reverse()
  const messages: CharacterMessageItem[] = slice.map((row) => {
    const speakerId = row.speaker_id ?? row.character_id
    const speakerKind: SpeakerKind =
      row.speaker_kind ?? (row.sender === 'player' ? 'player' : 'character')
    const speakerName =
      speakerKind === 'director'
        ? 'Director'
        : speakerKind === 'character'
          ? castNameOf(speakerId)
          : undefined
    return {
      id: row.id,
      sender: row.sender,
      body: row.body,
      createdAt: row.created_at.toISOString(),
      channel: row.channel ?? channel,
      speakerId,
      ...(speakerName ? { speakerName } : {}),
      speakerKind,
    }
  })
  const nextCursor = hasMore ? (slice[0]?.created_at.toISOString() ?? null) : null
  return { messages, nextCursor }
}

function buildSceneOpener(story: SoloStory, locale: Locale): CharacterMessageItem {
  const cleanTitle = cleanDisplayTitle(story.title)
  const names = story.cast
    .slice(0, 3)
    .map((c) => c.name)
    .join(', ')
  const body =
    locale === 'en'
      ? `Scene live — "${cleanTitle}". ${names} are right here with you. Set the tone, drop a bold line, or tap Add tension to shake things up.`
      : `เปิดฉากสด — “${cleanTitle}” (${names} อยู่ในฉากพร้อมกันแล้ว) พิมพ์เปิดบทพูดได้เลย หรือกด “เติมดราม่า” ให้ผู้กำกับโยนจังหวะพลิกล็อก!`
  return {
    id: `scene-opener-${story.id}`,
    sender: 'character',
    body,
    createdAt: new Date(0).toISOString(),
    channel: 'scene',
    speakerId: 'director',
    speakerName: 'Director',
    speakerKind: 'director',
  }
}

export async function loadCharacterInbox(
  pool: Pool,
  progress: StoryProgressStore,
  userId: string,
  locale: Locale,
): Promise<CharacterInboxResponse> {
  const [rows, threadRows, storedRows] = await Promise.all([
    progress.detailed(userId, MAX_INBOX_STORIES),
    loadCharacterThreadRows(pool, userId),
    queryStoredMessages(pool, userId),
  ])

  const hiddenStories = new Set(threadRows.filter((t) => t.hidden_at !== null).map((t) => t.story))
  const explicitByStory = new Map(
    threadRows.filter((t) => t.hidden_at === null).map((t) => [t.story, t]),
  )
  const progressByStory = new Map(rows.map((r) => [r.story, r]))

  const storyIds: string[] = []
  const seen = new Set<string>()
  for (const row of threadRows) {
    if (row.hidden_at !== null || seen.has(row.story)) continue
    seen.add(row.story)
    storyIds.push(row.story)
  }
  for (const row of rows) {
    if (hiddenStories.has(row.story) || seen.has(row.story)) continue
    seen.add(row.story)
    storyIds.push(row.story)
  }
  const activeIds = storyIds.slice(0, MAX_INBOX_STORIES)
  if (activeIds.length === 0) return { threads: [] }

  const dmByStory = new Map<string, StoredMessageRow[]>()
  const sceneByStory = new Map<string, StoredMessageRow[]>()
  for (const msg of storedRows) {
    const ch = msg.channel ?? 'dm'
    const map = ch === 'scene' ? sceneByStory : dmByStory
    const list = map.get(msg.story) ?? []
    list.push(msg)
    map.set(msg.story, list)
  }

  // Batch resolve stories in parallel to eliminate sequential N+1 round-trips.
  const resolvedList = await Promise.all(
    activeIds.map(async (id) => ({ id, resolved: await resolveStoryForExtras(pool, id, locale) })),
  )

  const threads: CharacterThread[] = []
  for (const { id: storyId, resolved } of resolvedList) {
    if (!resolved) continue
    const { story } = resolved
    const progressRow = progressByStory.get(storyId)
    const explicitRow = explicitByStory.get(storyId)
    const char =
      (explicitRow ? story.cast.find((c) => c.id === explicitRow.character_id) : undefined) ??
      (progressRow ? pickInboxCharacter(story, progressRow) : story.cast[0])
    if (!char) continue

    const castNameOf = (id: string) => story.cast.find((c) => c.id === id)?.name
    const mapRow = (msg: StoredMessageRow, fallbackChannel: ChatChannel): CharacterMessageItem => {
      const speakerId = msg.speaker_id ?? msg.character_id
      const speakerKind: SpeakerKind =
        msg.speaker_kind ?? (msg.sender === 'player' ? 'player' : 'character')
      const speakerName =
        speakerKind === 'director'
          ? 'Director'
          : speakerKind === 'character'
            ? castNameOf(speakerId)
            : undefined
      return {
        id: msg.id,
        sender: msg.sender,
        body: msg.body,
        createdAt: msg.created_at.toISOString(),
        channel: msg.channel ?? fallbackChannel,
        speakerId,
        ...(speakerName ? { speakerName } : {}),
        speakerKind,
      }
    }

    const firstPlace = story.places[0]
    const backdrop = firstPlace?.backdrop ?? 'backdrop.classroom-r301'
    const stagePreset =
      firstPlace?.stageVisual?.kind === 'stage-3d' ? firstPlace.stageVisual.preset : undefined
    const isDirectChat = !progressRow
    const baseTimestamp =
      progressRow?.updatedAt ?? explicitRow?.started_at.toISOString() ?? new Date().toISOString()
    const opener: CharacterMessageItem = {
      id: `opener-${storyId}`,
      sender: 'character',
      body: progressRow
        ? buildCharacterOpener(story, progressRow, char.name, locale)
        : buildDirectChatOpener(story, char.name, locale),
      createdAt: baseTimestamp,
      channel: 'dm',
      speakerId: char.id,
      speakerName: char.name,
      speakerKind: 'character',
    }
    const savedDm = (dmByStory.get(storyId) ?? [])
      .slice(-MAX_MESSAGES_PER_THREAD)
      .map((r) => mapRow(r, 'dm'))
    const savedScene = (sceneByStory.get(storyId) ?? [])
      .slice(-MAX_MESSAGES_PER_THREAD)
      .map((r) => mapRow(r, 'scene'))
    const messages = [opener, ...savedDm]
    const sceneOpener = { ...buildSceneOpener(story, locale), createdAt: baseTimestamp }
    const sceneMessages = [sceneOpener, ...savedScene]

    const latestDm = messages.at(-1)?.createdAt ?? baseTimestamp
    const latestScene = savedScene.at(-1)?.createdAt ?? ''
    const updatedAt = latestScene.localeCompare(latestDm) > 0 ? latestScene : latestDm

    const localizedEndingTitle = (() => {
      if (!progressRow) return locale === 'en' ? 'Direct chat' : 'แชตตรง'
      const matchedNode = story.nodes.find(
        (n) => n.kind === 'ending' && n.id === progressRow.last.ending,
      )
      return matchedNode?.kind === 'ending' ? matchedNode.title : progressRow.last.title
    })()

    threads.push({
      story: storyId,
      storyTitle: cleanDisplayTitle(story.title),
      endingId: progressRow?.last.ending ?? 'direct-chat',
      endingTitle: localizedEndingTitle,
      characterId: char.id,
      characterName: char.name,
      portrait: char.portrait ?? 'avatar.f1-creator',
      ...(char.visual ? { visual: char.visual } : {}),
      ...(stagePreset ? { stagePreset } : {}),
      ...(isDirectChat ? { isDirectChat: true } : {}),
      playerPersona: explicitRow?.player_persona ?? null,
      summary: explicitRow?.summary ?? null,
      cast: story.cast.map((c) => ({
        id: c.id,
        name: c.name,
        portrait: c.portrait ?? 'avatar.f1-creator',
        ...(c.visual ? { visual: c.visual } : {}),
        ...(c.relation ? { relation: c.relation } : {}),
      })),
      backdrop,
      updatedAt,
      messages,
      sceneMessages,
    })
  }
  threads.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return { threads }
}

export async function loadCharacterMemories(
  pool: Pool,
  userId: string,
  storyId: string,
): Promise<CharacterMemoryItem[]> {
  try {
    const res = await withUserScope(pool, userId, (db) =>
      db.query<{
        id: string
        kind: CharacterMemoryKind
        content: string
        importance: number
        visibility: MemoryVisibility
        access_count: number
        created_at: Date
      }>(
        `SELECT id, kind, content,
                COALESCE(importance, 3) AS importance,
                COALESCE(visibility, 'private') AS visibility,
                COALESCE(access_count, 0) AS access_count,
                created_at
         FROM character_memories
         WHERE user_id=$1 AND story=$2 AND superseded_by IS NULL
         ORDER BY (CASE WHEN kind='pin' THEN 0 ELSE 1 END), importance DESC, created_at DESC
         LIMIT 60`,
        [userId, storyId],
      ),
    )
    return res.rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      content: r.content,
      importance: r.importance,
      visibility: r.visibility,
      accessCount: r.access_count,
      createdAt: r.created_at.toISOString(),
    }))
  } catch (error) {
    const code = (error as { code?: string } | null)?.code
    if (code === '42P01') return []
    if (code === '42703') {
      const res = await withUserScope(pool, userId, (db) =>
        db.query<{ id: string; kind: CharacterMemoryKind; content: string; created_at: Date }>(
          `SELECT id, kind, content, created_at
           FROM character_memories WHERE user_id=$1 AND story=$2 ORDER BY created_at DESC LIMIT 30`,
          [userId, storyId],
        ),
      )
      return res.rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        content: r.content,
        createdAt: r.created_at.toISOString(),
      }))
    }
    throw error
  }
}

export async function loadStoredMemoriesForRanking(
  pool: Pool,
  userId: string,
  storyId: string,
): Promise<StoredMemory[]> {
  try {
    const res = await withUserScope(pool, userId, (db) =>
      db.query<{
        id: string
        character_id: string
        kind: CharacterMemoryKind
        content: string
        importance: number
        visibility: MemoryVisibility
        access_count: number
        last_accessed_at: Date
        created_at: Date
        superseded_by: string | null
      }>(
        `SELECT id, character_id, kind, content,
                COALESCE(importance, 3) AS importance,
                COALESCE(visibility, 'private') AS visibility,
                COALESCE(access_count, 0) AS access_count,
                COALESCE(last_accessed_at, created_at) AS last_accessed_at,
                created_at, superseded_by
         FROM character_memories
         WHERE user_id=$1 AND story=$2 AND superseded_by IS NULL
         ORDER BY created_at DESC
         LIMIT $3`,
        [userId, storyId, MAX_ACTIVE_MEMORIES_PER_THREAD],
      ),
    )
    return res.rows.map((r) => ({
      id: r.id,
      characterId: r.character_id,
      kind: r.kind,
      content: r.content,
      importance: r.importance,
      visibility: r.visibility,
      accessCount: r.access_count,
      lastAccessedAt: r.last_accessed_at,
      createdAt: r.created_at,
      supersededBy: r.superseded_by,
    }))
  } catch (error) {
    const code = (error as { code?: string } | null)?.code
    if (code === '42P01' || code === '42703') return []
    throw error
  }
}

export async function recordMemoryAccess(
  pool: Pool,
  userId: string,
  memoryIds: readonly string[],
): Promise<void> {
  if (memoryIds.length === 0) return
  try {
    await withUserScope(pool, userId, (db) =>
      db.query(
        `UPDATE character_memories
         SET access_count = access_count + 1, last_accessed_at = now()
         WHERE user_id=$1 AND id = ANY($2::uuid[])`,
        [userId, memoryIds],
      ),
    )
  } catch {
    // Non-critical reinforcement counter update; ignore if pre-030 schema.
  }
}

export async function addCharacterMemory(
  pool: Pool,
  userId: string,
  storyId: string,
  characterId: string,
  kind: CharacterMemoryKind,
  content: string,
  opts?: { importance?: number | undefined; visibility?: MemoryVisibility | undefined },
): Promise<CharacterMemoryItem> {
  const importance = opts?.importance ?? (kind === 'pin' ? 5 : inferImportance(content))
  const visibility: MemoryVisibility = opts?.visibility ?? (kind === 'pin' ? 'shared' : 'private')
  try {
    const res = await withUserScope(pool, userId, (db) =>
      db.query<{
        id: string
        kind: CharacterMemoryKind
        content: string
        importance: number
        visibility: MemoryVisibility
        access_count: number
        created_at: Date
      }>(
        `INSERT INTO character_memories(user_id, story, character_id, kind, content, importance, visibility)
         VALUES($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, kind, content, importance, visibility, access_count, created_at`,
        [userId, storyId, characterId, kind, content, importance, visibility],
      ),
    )
    const row = res.rows[0] as {
      id: string
      kind: CharacterMemoryKind
      content: string
      importance: number
      visibility: MemoryVisibility
      access_count: number
      created_at: Date
    }
    return {
      id: row.id,
      kind: row.kind,
      content: row.content,
      importance: row.importance,
      visibility: row.visibility,
      accessCount: row.access_count,
      createdAt: row.created_at.toISOString(),
    }
  } catch (error) {
    if ((error as { code?: string } | null)?.code === '42703') {
      const legacyKind = kind === 'pin' ? 'pin' : 'memory'
      const res = await withUserScope(pool, userId, (db) =>
        db.query<{ id: string; kind: CharacterMemoryKind; content: string; created_at: Date }>(
          `INSERT INTO character_memories(user_id, story, character_id, kind, content)
           VALUES($1, $2, $3, $4, $5) RETURNING id, kind, content, created_at`,
          [userId, storyId, characterId, legacyKind, content],
        ),
      )
      const row = res.rows[0] as {
        id: string
        kind: CharacterMemoryKind
        content: string
        created_at: Date
      }
      return {
        id: row.id,
        kind: row.kind,
        content: row.content,
        createdAt: row.created_at.toISOString(),
      }
    }
    throw error
  }
}

/** Auto-extracts and deduplicates/supersedes a memory fact returned by the LLM at $0 extra call. */
export async function applyAutoMemoryFact(
  pool: Pool,
  userId: string,
  storyId: string,
  characterId: string,
  fact: string,
  visibility: MemoryVisibility,
  existing: readonly StoredMemory[],
): Promise<CharacterMemoryItem | null> {
  const decision = classifyNewMemory(fact, existing)
  if (decision.action === 'skip') return null
  const created = await addCharacterMemory(
    pool,
    userId,
    storyId,
    characterId,
    'auto',
    fact.slice(0, 200),
    {
      importance: inferImportance(fact),
      visibility,
    },
  )
  if (decision.action === 'supersede') {
    await withUserScope(pool, userId, (db) =>
      db.query(`UPDATE character_memories SET superseded_by=$1 WHERE user_id=$2 AND id=$3`, [
        created.id,
        userId,
        decision.targetId,
      ]),
    ).catch(() => {})
  }
  return created
}

/** Updates rolling narrative summary every ROLLING_SUMMARY_INTERVAL messages without blocking chat. */
export async function maybeUpdateRollingSummary(
  pool: Pool,
  userId: string,
  storyId: string,
  characterId: string,
  previousSummary: string | null | undefined,
  exchanges: readonly { sender: string; body: string }[],
): Promise<void> {
  if (exchanges.length < ROLLING_SUMMARY_INTERVAL) return
  if (exchanges.length % ROLLING_SUMMARY_INTERVAL !== 0) return
  const nextSummary = buildCompactSummary(previousSummary, exchanges)
  await withUserScope(pool, userId, (db) =>
    db.query(
      `INSERT INTO character_threads(user_id, story, character_id, started_at, summary, summary_msg_count)
       VALUES($1, $2, $3, now(), $4, $5)
       ON CONFLICT (user_id, story)
       DO UPDATE SET summary = EXCLUDED.summary, summary_msg_count = EXCLUDED.summary_msg_count`,
      [userId, storyId, characterId, nextSummary, exchanges.length],
    ),
  ).catch(() => {})
}

export async function deleteCharacterMemory(
  pool: Pool,
  userId: string,
  storyId: string,
  memoryId: string,
): Promise<void> {
  await withUserScope(pool, userId, (db) =>
    db.query(`DELETE FROM character_memories WHERE user_id=$1 AND story=$2 AND id=$3`, [
      userId,
      storyId,
      memoryId,
    ]),
  )
}

export interface ReplyBeatInput {
  speakerId: string
  speakerKind: SpeakerKind
  body: string
}

export async function appendCharacterExchange(
  pool: Pool,
  userId: string,
  storyId: string,
  characterId: string,
  playerBody: string,
  characterBodyOrBeats: string | readonly ReplyBeatInput[],
  channel: ChatChannel = 'dm',
): Promise<CharacterMessageItem[]> {
  const beats: readonly ReplyBeatInput[] =
    typeof characterBodyOrBeats === 'string'
      ? [{ speakerId: characterId, speakerKind: 'character', body: characterBodyOrBeats }]
      : characterBodyOrBeats

  return withUserScope(pool, userId, async (db) => {
    const inserted: CharacterMessageItem[] = []
    const baseMs = Date.now()
    const playerTs = new Date(baseMs)
    try {
      const p = await db.query<{ id: string; created_at: Date }>(
        `INSERT INTO character_messages(user_id, story, character_id, sender, body, channel, speaker_id, speaker_kind, created_at)
         VALUES($1,$2,$3,'player',$4,$5,'player','player',$6)
         RETURNING id, created_at`,
        [userId, storyId, characterId, playerBody, channel, playerTs],
      )
      if (p.rows[0]) {
        inserted.push({
          id: p.rows[0].id,
          sender: 'player',
          body: playerBody,
          createdAt: p.rows[0].created_at.toISOString(),
          channel,
          speakerId: 'player',
          speakerKind: 'player',
        })
      }
      for (let i = 0; i < beats.length; i++) {
        const beat = beats[i]
        if (!beat) continue
        const beatTs = new Date(baseMs + (i + 1) * 10)
        const r = await db.query<{ id: string; created_at: Date }>(
          `INSERT INTO character_messages(user_id, story, character_id, sender, body, channel, speaker_id, speaker_kind, created_at)
           VALUES($1,$2,$3,'character',$4,$5,$6,$7,$8)
           RETURNING id, created_at`,
          [
            userId,
            storyId,
            characterId,
            beat.body,
            channel,
            beat.speakerId,
            beat.speakerKind,
            beatTs,
          ],
        )
        if (r.rows[0]) {
          inserted.push({
            id: r.rows[0].id,
            sender: 'character',
            body: beat.body,
            createdAt: r.rows[0].created_at.toISOString(),
            channel,
            speakerId: beat.speakerId,
            speakerKind: beat.speakerKind,
          })
        }
      }
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== '42703') throw error
      // Fallback for databases before migration 030.
      const p = await db.query<{ id: string; created_at: Date }>(
        `INSERT INTO character_messages(user_id, story, character_id, sender, body, created_at)
         VALUES($1,$2,$3,'player',$4,$5) RETURNING id, created_at`,
        [userId, storyId, characterId, playerBody, playerTs],
      )
      if (p.rows[0]) {
        inserted.push({
          id: p.rows[0].id,
          sender: 'player',
          body: playerBody,
          createdAt: p.rows[0].created_at.toISOString(),
        })
      }
      for (let i = 0; i < beats.length; i++) {
        const beat = beats[i]
        if (!beat) continue
        const beatTs = new Date(baseMs + (i + 1) * 10)
        const r = await db.query<{ id: string; created_at: Date }>(
          `INSERT INTO character_messages(user_id, story, character_id, sender, body, created_at)
           VALUES($1,$2,$3,'character',$4,$5) RETURNING id, created_at`,
          [userId, storyId, characterId, beat.body, beatTs],
        )
        if (r.rows[0]) {
          inserted.push({
            id: r.rows[0].id,
            sender: 'character',
            body: beat.body,
            createdAt: r.rows[0].created_at.toISOString(),
          })
        }
      }
    }
    return inserted
  })
}

export async function loadWeeklyPromptView(
  pool: Pool | undefined,
  locale: Locale,
  now = new Date(),
): Promise<WeeklyPromptView> {
  const prompt = activeWeeklyPrompt(locale, now)
  if (!pool) return { ...prompt, entries: [] }

  const { rows } = await pool.query<{
    slug: string
    story: unknown
    creator_name: string | null
    plays: number
    hearts: number
  }>(
    `SELECT s.slug, v.story, c.name AS creator_name,
       (SELECT count(*)::int FROM story_plays p WHERE p.slug = s.slug::text) AS plays,
       (SELECT count(*)::int FROM story_hearts h WHERE h.slug = s.slug) AS hearts
     FROM created_stories s
     JOIN created_story_versions v ON v.slug = s.slug AND v.version = s.version
     LEFT JOIN creators c ON c.user_id = s.author_id
     WHERE s.prompt_week = $1
       AND s.version IS NOT NULL
       AND COALESCE((v.story->>'adult')::boolean, false) = false
       AND NOT EXISTS (SELECT 1 FROM story_listings l WHERE l.slug = s.slug AND l.state = 'blocked')
     ORDER BY plays DESC, hearts DESC, s.updated_at DESC
     LIMIT 20`,
    [prompt.week],
  )

  const entries: WeeklyPromptEntry[] = []
  for (const row of rows) {
    const parsed = CreatedStory.safeParse(row.story)
    if (!parsed.success) continue
    const story = parsed.data
    const cover = coverOf(story)
    entries.push({
      slug: row.slug,
      title: story.title,
      tagline: story.tagline,
      backdrop: cover.backdrop,
      portrait: cover.portrait ?? story.cast[0]?.portrait ?? 'avatar.f1-creator',
      creatorName: row.creator_name,
      plays: row.plays,
      hearts: row.hearts,
    })
  }
  return { ...prompt, entries }
}
