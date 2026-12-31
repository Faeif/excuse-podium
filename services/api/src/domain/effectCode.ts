import { Script } from 'node:vm'
import { SANDBOX_LIMITS } from '@ep/contracts'

const DISALLOWED_PATTERNS: readonly { pattern: RegExp; why: string }[] = [
  { pattern: /\beval\s*\(/, why: 'eval() is not allowed in sandbox code' },
  { pattern: /\bnew\s+Function\b/, why: 'Function constructor is not allowed in sandbox code' },
  { pattern: /\bimportScripts\b/, why: 'importScripts is disabled in the closed sandbox' },
  {
    pattern: /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\b/,
    why: 'network APIs are blocked in the sandbox',
  },
  {
    pattern: /\b(?:window|document|localStorage|sessionStorage)\s*\./,
    why: 'DOM globals (window/document/storage) do not exist inside the closed Worker sandbox; draw using ctx and state only',
  },
  { pattern: /\bwhile\s*\(\s*true\s*\)/, why: 'unbounded while(true) loops trip the watchdog' },
]

function validateSandboxCode(
  code: string,
  entryFn: string,
  filename: string,
  maxChars: number,
): string | undefined {
  if (code.length > maxChars) {
    return `code exceeds ${maxChars} characters (${code.length})`
  }
  for (const { pattern, why } of DISALLOWED_PATTERNS) {
    if (pattern.test(code)) return why
  }
  try {
    new Script(code, { filename })
  } catch (error) {
    const line = new RegExp(`${filename.replace('.', '\\.')}:(\\d+)`).exec(
      error instanceof Error ? (error.stack ?? '') : '',
    )?.[1]
    return `the code does not run: line ${line ?? '?'}: ${error instanceof Error ? error.message : 'unreadable'}`
  }
  if (!new RegExp(`\\bfunction\\s+${entryFn}\\s*\\(`).test(code)) {
    return `the code needs a function ${entryFn}(ctx, state)`
  }
  return undefined
}

/**
 * Why this effect code cannot run. It is only parsed here, never executed:
 * execution happens exclusively inside the closed browser sandbox.
 */
export function codeError(code: string): string | undefined {
  return validateSandboxCode(code, 'draw', 'effect.js', SANDBOX_LIMITS.code)
}

export function rigCodeError(code: string): string | undefined {
  return validateSandboxCode(code, 'drawActor', 'rig.js', SANDBOX_LIMITS.code)
}

export function widgetCodeError(code: string, kind: 'minigame' | 'device'): string | undefined {
  const base = validateSandboxCode(
    code,
    kind === 'minigame' ? 'drawGame' : 'drawDevice',
    'widget.js',
    SANDBOX_LIMITS.code,
  )
  if (base) return base
  if (kind === 'minigame' && !/\.finish\s*\(/.test(code)) {
    return 'minigame code must call state.finish("win" | "lose" | "great", score) so the player can complete it'
  }
  return undefined
}
