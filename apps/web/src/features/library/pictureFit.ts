import { CAST_POSES, type CastPose, type PictureKind } from '@ep/contracts'
import poseWords from './poseWords.json' with { type: 'json' }

export interface Size {
  width: number
  height: number
}
export interface Box extends Size {
  x: number
  y: number
}
/** How far the creator moved the picture from where it fits best. `x` and `y` are parts of the frame. */
export interface Placing {
  scale: number
  x: number
  y: number
}

export const FIRST_PLACING: Placing = { scale: 1, x: 0, y: 0 }
export const FRAME: Record<PictureKind, Size> = {
  character: { width: 1024, height: 1024 },
  place: { width: 1536, height: 1024 },
}
/** How much of the frame the game's own characters fill. */
const FILLED = 0.9
const VISIBLE_ALPHA = 24

/** Where the whole picture goes in its frame, so that `box`, the drawn part of it, stands right. */
export function placeIn(kind: PictureKind, size: Size, box: Box, placing: Placing): Box {
  const frame = FRAME[kind]
  const fits =
    kind === 'place'
      ? Math.max(frame.width / size.width, frame.height / size.height)
      : FILLED * Math.min(frame.width / box.width, frame.height / box.height)
  const scale = fits * placing.scale
  const [width, height] = [size.width * scale, size.height * scale]
  const moved = { x: placing.x * frame.width, y: placing.y * frame.height }
  if (kind === 'character') {
    const middle = (box.x + box.width / 2) * scale
    const feet = (box.y + box.height) * scale
    return {
      x: frame.width / 2 - middle + moved.x,
      y: frame.height - feet + moved.y,
      width,
      height,
    }
  }
  // A place has to cover its frame, however far it is dragged.
  const inside = (at: number, room: number) => Math.min(0, Math.max(room, at))
  return {
    x: inside((frame.width - width) / 2 + moved.x, frame.width - width),
    y: inside((frame.height - height) / 2 + moved.y, frame.height - height),
    width,
    height,
  }
}

/** The part of a picture that is not see-through, or all of it. */
export function drawnPart({ data, width, height }: ImageData): Box {
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] as number) < VISIBLE_ALPHA) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = y
    }
  }
  if (right < 0) return { x: 0, y: 0, width, height }
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

type Colour = readonly [red: number, green: number, blue: number]

const colourAt = (data: Uint8ClampedArray, at: number): Colour => [
  data[at * 4] as number,
  data[at * 4 + 1] as number,
  data[at * 4 + 2] as number,
]
const distance = (a: Colour, b: Colour) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** This close to the background is background; up to the second it is a soft edge of the drawing. */
const SAME = 36
const EDGE = 96

/** The one colour behind a drawing, when its corners agree on it. */
export function flatBackground({ data, width, height }: ImageData): Colour | null {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1]
  if (corners.some((at) => (data[at * 4 + 3] as number) < 250)) return null
  const colours = corners.map((at) => colourAt(data, at))
  const first = colours[0] as Colour
  return colours.every((colour) => distance(colour, first) <= SAME) ? first : null
}

/** Clears the background from the edges inwards, so the same colour inside the drawing stays. */
export function withoutBackground(
  image: ImageData,
  behind: Colour,
): Uint8ClampedArray<ArrayBuffer> {
  const { width, height } = image
  const data = new Uint8ClampedArray(image.data)
  const seen = new Uint8Array(width * height)
  const queue: number[] = []
  const visit = (x: number, y: number) => {
    const at = y * width + x
    if (x < 0 || y < 0 || x >= width || y >= height || seen[at]) return
    seen[at] = 1
    const far = distance(colourAt(image.data, at), behind)
    if (far > EDGE) return
    if (far <= SAME) {
      data[at * 4 + 3] = 0
      queue.push(at)
    } else data[at * 4 + 3] = Math.round((255 * (far - SAME)) / (EDGE - SAME))
  }
  for (let x = 0; x < width; x++) {
    visit(x, 0)
    visit(x, height - 1)
  }
  for (let y = 0; y < height; y++) {
    visit(0, y)
    visit(width - 1, y)
  }
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    const [x, y] = [at % width, Math.floor(at / width)]
    visit(x - 1, y)
    visit(x + 1, y)
    visit(x, y - 1)
    visit(x, y + 1)
  }
  return data
}

const isNamed = (file: string, pose: CastPose) =>
  poseWords[pose].some((word) => file.toLowerCase().includes(word))

/** Which expression each file is: by its name if that says so, then whatever is still free. */
export function sortByPose<T extends { name: string }>(
  files: readonly T[],
  taken: readonly CastPose[] = [],
): Partial<Record<CastPose, T>> {
  const sorted: Partial<Record<CastPose, T>> = {}
  const isFree = (pose: CastPose) => !taken.includes(pose) && !sorted[pose]
  const unnamed = files.filter((file) => {
    const pose = CAST_POSES.find((it) => isFree(it) && isNamed(file.name.normalize('NFC'), it))
    if (pose) sorted[pose] = file
    return !pose
  })
  for (const file of unnamed) {
    const pose = CAST_POSES.find(isFree)
    if (pose) sorted[pose] = file
  }
  return sorted
}
