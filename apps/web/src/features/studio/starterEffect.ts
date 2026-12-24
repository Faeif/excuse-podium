import type { OwnEffect } from '@ep/contracts'

/** Something that already moves, to be changed by whoever writes one by hand. */
export const STARTER_EFFECT: Pick<OwnEffect, 'code' | 'knobs'> = {
  code: `const dots = Array.from({ length: 200 }, (_, i) => ({
  angle: (i / 200) * Math.PI * 2 * 7,
  far: 0.4 + ((i * 37) % 60) / 100,
}))

function draw(ctx, { t, width, height, knobs }) {
  const reach = Math.min(width, height) * 0.7 * (1 - (1 - t) ** 3)
  ctx.fillStyle = 'gold'
  ctx.globalAlpha = 1 - t
  for (const { angle, far } of dots.slice(0, knobs.amount)) {
    const x = width / 2 + Math.cos(angle) * reach * far
    const y = height * 0.4 + Math.sin(angle) * reach * far
    ctx.beginPath()
    ctx.arc(x, y, knobs.size, 0, Math.PI * 2)
    ctx.fill()
  }
}
`,
  knobs: [
    { id: 'amount', label: '✦ ×', min: 10, max: 200, value: 90 },
    { id: 'size', label: '✦ ↔', min: 2, max: 24, value: 7 },
  ],
}
