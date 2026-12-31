import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

interface AudioEntry {
  kind: 'bgm' | 'sfx' | 'sting'
  durationMs?: number
}

interface CatalogItemOut {
  id: string
  bucket: string
  style: string
  mood: string
  timeOfDay: string
  labelEn: string
  labelTh: string
  pairedBgmId?: string
  poses?: Record<string, string>
  durationMs?: number
  tags: string[]
}

const ROOT = resolve(import.meta.dirname, '../packages/assets')
const manifest = JSON.parse(readFileSync(resolve(ROOT, 'manifest.json'), 'utf8')) as Record<
  string,
  unknown
>
const audioManifest = JSON.parse(
  readFileSync(resolve(ROOT, 'audio-manifest.json'), 'utf8'),
) as Record<string, AudioEntry>
const enLib = JSON.parse(
  readFileSync(resolve(ROOT, '../i18n/messages/en/library.json'), 'utf8'),
) as Record<string, Record<string, string>>
const thLib = JSON.parse(
  readFileSync(resolve(ROOT, '../i18n/messages/th/library.json'), 'utf8'),
) as Record<string, Record<string, string>>

const INTERNAL_PREFIXES = new Set(['coin', 'vip', 'sticker'])

function titleFromSlug(slug: string): string {
  return slug
    .replace(/^(backdrop|cast|character|avatar|prop|poster)\./, '')
    .replace(
      /\.(neutral|blink|angry|blush|smirk|teasing|serious|speaking|roast-laugh|shocked-rage|facepalm-done)$/,
      '',
    )
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c: string) => c.toUpperCase())
    .trim()
}

function classifyStyle(id: string): string {
  const s = id.toLowerCase()
  if (
    s.includes('astra') ||
    s.includes('saga-06') ||
    s.includes('saga-09') ||
    s.includes('throne') ||
    s.includes('palace')
  )
    return 'manhwa'
  if (
    s.includes('saga-04') ||
    s.includes('vampire') ||
    s.includes('masquerade') ||
    s.includes('haunted') ||
    s.includes('ghost') ||
    s.includes('cemetery') ||
    s.includes('dungeon')
  )
    return 'dark-gothic'
  if (
    s.includes('saga-02') ||
    s.includes('saga-05') ||
    s.includes('wedding') ||
    s.includes('penthouse') ||
    s.includes('ballroom') ||
    s.includes('hotel')
  )
    return 'romance'
  if (
    s.includes('saga-03') ||
    s.includes('saga-07') ||
    s.includes('campus') ||
    s.includes('classroom') ||
    s.includes('dorm') ||
    s.includes('cafe') ||
    s.includes('library') ||
    s.includes('izakaya')
  )
    return 'campus'
  if (
    s.includes('saga-08') ||
    s.includes('cyber') ||
    s.includes('neon') ||
    s.includes('bangkok') ||
    s.includes('lab') ||
    s.includes('spaceship')
  )
    return 'cyber'
  if (
    s.includes('office') ||
    s.includes('court') ||
    s.includes('airport') ||
    s.includes('hospital') ||
    s.includes('bank') ||
    s.includes('store')
  )
    return 'modern-real'
  return 'comedy'
}

function classifyMood(id: string): string {
  const s = id.toLowerCase()
  if (
    s.includes('ghost') ||
    s.includes('haunted') ||
    s.includes('abandoned') ||
    s.includes('hospital') ||
    s.includes('3am') ||
    s.includes('dungeon')
  )
    return 'spooky'
  if (
    s.includes('romance') ||
    s.includes('cafe') ||
    s.includes('rain') ||
    s.includes('sunset') ||
    s.includes('wedding') ||
    s.includes('sakura') ||
    s.includes('izakaya') ||
    s.includes('blush')
  )
    return 'romantic'
  if (
    s.includes('arena') ||
    s.includes('duel') ||
    s.includes('clash') ||
    s.includes('eclipse') ||
    s.includes('throne') ||
    s.includes('colosseum')
  )
    return 'epic'
  if (
    s.includes('court') ||
    s.includes('interrogation') ||
    s.includes('office') ||
    s.includes('rift') ||
    s.includes('ambush') ||
    s.includes('dark')
  )
    return 'tense'
  if (
    s.includes('mookata') ||
    s.includes('dorm') ||
    s.includes('classroom') ||
    s.includes('fair') ||
    s.includes('roast')
  )
    return 'funny'
  return 'warm'
}

