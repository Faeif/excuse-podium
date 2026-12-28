import { Script } from 'node:vm'

/**
 * Why this code cannot run, for whoever wrote it. It is only read here, never run: that happens in
 * the closed box in the player's browser.
 */
export function codeError(code: string): string | undefined {
  try {
    new Script(code, { filename: 'effect.js' })
  } catch (error) {
    const line = /effect\.js:(\d+)/.exec(error instanceof Error ? (error.stack ?? '') : '')?.[1]
    return `the code does not run: line ${line ?? '?'}: ${error instanceof Error ? error.message : 'unreadable'}`
  }
  if (!/\bfunction\s+draw\s*\(/.test(code)) return 'the code needs a function draw(ctx, stage)'
  return undefined
}
