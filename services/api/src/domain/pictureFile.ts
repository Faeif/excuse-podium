import { PICTURE_WIDTHS, type PictureKind } from '@ep/contracts'
import sharp from 'sharp'

const MAX_PIXELS = 16_000_000
const QUALITY = 86
const FORMATS = ['png', 'webp', 'jpeg']
/** How the stage shows them: characters stand on the bottom of a square, places fill 3 by 2. */
const SHAPE = {
  character: { ratio: 1, fit: 'contain', position: 'bottom' },
  place: { ratio: 2 / 3, fit: 'cover', position: 'centre' },
} as const

// One picture at a time, because a large one needs a good part of a small server's memory.
sharp.concurrency(1)
sharp.cache(false)
let line: Promise<unknown> = Promise.resolve()

async function draw(bytes: Uint8Array, kind: PictureKind) {
  const input = () => sharp(bytes, { limitInputPixels: MAX_PIXELS, pages: 1 })
  const { format } = await input().metadata()
  if (!FORMATS.includes(format)) throw new Error('not a picture we take')
  const { ratio, fit, position } = SHAPE[kind]
  const files = new Map<number, Uint8Array<ArrayBuffer>>()
  for (const width of PICTURE_WIDTHS[kind]) {
    const height = Math.round(width * ratio)
    // Written anew, which leaves behind where a photo was taken and anything hidden in the file.
    const file = await input()
      .rotate()
      .resize({ width, height, fit, position, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: QUALITY })
      .toBuffer()
    files.set(width, new Uint8Array(file))
  }
  return files
}

/** The picture in every width it is kept in, or nothing when the file is not a picture. */
export function readPicture(bytes: Uint8Array, kind: PictureKind) {
  const drawn = line.then(() => draw(bytes, kind)).catch(() => null)
  line = drawn
  return drawn
}

const CORNER = 24

/** Whether the upper corners are empty, where a character never reaches. */
export async function isCutOut(bytes: Uint8Array): Promise<boolean> {
  const { data, info } = await sharp(bytes, { limitInputPixels: MAX_PIXELS })
    .ensureAlpha()
    .extractChannel('alpha')
    .raw()
    .toBuffer({ resolveWithObject: true })
  const clear = (x: number) => (data[CORNER * info.width + x] ?? 255) < CORNER
  return clear(CORNER) && clear(info.width - CORNER)
}

export const asPng = (bytes: Uint8Array): Promise<Uint8Array> => sharp(bytes).png().toBuffer()

/** The part of a place that a wide clip begins with. */
export const asFirstFrame = (bytes: Uint8Array): Promise<Uint8Array> =>
  sharp(bytes, { limitInputPixels: MAX_PIXELS })
    .resize({ width: 1280, height: 720, fit: 'cover' })
    .jpeg({ quality: 92 })
    .toBuffer()