function classifyTime(id: string): string {
  const s = id.toLowerCase()
  if (s.includes('rain') || s.includes('storm') || s.includes('bus-stop')) return 'rain'
  if (
    s.includes('night') ||
    s.includes('midnight') ||
    s.includes('2am') ||
    s.includes('3am') ||
    s.includes('moon') ||
    s.includes('neon') ||
    s.includes('masquerade') ||
    s.includes('eclipse')
  )
    return 'night'
  if (s.includes('sunset') || s.includes('dusk') || s.includes('rooftop') || s.includes('twilight'))
    return 'sunset'
  return 'day'
}

function defaultBgmFor(style: string, mood: string): string {
  if (style === 'manhwa' && mood === 'epic') return 'audio.bgm.saga-duel'
  if (style === 'manhwa') return 'audio.bgm.saga-academy'
  if (style === 'dark-gothic' || mood === 'spooky') return 'audio.bgm.saga-gothic-waltz'
  if (style === 'cyber') return 'audio.bgm.saga-cyber-synth'
  if (mood === 'romantic') return 'audio.bgm.saga-romance'
  if (style === 'campus') return 'audio.bgm.saga-cozy-cafe'
  if (mood === 'tense') return 'audio.bgm.saga-tension'
  return 'audio.bgm.lobby'
}

function labelFor(id: string): { en: string; th: string } {
  const [kind = '', ...rest] = id.replace(/\.neutral$/, '').split('.')
  let en = ''
  let th = ''
  if (kind === 'prop') {
    const key = rest.join('-')
    en = enLib.prop?.[key] ?? ''
    th = thLib.prop?.[key] ?? ''
  } else if (kind === 'backdrop') {
    const key = rest.join('-')
    en = enLib.backdrop?.[key] ?? ''
    th = thLib.backdrop?.[key] ?? ''
  } else {
    const key = [kind, ...rest].join('-')
    en = enLib.character?.[key] ?? ''
    th = thLib.character?.[key] ?? ''
  }
  const fallback = titleFromSlug(id)
  return { en: en || fallback, th: th || en || fallback }
}

const items: CatalogItemOut[] = []

const castGroups = new Map<string, { neutralId: string | null; poses: Record<string, string> }>()
for (const id of Object.keys(manifest)) {
  const prefix = id.split('.')[0] ?? ''
  if (INTERNAL_PREFIXES.has(prefix)) continue

  if (prefix === 'cast') {
    const parts = id.split('.')
    const pose = parts[parts.length - 1] ?? 'neutral'
    const baseKey = parts.slice(0, -1).join('.')
    const entry = castGroups.get(baseKey) ?? { neutralId: null, poses: {} }
    entry.poses[pose] = id
    if (pose === 'neutral') entry.neutralId = id
    castGroups.set(baseKey, entry)
    continue
  }

  const bucket =
    prefix === 'backdrop'
      ? id.includes('-cg-')
        ? 'situation_cg'
        : 'backdrop'
      : prefix === 'prop'
        ? 'prop'
        : prefix === 'poster'
          ? 'cover'
          : 'character'

  const style = classifyStyle(id)
  const mood = classifyMood(id)
  const timeOfDay = classifyTime(id)
  const labels = labelFor(id)
  items.push({
    id,
    bucket,
    style,
    mood,
    timeOfDay,
    labelEn: labels.en,
    labelTh: labels.th,
    ...(bucket === 'backdrop' ? { pairedBgmId: defaultBgmFor(style, mood) } : {}),
    tags: [
      ...new Set([
        bucket,
        style,
        mood,
        timeOfDay,
        ...id.split(/[.-]/).filter((x: string) => x.length > 2 && x !== prefix),
      ]),
    ].slice(0, 8),
  })
}

