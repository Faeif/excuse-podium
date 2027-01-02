import catalogMetaJson from '../../../../packages/assets/catalog-meta.json' with { type: 'json' }

export type CatalogAssetBucket =
  'character' | 'backdrop' | 'situation_cg' | 'prop' | 'cover' | 'bgm' | 'sfx' | 'stage_3d'

export type StoryEra = 'modern' | 'fantasy' | 'scifi' | 'historical'

export interface CatalogAssetMeta {
  id: string
  bucket: CatalogAssetBucket
  style: string
  mood: string
  timeOfDay: string
  labelEn: string
  labelTh: string
  pairedBgmId?: string
  durationMs?: number
  poses?: Record<string, string>
  tags: string[]
}

export const assetCatalog: readonly CatalogAssetMeta[] = (
  catalogMetaJson as { items: CatalogAssetMeta[] }
).items

const THAI_TO_EN_KEYWORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/หมูกระทะ|ปิ้งย่าง|เบคอน|เตา/i, 'mookata rooftop bbq restaurant'],
  [/ดาดฟ้า|ระเบียงตึก|ตึกสูง|คอนโด/i, 'rooftop condo skyline night'],
  [/ห้องแล็บ|แล็บ|ห้องทดลอง|วิจัย|วิศวะ|เซิร์ฟเวอร์/i, 'lab classroom office cctv tech'],
  [/มหาวิทยาลัย|โรงเรียน|ห้องเรียน|หอพัก|แคมปัส/i, 'classroom campus dorm library canteen'],
  [/คาเฟ่|กาแฟ|ร้านกาแฟ|ร้านน้ำชา|ชา|บาริสต้า/i, 'cafe coffee tea shop'],
  [/โรงแรม|ล็อบบี้|ห้องพัก|ลิฟต์/i, 'hotel lobby elevator condo'],
  [/ออฟฟิศ|บริษัท|ห้องประชุม|สตูดิโอ|ทำงาน/i, 'office meeting ceo studio'],
  [/โรงพยาบาล|วอร์ด|หมอ|คนไข้/i, 'hospital clinic ward'],
  [/ไซเบอร์|แฮก|หุ่นยนต์|นีออน|อวกาศ|เมืองอนาคต/i, 'cyber neon alley sci-fi'],
  [
    /หอนาฬิกา|ปราสาท|วัง|จักรวรรดิ|ดยุค|เจ้าหญิง|แม่ทัพ|เวทมนตร์|อัศวิน|แฟนตาซี/i,
    'astra palace hall dungeon fantasy castle',
  ],
  [/อยุธยา|โบราณ|ย้อนยุค|เรือนไทย|วัด/i, 'ayutthaya temple palace'],
  [/ชายหาด|ทะเล|เกาะ/i, 'beach sunset'],
  [/สถานีรถไฟ|รถไฟ|สนามบิน|เครื่องบิน/i, 'train station airport gate'],
  [/ศาล|ห้องพิจารณา|ตำรวจ|สอบสวน/i, 'courtroom interrogation cctv'],
  [/ร้านสะดวกซื้อ|เซเว่น|ตลาด|ซอย/i, 'convenience store street market alley'],
  [/คอนเสิร์ต|เวที|ไอดอล|หลังเวที/i, 'concert stage backstage'],
  [/โรงหนัง|บอร์ดเกม|คาราโอเกะ/i, 'cinema board-game karaoke'],
  [/งานแต่ง|งานเลี้ยง|ปาร์ตี้/i, 'wedding banquet hotel lobby'],
  [/ป่า|ภูเขา|หิมะ|แคมป์/i, 'forest mountain campsite'],
  [/มือถือ|แชต|โทรศัพท์/i, 'phone smartphone'],
  [/แฟ้ม|เอกสาร|หลักฐาน|สมุด/i, 'blueprint notebook folder file'],
  [/กุญแจ|คีย์การ์ด|รหัส/i, 'keycard keypad key'],
]

