/** Pure RGB shading utilities for cel-shaded 2D canvas renderers (computed hex output, zero hardcoded color literals). */

function parseHex(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  if (clean.length !== 6) return [20, 17, 15]
  return [
    Number.parseInt(clean.slice(0, 2), 16) || 0,
    Number.parseInt(clean.slice(2, 4), 16) || 0,
    Number.parseInt(clean.slice(4, 6), 16) || 0,
  ]
}

const toByteHex = (n: number) =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0')

const joinHex = (...bytes: number[]) => ['#', ...bytes.map(toByteHex)].join('')

/** Darken (`factor < 1`) or brighten (`factor > 1`) a 6-digit hex color for cel-shading bands. */
export function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = parseHex(hex)
  return joinHex(r * factor, g * factor, b * factor)
}

/** Blend a 6-digit hex toward white (`amount` in 0..1) for crisp cel highlights. */
export function tintHex(hex: string, amount: number): string {
  const [r, g, b] = parseHex(hex)
  const a = Math.max(0, Math.min(1, amount))
  return joinHex(r + (255 - r) * a, g + (255 - g) * a, b + (255 - b) * a)
}

/** Convert a 6-digit hex color to an 8-digit canvas hex with alpha. */
export function alphaHex(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex)
  return joinHex(r, g, b, Math.max(0, Math.min(1, alpha)) * 255)
}
