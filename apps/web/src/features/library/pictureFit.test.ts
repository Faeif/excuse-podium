import { describe, expect, test } from 'vitest'
import {
  drawnPart,
  FIRST_PLACING,
  flatBackground,
  placeIn,
  sortByPose,
  withoutBackground,
} from './pictureFit.ts'

/** `.` is white, `#` is dark, `~` is in between, a space is see-through. */
function draw(...rows: string[]): ImageData {
  const colours: Record<string, number[]> = {
    '.': [255, 255, 255, 255],
    '#': [20, 20, 20, 255],
    '~': [218, 218, 218, 255],
    ' ': [0, 0, 0, 0],
  }
  const data = new Uint8ClampedArray(
    rows.flatMap((row) => [...row].flatMap((it) => colours[it] ?? [])),
  )
  return { data, width: rows[0]?.length ?? 0, height: rows.length, colorSpace: 'srgb' } as ImageData
}
const alphas = (data: Uint8ClampedArray) => [...data].filter((_, at) => at % 4 === 3)

describe('a picture somebody brings', () => {
  test('loses the flat colour behind it, but not the same colour inside', () => {
    const picture = draw('.....', '.###.', '.#.#.', '.###.', '.....')
    const behind = flatBackground(picture)
    expect(behind).toEqual([255, 255, 255])
    const cleared = alphas(withoutBackground(picture, behind ?? [0, 0, 0]))
    expect(cleared[0]).toBe(0)
    expect(cleared[6]).toBe(255)
    expect(cleared[12]).toBe(255)
  })

  test('keeps a soft edge soft', () => {
    const picture = draw('.....', '.~#~.', '.....')
    const cleared = alphas(withoutBackground(picture, [255, 255, 255]))
    expect(cleared[6]).toBeGreaterThan(0)
    expect(cleared[6]).toBeLessThan(255)
  })

  test('has nothing taken away when it is see-through or busy behind', () => {
    expect(flatBackground(draw('   ', ' # ', '   '))).toBeNull()
    expect(flatBackground(draw('..#', '.#.', '#..'))).toBeNull()
  })

  test('stands on the ground in the middle, as large as the characters of the game', () => {
    const picture = draw('      ', '  ##  ', '  ##  ', '  ##  ', '      ')
    const box = drawnPart(picture)
    expect(box).toEqual({ x: 2, y: 1, width: 2, height: 3 })
    const at = placeIn('character', picture, box, FIRST_PLACING)
    const scale = at.width / picture.width
    expect(at.y + (box.y + box.height) * scale).toBeCloseTo(1024)
    expect(at.x + (box.x + box.width / 2) * scale).toBeCloseTo(512)
    expect(box.height * scale).toBeCloseTo(1024 * 0.9)
  })

  test('covers the whole frame as a place, however far it is dragged', () => {
    const size = { width: 1000, height: 3000 }
    const at = placeIn('place', size, { x: 0, y: 0, ...size }, { scale: 1.2, x: 9, y: -9 })
    expect(at.x).toBe(0)
    expect(at.y + at.height).toBeCloseTo(1024)
    expect(at.width).toBeGreaterThanOrEqual(1536)
  })

  test('finds its expression by the name of its file, or takes a free one', () => {
    const files = ['mint_ANGRY.png', 'IMG_01.png', 'ยิ้ม.png'].map((name) => ({ name }))
    expect(sortByPose(files)).toEqual({
      'shocked-rage': files[0],
      'roast-laugh': files[2],
      neutral: files[1],
    })
    expect(sortByPose([{ name: 'x.png' }], ['neutral'])).toEqual({
      'roast-laugh': { name: 'x.png' },
    })
  })
})
