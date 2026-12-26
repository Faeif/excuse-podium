import { type AssetId, assetUrl, hasAsset } from '@ep/assets'
import { color, font } from '@ep/tokens'
import { wordsOf } from './Script.tsx'

const WIDTH = 1080
const HEIGHT = 1920
const EDGE = 72
const INSIDE = 44
const LINE_HEIGHT = 1.34
const MAX_LINES = 7

export interface SharedLine {
  title: string
  backdrop: string
  /** What the player said right before, if they did. */
  you?: string | undefined
  say: string
  name?: string | undefined
  /** The picture of whoever says it, with the face they made. */
  portrait?: string | undefined
}

const plain = (text: string) => text.replaceAll('*', '').replace(/\([^)]*\)\s*/g, '')

/** Breaks between words, which Thai does not separate with spaces. */
export function wrapWords(text: string, fits: (line: string) => boolean, max = MAX_LINES) {
  const lines: string[] = []
  for (const word of wordsOf(text)) {
    const line = (lines.at(-1) ?? '') + word
    if (lines.length > 0 && fits(line)) lines[lines.length - 1] = line
    else lines.push(word.trimStart())
  }
  if (lines.length <= max) return lines
  return [...lines.slice(0, max - 1), `${lines[max - 1]?.trimEnd()}…`]
}

const pictureOf = (id: string | undefined, width: number) =>
  id && hasAsset(id)
    ? new Promise<HTMLImageElement | null>((resolve) => {
        const image = new Image()
        image.onload = () => resolve(image)
        // The words are what gets shared; a picture that is gone must not keep them back.
        image.onerror = () => resolve(null)
        image.src = assetUrl(id as AssetId, width)
      })
    : null

function cover(pen: CanvasRenderingContext2D, image: HTMLImageElement) {
  const scale = Math.max(WIDTH / image.naturalWidth, HEIGHT / image.naturalHeight)
  const [width, height] = [image.naturalWidth * scale, image.naturalHeight * scale]
  pen.drawImage(image, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height)
}

interface Bubble {
  text: string
  name: string
  size: number
  isYou: boolean
}

/** Draws upwards from `bottom` and says where the next one may end. */
function bubble(
  pen: CanvasRenderingContext2D,
  bottom: number,
  { text, name, size, isYou }: Bubble,
) {
  const width = WIDTH - EDGE * 2 - (isYou ? 120 : 0)
  pen.font = `700 ${size}px ${font.display}`
  const lines = wrapWords(text, (line) => pen.measureText(line).width <= width - INSIDE * 2)
  const height = lines.length * size * LINE_HEIGHT + INSIDE * 2
  const x = isYou ? WIDTH - EDGE - width : EDGE
  const y = bottom - height
  pen.fillStyle = isYou ? color.logic : color.cream
  pen.strokeStyle = color.ink
  pen.lineWidth = 10
  pen.beginPath()
  pen.roundRect(x, y, width, height, 48)
  pen.fill()
  pen.stroke()
  pen.fillStyle = isYou ? color.paper : color.ink
  pen.textBaseline = 'middle'
  lines.forEach((line, index) => {
    pen.fillText(line, x + INSIDE, y + INSIDE + (index + 0.5) * size * LINE_HEIGHT)
  })
  pen.font = `700 36px ${font.display}`
  const tag = pen.measureText(name).width + 48
  const tagX = isYou ? x + width - tag - 28 : x + 28
  pen.fillStyle = color.marquee
  pen.beginPath()
  pen.roundRect(tagX, y - 36, tag, 64, 32)
  pen.fill()
  pen.stroke()
  pen.fillStyle = color.ink
  pen.fillText(name, tagX + 24, y - 3)
  return y - 72
}

/** A picture the shape of a phone, with the scene and what was said in it. */
export async function drawShareCard(
  { title, backdrop, you, say, name, portrait }: SharedLine,
  words: { you: string; invite: string },
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('no canvas')
  const [place, person] = await Promise.all([
    pictureOf(backdrop, 1440),
    pictureOf(portrait, 1024),
    document.fonts.load(`700 40px ${font.display}`, `${title}${say}`),
  ])
  pen.fillStyle = color.ink
  pen.fillRect(0, 0, WIDTH, HEIGHT)
  if (place) cover(pen, place)
  if (person) {
    const height = 1180
    const width = (person.naturalWidth / person.naturalHeight) * height
    pen.drawImage(person, (WIDTH - width) / 2, 330, width, height)
  }
  const shade = pen.createLinearGradient(0, 0, 0, HEIGHT)
  shade.addColorStop(0, color.ink)
  shade.addColorStop(0.2, 'transparent')
  shade.addColorStop(0.5, 'transparent')
  shade.addColorStop(0.95, color.ink)
  pen.fillStyle = shade
  pen.fillRect(0, 0, WIDTH, HEIGHT)

  pen.textBaseline = 'middle'
  pen.fillStyle = color.marquee
  pen.font = `900 60px ${font.display}`
  wrapWords(title, (line) => pen.measureText(line).width <= WIDTH - EDGE * 2, 2).forEach(
    (line, index) => {
      pen.fillText(line, EDGE, 130 + index * 78)
    },
  )
  pen.fillStyle = color.cream
  pen.font = `700 38px ${font.display}`
  pen.fillText(`${words.invite} · ${window.location.host}`, EDGE, HEIGHT - 80, WIDTH - EDGE * 2)

  const above = bubble(pen, HEIGHT - 160, {
    text: plain(say),
    name: name ?? words.you,
    size: 56,
    isYou: false,
  })
  if (you) bubble(pen, above, { text: plain(you), name: words.you, size: 46, isYou: true })
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('no picture'))),
      'image/jpeg',
      0.9,
    )
  })
}

/** What to show of a story from one of its lines: who says it, and what the player said before. */
export function sharedLine(
  lines: readonly {
    isYou: boolean
    name: string | undefined
    say: string
    backdrop: string
    portrait: string | undefined
  }[],
  index: number,
  title: string,
): SharedLine | null {
  const line = lines[index]
  if (!line) return null
  const before = lines[index - 1]
  const { say, name, backdrop, portrait } = line
  return { title, say, name, backdrop, portrait, you: before?.isYou ? before.say : undefined }
}
