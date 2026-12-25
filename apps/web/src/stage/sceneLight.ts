import { useCallback, useState } from 'react'

const [COLUMNS, ROWS] = [12, 8]
/** How much of a thing keeps its own colour and brightness in the darkest place. */
const OWN_COLOUR = 0.45
const OWN_LIGHT = 0.5

type Colour = readonly [red: number, green: number, blue: number]

/** What to multiply a thing with, so that it takes on the light of the place around it. */
export function lightOn([red, green, blue]: Colour): string {
  const brightest = Math.max(red, green, blue, 1)
  const light = OWN_LIGHT + (1 - OWN_LIGHT) * Math.min(1, (brightest / 255) * 1.25)
  const channel = (value: number) =>
    Math.round(255 * light * (OWN_COLOUR + (1 - OWN_COLOUR) * (value / brightest)))
      .toString(16)
      .padStart(2, '0')
  return `#${channel(red)}${channel(green)}${channel(blue)}`
}

/** The middle of a thing, not its foot, is where the light around it is taken from. */
export function cellAt(x: number, y: number, size: number): number {
  const within = (percent: number, count: number) =>
    Math.max(0, Math.min(count - 1, Math.floor((percent / 100) * count)))
  return within(y - size / 2, ROWS) * COLUMNS + within(x, COLUMNS)
}

function readLight(picture: HTMLImageElement): Colour[] | null {
  const canvas = document.createElement('canvas')
  canvas.width = COLUMNS
  canvas.height = ROWS
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(picture, 0, 0, COLUMNS, ROWS)
  const { data } = context.getImageData(0, 0, COLUMNS, ROWS)
  return Array.from({ length: COLUMNS * ROWS }, (_, i) => [
    data[i * 4] ?? 0,
    data[i * 4 + 1] ?? 0,
    data[i * 4 + 2] ?? 0,
  ])
}

/** Reads the light of a place off its picture, which also works for places people drew themselves. */
export function useSceneLight() {
  const [colours, setColours] = useState<Colour[] | null>(null)
  const onLoad = useCallback((picture: HTMLImageElement) => {
    try {
      setColours(readLight(picture))
    } catch {
      // A picture that may not be read leaves things in their own colours.
    }
  }, [])
  const lightAt = (x: number, y: number, size: number) => {
    const colour = colours?.[cellAt(x, y, size)]
    return colour && lightOn(colour)
  }
  return { onLoad, lightAt }
}
