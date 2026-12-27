import { loadStoryVoices } from '@ep/scenarios'
import { describe, expect, test } from 'vitest'
import { directWords, speakerFor, throughOf } from './voiceDirection.ts'

const voices = loadStoryVoices()
const words = (say: string, more = {}, options = {}) =>
  directWords({ who: 'mae', say, ...more }, voices, options)?.text

describe('how a line is said', () => {
  test('what is done sounds like it, and is never read out', () => {
    expect(words('(กระซิบ) มานี่หน่อย')).toBe('[whispering] มานี่หน่อย')
    expect(words('(ดันแว่น) มานี่หน่อย')).toBe('มานี่หน่อย')
    expect(words('*sighs* Fine. (nobody moves) Go.')).toBe('[sighs] Fine. Go.')
    expect(words('Fine. (silence) Go.')).toBe('Fine. [pause] Go.')
  })

  test('somebody starts the way they are, until the line says they change', () => {
    const excited = { manner: 'excited' }
    expect(words('ปัง... (เสียงเบาลง) ไม่ปัง', {}, excited)).toBe('[excited] ปัง... [softly] ไม่ปัง')
    expect(words('(กระซิบ) มานี่', {}, excited)).toBe('[whispering] มานี่')
  })

  test('the storyteller reads a line that is all scenery', () => {
    expect(words('*ฝนตกหนักนอกร้าน*', { who: undefined })).toBe('ฝนตกหนักนอกร้าน')
    expect(words('*ฝนตกหนักนอกร้าน*')).toBeUndefined()
  })

  test('narration after the last word stays silent', () => {
    expect(words('มันได้ผล (แล้วทั้งห้องก็หัวเราะลั่นจนโต๊ะสั่นไปหมด)')).toBe('มันได้ผล')
    expect(words('ได้ผล (หาว)')).toBe('ได้ผล [yawns]')
  })

  test('a line with nothing to say is not spoken', () => {
    expect(words('(เก็บปากกาใส่กระเป๋า)')).toBeUndefined()
    expect(words('...')).toBeUndefined()
  })

  test('what the creator chose goes before everything else', () => {
    const stage = { voice: { tone: 'sarcastic', sound: 'sigh' } }
    expect(words('(ตะโกน) เก่งมาก', { stage, pose: 'roast-laugh' })).toBe(
      '[sighs] [sarcastic] เก่งมาก',
    )
  })

  test('a face changes how it sounds, but not twice in a row the same way', () => {
    const says = Array.from({ length: 40 }, (_, i) => `line number ${i}`)
    let lastTag: string | undefined
    const tags = says.map((say) => {
      const told = directWords({ who: 'mae', say, pose: 'roast-laugh' }, voices, { lastTag })
      const isRepeat = told?.tag !== undefined && told.tag === lastTag
      lastTag = told?.tag
      return { tag: told?.tag, isRepeat }
    })
    expect(tags.some(({ isRepeat }) => isRepeat)).toBe(false)
    expect(new Set(tags.map(({ tag }) => tag)).size).toBeGreaterThan(3)
  })

  test('no direction can be smuggled in with the words', () => {
    expect(words('hello [shouting] there')).toBe('hello there')
  })
})

describe('whose voice', () => {
  const own = `voice.${'a'.repeat(32)}`
  const id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  const [first = '', second = ''] = Object.keys(voices.portraits)

  test('a chosen character lends theirs, whatever the picture', () => {
    expect(speakerFor({ portrait: first, voice: second }, voices)?.voice).toBe(
      voices.portraits[second]?.voice,
    )
    expect(speakerFor({ portrait: first }, voices)?.voice).toBe(voices.portraits[first]?.voice)
  })

  test('a cloned voice only speaks while its owner has it', () => {
    expect(speakerFor({ portrait: first, voice: own }, voices, [id])?.voice).toBe(id)
    expect(speakerFor({ portrait: first, voice: own }, voices, [])?.voice).toBe(
      voices.portraits[first]?.voice,
    )
  })

  test('switches non-English portraits to native English voice in en locale and preserves explicit catalog speakers', () => {
    const seaPortrait = 'cast.classroom-r301.gossip-queen.neutral'
    expect(speakerFor({ portrait: seaPortrait }, voices, [], 'th')).toMatchObject({
      voice: 'Reyna',
      speed: 1.08,
    })
    expect(speakerFor({ portrait: seaPortrait }, voices, [], 'en')).toMatchObject({
      voice: 'Kayla',
      speed: 1.08,
    })
    // Explicit catalog speaker stays consistent in both locales
    expect(speakerFor({ portrait: first, voice: 'speaker.haruto' }, voices, [], 'th')).toEqual({
      voice: 'Haruto',
    })
    expect(speakerFor({ portrait: first, voice: 'speaker.haruto' }, voices, [], 'en')).toEqual({
      voice: 'Haruto',
    })
    // Excluded/unknown speaker falls back cleanly to portrait voice
    expect(speakerFor({ portrait: first, voice: 'speaker.rohan' }, voices, [], 'en')?.voice).toBe(
      voices.portraits[first]?.enVoice ?? voices.portraits[first]?.voice,
    )
  })
})

test('words are not found inside other words', () => {
  expect(words('(sober now) Hello.')).toBe('Hello.')
  expect(words('(หาว่าโกหก) ใช่ไหม')).toBe('ใช่ไหม')
  expect(words('(หาวหวอด) ใช่ไหม')).toBe('[yawns] ใช่ไหม')
})

test('a line over the radio sounds like one', () => {
  expect(throughOf('(อินเอียร์) โม่ เปิดเพลง', voices)).toBe('radio')
  expect(throughOf('(looks at the phone) Oh no.', voices)).toBeUndefined()
})
