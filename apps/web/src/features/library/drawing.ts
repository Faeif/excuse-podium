import type { PictureKind } from '@ep/contracts'
import {
  type Box,
  drawnPart,
  FRAME,
  flatBackground,
  type Placing,
  placeIn,
  withoutBackground,
} from './pictureFit.ts'

/** Twice what the stage shows is plenty, and phones run out of memory beyond it. */
const MAX_SIDE = 2048

interface Sheet {
  canvas: HTMLCanvasElement
  box: Box
}
/** A picture as it came, and again without the flat colour behind it when it has one. */
export interface Drawing {
  name: string
  whole: Sheet
  cut: Sheet | null
}

function blank(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d', { willReadFrequently: true })
  if (!pen) throw new Error('no canvas')
  return { canvas, pen }
}

/** Fails for a file the browser cannot show. */
export async function openDrawing(file: File): Promise<Drawing> {
  const bitmap = await createImageBitmap(file)
  const shrink = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * shrink))
  const height = Math.max(1, Math.round(bitmap.height * shrink))
  const { canvas, pen } = blank(width, height)
  pen.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const image = pen.getImageData(0, 0, width, height)
  const whole = { canvas, box: drawnPart(image) }
  const behind = flatBackground(image)
  if (!behind) return { name: file.name, whole, cut: null }
  const cut = blank(width, height)
  const cleared = new ImageData(withoutBackground(image, behind), width, height)
  cut.pen.putImageData(cleared, 0, 0)
  return { name: file.name, whole, cut: { canvas: cut.canvas, box: drawnPart(cleared) } }
}

export interface Look {
  kind: PictureKind
  /** Without the colour behind it. */
  isCut: boolean
  placing: Placing
}

/** Paints a drawing the way it will stand on the stage. */
export function paint(canvas: HTMLCanvasElement, drawing: Drawing, look: Look): void {
  const pen = canvas.getContext('2d')
  if (!pen) return
  const { canvas: sheet, box } = (look.isCut && drawing.cut) || drawing.whole
  const at = placeIn(look.kind, sheet, box, look.placing)
  const scale = canvas.width / FRAME[look.kind].width
  pen.clearRect(0, 0, canvas.width, canvas.height)
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(sheet, at.x * scale, at.y * scale, at.width * scale, at.height * scale)
}

/** The file to send. Safari has no WebP to give and answers with a PNG, which is as good. */
export function fileOf(drawing: Drawing, look: Look): Promise<Blob> {
  const { canvas } = blank(FRAME[look.kind].width, FRAME[look.kind].height)
  paint(canvas, drawing, look)
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('no picture'))),
      'image/webp',
      0.95,
    ),
  )
}
