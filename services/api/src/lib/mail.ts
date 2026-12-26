import type { ApiEnv } from './env.ts'

const SEND_MS = 8000
export const EMAIL_CODE_MINUTES = 10
/** What a mailed number is good for. */
export type CodeUse = 'confirm' | 'reset'

const SUBJECTS: Record<CodeUse, (code: string) => string> = {
  confirm: (code) => `${code} คือรหัสยืนยันของคุณ · is your Excuse Podium code`,
  reset: (code) => `${code} คือรหัสตั้งรหัสผ่านใหม่ · resets your Excuse Podium password`,
}
const NOT_YOU: Record<CodeUse, readonly [string, string]> = {
  confirm: ['ถ้าคุณไม่ได้สมัคร ไม่ต้องทำอะไร', 'If you did not sign up, there is nothing to do.'],
  reset: [
    'ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้',
    'If you did not ask for this, there is nothing to do. Your password still works.',
  ],
}
const codeLetter = (use: CodeUse, code: string) =>
  [
    `รหัสของคุณคือ ${code}`,
    `ใส่ในหน้าที่เปิดค้างไว้ภายใน ${EMAIL_CODE_MINUTES} นาที อย่าบอกรหัสนี้กับใคร`,
    NOT_YOU[use][0],
    '',
    `Your code is ${code}.`,
    `Type it on the page you left open within ${EMAIL_CODE_MINUTES} minutes, and share it with nobody.`,
    NOT_YOU[use][1],
  ].join('\n')

const CHANGED_SUBJECT = 'รหัสผ่านของคุณถูกเปลี่ยนแล้ว · Your Excuse Podium password was changed'
const changedLetter = (site: string) =>
  [
    'รหัสผ่านบัญชีของคุณเพิ่งถูกเปลี่ยน และเครื่องอื่นถูกออกจากระบบแล้ว',
    `ถ้าไม่ใช่คุณ ตั้งรหัสผ่านใหม่ทันทีที่ ${site}/login`,
    '',
    'Your password was just changed, and your other devices were signed out.',
    `If this was not you, set a new password now at ${site}/login`,
  ].join('\n')

export interface Mailer {
  code: (to: string, use: CodeUse, code: string) => Promise<void>
  passwordChanged: (to: string) => Promise<void>
}

/** Writes to people about their account. `undefined` until a sender has been set up. */
export function accountMailer({
  EMAIL_FROM: from,
  RESEND_API_KEY: key,
  APP_ORIGIN: site,
}: Pick<ApiEnv, 'EMAIL_FROM' | 'RESEND_API_KEY' | 'APP_ORIGIN'>): Mailer | undefined {
  if (!from || !key) return undefined
  const send = async (to: string, subject: string, text: string) => {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text }),
      signal: AbortSignal.timeout(SEND_MS),
    })
    if (!response.ok) throw new Error(`Account mail refused: ${response.status}`)
  }
  return {
    code: (to, use, code) => send(to, SUBJECTS[use](code), codeLetter(use, code)),
    passwordChanged: (to) => send(to, CHANGED_SUBJECT, changedLetter(site)),
  }
}
