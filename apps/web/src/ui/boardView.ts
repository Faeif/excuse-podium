/** What of a board is on screen: where its corner is, and how large it is drawn. */
export interface BoardView {
  x: number
  y: number
  scale: number
}
export interface Size {
  width: number
  height: number
}
export interface Box extends Size {
  x: number
  y: number
}

export const SMALLEST = 0.15
export const LARGEST = 2.5
const MARGIN = 24

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Zooms so that whatever is under the pointer stays under it. */
export function zoomAt(view: BoardView, by: number, at: { x: number; y: number }): BoardView {
  const scale = clamp(view.scale * by, SMALLEST, LARGEST)
  const grown = scale / view.scale
  return { scale, x: at.x - (at.x - view.x) * grown, y: at.y - (at.y - view.y) * grown }
}

/** Everything at once, in the middle, and never blown up. */
export function fitAll(content: Size, screen: Size): BoardView {
  const scale = clamp(
    Math.min(
      (screen.width - MARGIN) / Math.max(1, content.width),
      (screen.height - MARGIN) / Math.max(1, content.height),
    ),
    SMALLEST,
    1,
  )
  return {
    scale,
    x: (screen.width - content.width * scale) / 2,
    y: (screen.height - content.height * scale) / 2,
  }
}

const READABLE = 0.7

/** The first look: everything when it can still be read that way, or else the start of it. */
export function firstLook(content: Size, screen: Size): BoardView {
  const whole = fitAll(content, screen)
  return whole.scale < READABLE ? { scale: READABLE, x: MARGIN / 2, y: MARGIN / 2 } : whole
}

/** Moves just far enough for the box to be seen whole. */
export function reveal(view: BoardView, box: Box, screen: Size): BoardView {
  const shift = (start: number, length: number, room: number) => {
    const end = start + length
    if (start < MARGIN) return MARGIN - start
    return end > room - MARGIN ? Math.max(MARGIN - start, room - MARGIN - end) : 0
  }
  const { scale } = view
  return {
    scale,
    x: view.x + shift(view.x + box.x * scale, box.width * scale, screen.width),
    y: view.y + shift(view.y + box.y * scale, box.height * scale, screen.height),
  }
}