export function expandSemanticTokens(query: string): string[] {
  const base = query.trim().toLowerCase()
  if (!base) return []
  const extras: string[] = []
  for (const [re, en] of THAI_TO_EN_KEYWORDS) {
    if (re.test(base)) extras.push(en)
  }
  const combined = `${base} ${extras.join(' ')}`
  const rawTokens = combined
    .split(/[\s,.;:/!?()[\]{}"'|\-_]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
  return [...new Set(rawTokens)]
}

export function inferStoryEra(text: string, genre = ''): StoryEra {
  const hay = `${genre} ${text}`.toLowerCase()
  if (/ไซเบอร์|cyber|sci-?fi|หุ่นยนต์|แฮกเกอร์|อวกาศ|neon|futuristic|หอนาฬิกาเวท/i.test(hay)) {
    return /เวทมนตร์|ปราสาท|ดยุค|เจ้าหญิง|อัศวิน/i.test(hay) ? 'fantasy' : 'scifi'
  }
  if (/อยุธยา|ย้อนยุค|โบราณ|historical|ราชวงศ์/i.test(hay)) return 'historical'
  if (
    /fantasy|isekai|แฟนตาซี|นางร้าย|จักรวรรดิ|ดยุค|เจ้าหญิง|องค์ชาย|จอมเวท|เวทมนตร์|อัศวิน|มังกร|ปราสาท|ดันเจี้ยน/i.test(
      hay,
    )
  ) {
    return 'fantasy'
  }
  return 'modern'
}

export function isFantasyAssetId(id: string): boolean {
  return /(?:^|\.)(?:astra|fantasy-throne|ayutthaya|dungeon|dragon|magic|castle|knight|witch)/i.test(
    id,
  )
}

export function searchAssetCatalog(opts: {
  bucket?: CatalogAssetBucket | undefined
  style?: string | undefined
  mood?: string | undefined
  timeOfDay?: string | undefined
  query?: string | undefined
  limit?: number | undefined
}): readonly CatalogAssetMeta[] {
  const q = opts.query?.trim().toLowerCase() ?? ''
  const tokens = q ? expandSemanticTokens(q) : []
  const limit = Math.max(1, Math.min(opts.limit ?? 30, 150))

  const candidates = assetCatalog.filter((item) => {
    if (opts.bucket && item.bucket !== opts.bucket) return false
    if (opts.style && opts.style !== 'all' && item.style !== opts.style) return false
    if (opts.mood && opts.mood !== 'all' && item.mood !== opts.mood) return false
    if (opts.timeOfDay && opts.timeOfDay !== 'all' && item.timeOfDay !== opts.timeOfDay) {
      return false
    }
    return true
  })

  if (!q) return candidates.slice(0, limit)

  const scored: Array<{ item: CatalogAssetMeta; score: number }> = []
  for (const item of candidates) {
    const hay = `${item.id} ${item.labelEn} ${item.labelTh} ${item.tags.join(' ')}`.toLowerCase()
    let score = 0
    if (hay.includes(q)) score += 10
    for (const tok of tokens) {
      if (item.id.toLowerCase().includes(tok)) score += 4
      else if (item.tags.some((t) => t.toLowerCase() === tok)) score += 3
      else if (hay.includes(tok)) score += 2
    }
    if (score > 0) scored.push({ item, score })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((s) => s.item)
}

/** Era-locked semantic backdrop selector: modern stories can NEVER receive fantasy `astra-*` palaces. */
export function pickSemanticBackdrop(opts: {
  hint: string
  promptText: string
  genre: string
  era: StoryEra
  style?: string | undefined
  usedIds?: ReadonlySet<string> | undefined
  fallbackIndex: number
}): CatalogAssetMeta {
  const allowFantasy = opts.era === 'fantasy' || opts.era === 'historical'
  const filterEra = (items: readonly CatalogAssetMeta[]) =>
    allowFantasy ? items : items.filter((it) => !isFantasyAssetId(it.id))

  const preferUnused = (items: readonly CatalogAssetMeta[]) => {
    if (!opts.usedIds || opts.usedIds.size === 0) return items
    const fresh = items.filter((it) => !opts.usedIds?.has(it.id))
    return fresh.length > 0 ? fresh : items
  }

  // 1) Direct semantic query on node hint
  const direct = preferUnused(
    filterEra(searchAssetCatalog({ bucket: 'backdrop', query: opts.hint, limit: 12 })),
  )
  if (direct[0]) return direct[0]

  // 2) Semantic query on full prompt + genre
  const byPrompt = preferUnused(
    filterEra(
      searchAssetCatalog({
        bucket: 'backdrop',
        query: `${opts.promptText.slice(0, 180)} ${opts.genre}`,
        limit: 16,
      }),
    ),
  )
  if (byPrompt[0]) return byPrompt[0]

  // 3) Era-safe curated fallback pool (skipping abandoned-funfair unless horror/carnival)
  const eraPool = filterEra(assetCatalog.filter((it) => it.bucket === 'backdrop')).filter((it) => {
    if (opts.genre.includes('horror') || /สวนสนุก|ผี|ร้าง/i.test(opts.promptText)) return true
    return !it.id.includes('abandoned-')
  })
  const styleFiltered =
    opts.style && opts.style !== 'all' ? eraPool.filter((it) => it.style === opts.style) : []
  const pool = preferUnused(styleFiltered.length > 0 ? styleFiltered : eraPool)
  const chosen = pool[opts.fallbackIndex % Math.max(1, pool.length)]
  return (
    chosen ??
    assetCatalog.find(
      (it) => it.id === (allowFantasy ? 'backdrop.astra-grand-hall' : 'backdrop.hotel-lobby'),
    ) ??
    assetCatalog[0] ?? {
      id: 'backdrop.hotel-lobby',
      bucket: 'backdrop',
      style: 'modern-real',
      mood: 'warm',
      timeOfDay: 'day',
      labelEn: 'Hotel Lobby',
      labelTh: 'ล็อบบี้โรงแรม',
      tags: ['hotel', 'lobby'],
    }
  )
}

/** Era-locked semantic portrait selector: modern stories never default to fantasy sword knights. */
export function pickSemanticPortrait(opts: {
  era: StoryEra
  style?: string | undefined
  gender: 'female' | 'male' | 'neutral'
  idx: number
  usedIds?: ReadonlySet<string> | undefined
}): string {
  const allowFantasy = opts.era === 'fantasy' || opts.era === 'historical'
  const allChars = assetCatalog.filter((it) => it.bucket === 'character')
  const eraChars = allowFantasy ? allChars : allChars.filter((it) => !isFantasyAssetId(it.id))
  const styleChars =
    opts.style && opts.style !== 'all' ? eraChars.filter((it) => it.style === opts.style) : []
  const basePool = styleChars.length >= 2 ? styleChars : eraChars.length > 0 ? eraChars : allChars
  const femaleRe =
    /selena|aria|mirei|linh|sari|luna|evelyn|hana|mei|yuna|rin|elena|nina|iris|chloe|girl|woman|hr-head|female|sister|mom|aunt|teacher|nurse|idol|barista/i
  const maleRe =
    /caspian|kael|ren|dante|lucas|leo|jin|sora|kai|noah|ethan|alex|viktor|marcus|boy|man|dad|uncle|boss|vip-client|senior-hype|manager|detective|guard|prosecutor/i
  const genderPool =
    opts.gender === 'female'
      ? basePool.filter((x) => femaleRe.test(x.id) || femaleRe.test(x.labelEn))
      : opts.gender === 'male'
        ? basePool.filter((x) => maleRe.test(x.id) || maleRe.test(x.labelEn))
        : []
  const candidates = genderPool.length > 0 ? genderPool : basePool
  const fresh = opts.usedIds ? candidates.filter((c) => !opts.usedIds?.has(c.id)) : candidates
  const pool = fresh.length > 0 ? fresh : candidates
  return (
    pool[opts.idx % Math.max(1, pool.length)]?.id ??
    (allowFantasy
      ? opts.gender === 'male'
        ? 'cast.astra.caspian.neutral'
        : 'cast.astra.selena.neutral'
      : opts.gender === 'male'
        ? 'cast.office-meeting.vip-client.neutral'
        : 'cast.office-meeting.hr-head.neutral')
  )
}

/** Picks a real prop.* item (never a backdrop!) for mystery clues & interactive hotspots. */
export function pickSemanticProp(hint: string, fallbackIdx = 0): string {
  const hits = searchAssetCatalog({ bucket: 'prop', query: hint, limit: 8 })
  if (hits[0]) return hits[0].id
  const defaults = ['prop.blueprint', 'prop.keycard', 'prop.alarm-clock', 'prop.binoculars']
  const fallback = defaults[fallbackIdx % defaults.length]
  if (fallback && assetCatalog.some((a) => a.id === fallback)) return fallback
  return assetCatalog.find((a) => a.bucket === 'prop')?.id ?? 'prop.blueprint'
}