for (const [baseKey, group] of castGroups.entries()) {
  const primaryId = group.neutralId ?? Object.values(group.poses)[0]
  if (!primaryId) continue
  const style = classifyStyle(primaryId)
  const mood = classifyMood(primaryId)
  const labels = labelFor(primaryId)
  items.push({
    id: primaryId,
    bucket: 'character',
    style,
    mood,
    timeOfDay: 'day',
    labelEn: labels.en,
    labelTh: labels.th,
    poses: group.poses,
    tags: [
      ...new Set([
        'character',
        style,
        mood,
        ...baseKey.split(/[.-]/).filter((x: string) => x.length > 2 && x !== 'cast'),
      ]),
    ].slice(0, 8),
  })
}

for (const [id, info] of Object.entries(audioManifest)) {
  const style = classifyStyle(id)
  const mood = classifyMood(id)
  items.push({
    id,
    bucket: info.kind === 'bgm' ? 'bgm' : 'sfx',
    style,
    mood,
    timeOfDay: id.includes('midnight') || id.includes('night') ? 'night' : 'day',
    labelEn: titleFromSlug(id.replace(/^audio\.(bgm|sting)\./, '')),
    labelTh: titleFromSlug(id.replace(/^audio\.(bgm|sting)\./, '')),
    ...(typeof info.durationMs === 'number' ? { durationMs: info.durationMs } : {}),
    tags: [info.kind, style, mood, ...id.split(/[.-]/).slice(2)],
  })
}

const STAGE_3D: ReadonlyArray<readonly [string, string, string, string, string]> = [
  ['courtroom', '3D Courtroom', 'ห้องพิจารณาคดี 3D', 'modern-real', 'tense'],
  ['interrogation', '3D Interrogation Room', 'ห้องสอบสวน 3D', 'modern-real', 'tense'],
  ['classroom', '3D Classroom', 'ห้องเรียน 3D', 'campus', 'funny'],
  ['rooftop', '3D Sunset Rooftop', 'ดาดฟ้ายามเย็น 3D', 'campus', 'romantic'],
  ['dungeon', '3D Crystal Dungeon', 'ดันเจี้ยนคริสตัล 3D', 'dark-gothic', 'epic'],
  ['cyber-alley', '3D Cyber Alley', 'ตรอกไซเบอร์ 3D', 'cyber', 'tense'],
  ['spaceship', '3D Spaceship Bridge', 'สะพานเดินเรืออวกาศ 3D', 'cyber', 'epic'],
  ['cafe', '3D Cozy Cafe', 'คาเฟ่อบอุ่น 3D', 'campus', 'warm'],
  ['stage-arena', '3D Showdown Arena', 'เวทีประลอง 3D', 'manhwa', 'epic'],
  ['void-grid', '3D Neon Grid', 'มิติตารางนีออน 3D', 'cyber', 'tense'],
  ['backyard-fence', '3D Backyard Fence', 'รั้วหลังบ้าน 3D', 'comedy', 'funny'],
  ['voxel-meadow', '3D Voxel Meadow', 'ทุ่งหญ้าว็อกเซล 3D', 'comedy', 'warm'],
  ['bank-vault', '3D Bank Vault', 'ห้องนิรภัยธนาคาร 3D', 'modern-real', 'tense'],
  ['toon-porch', '3D Toon Porch', 'ระเบียงบ้านการ์ตูน 3D', 'comedy', 'funny'],
  ['donut-street', '3D Donut Street', 'ถนนโดนัท 3D', 'comedy', 'funny'],
]
for (const [preset, labelEn, labelTh, style, mood] of STAGE_3D) {
  items.push({
    id: `stage3d.${preset}`,
    bucket: 'stage_3d',
    style,
    mood,
    timeOfDay: 'day',
    labelEn,
    labelTh,
    pairedBgmId: defaultBgmFor(style, mood),
    tags: ['3d', 'stage_3d', preset, style, mood],
  })
}

const out = {
  version: 1,
  generatedCount: items.length,
  buckets: Object.fromEntries(
    ['character', 'backdrop', 'situation_cg', 'prop', 'cover', 'bgm', 'sfx', 'stage_3d'].map(
      (b) => [b, items.filter((i) => i.bucket === b).length],
    ),
  ),
  items,
}

writeFileSync(resolve(ROOT, 'catalog-meta.json'), `${JSON.stringify(out, null, 2)}\n`)
console.log(
  'Generated packages/assets/catalog-meta.json:',
  out.buckets,
  'total=',
  out.generatedCount,
)
