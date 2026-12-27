import { expect, type Page, test } from '@playwright/test'

const USER = { id: 'u1', name: 'Mint', email: 'mint@example.com', emailVerified: true }
const session = (id: string, userAgent: string, updatedAt = new Date().toISOString()) => ({
  id,
  userId: USER.id,
  token: id,
  userAgent,
  createdAt: updatedAt,
  updatedAt,
  expiresAt: '2099-01-01T00:00:00.000Z',
})
const HERE = session('here', 'Mozilla/5.0 (Macintosh)')
const PHONE = session('phone', 'Mozilla/5.0 (iPhone)', '2026-01-01T00:00:00.000Z')

async function signedIn(page: Page, providers: string[]) {
  let sessions = [HERE, PHONE]
  await page.route('**/api/config', (route) =>
    route.fulfill({ json: { auth: { emailPassword: true, google: true, mail: true } } }),
  )
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({ json: { session: HERE, user: USER } }),
  )
  await page.route('**/api/auth/list-accounts', (route) =>
    route.fulfill({ json: providers.map((providerId) => ({ id: providerId, providerId })) }),
  )
  await page.route('**/api/auth/list-sessions', (route) => route.fulfill({ json: sessions }))
  await page.route('**/api/auth/revoke-other-sessions', (route) => {
    sessions = [HERE]
    return route.fulfill({ json: { status: true } })
  })
}

test('somebody can see where they are signed in, and end it elsewhere', async ({ page }) => {
  await signedIn(page, ['credential'])
  await page.goto('/settings?lang=th')
  await page.getByRole('link', { name: 'บัญชี', exact: true }).click()
  await expect(page.getByText('iPhone')).toBeVisible()
  await expect(page.getByText('เครื่องนี้', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'เชื่อม Google' })).toBeVisible()
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/security-${test.info().project.name}.png`,
      fullPage: true,
    })
  await page.getByRole('button', { name: 'ออกจากระบบเครื่องอื่นทั้งหมด' }).click()
  await expect(page.getByText('iPhone')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'ออกจากระบบเครื่องอื่นทั้งหมด' })).toHaveCount(0)
})

test('a password is changed with the old one', async ({ page }) => {
  await signedIn(page, ['credential', 'google'])
  await page.route('**/api/auth/change-password', (route) =>
    route.request().postDataJSON().currentPassword === 'the old password'
      ? route.fulfill({ json: { token: 'new', user: USER } })
      : route.fulfill({ status: 400, json: { code: 'INVALID_PASSWORD' } }),
  )
  await page.goto('/settings?tab=account&lang=th')
  await page.getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' }).click()
  await page.getByLabel('รหัสผ่านเดิม').fill('a guess')
  await page.getByLabel(/ตั้งรหัสผ่าน/).fill('แมวกินปลาทูตอนตีสอง')
  await page.getByRole('button', { name: 'บันทึกรหัสผ่านใหม่' }).click()
  await expect(page.getByRole('alert')).toContainText('รหัสผ่านเดิมไม่ถูก')
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/change-${test.info().project.name}.png`,
      fullPage: true,
    })
  await page.getByLabel('รหัสผ่านเดิม').fill('the old password')
  await page.getByRole('button', { name: 'บันทึกรหัสผ่านใหม่' }).click()
  await expect(page.getByRole('status')).toContainText('เปลี่ยนรหัสผ่านแล้ว')
})

test('an account that only uses Google is not asked for a password it never had', async ({
  page,
}) => {
  await signedIn(page, ['google'])
  await page.goto('/settings?tab=account&lang=th')
  await expect(page.getByText('บัญชีนี้ยังไม่มีรหัสผ่าน')).toBeVisible()
  await expect(page.getByRole('button', { name: 'เปลี่ยนรหัสผ่าน' })).toHaveCount(0)
})

test('deleting a password account asks for the current password and rejects a wrong one', async ({
  page,
}) => {
  await signedIn(page, ['credential'])
  await page.route('**/api/account/summary', (route) =>
    route.fulfill({
      json: {
        summary: {
          clonedVoices: 1,
          endingUnlocks: 2,
          matchesHosted: 3,
          walletBalance: 50,
          hasPassword: true,
        },
      },
    }),
  )
  await page.route('**/api/account/data', (route) => {
    const body = route.request().postDataJSON() as { password?: string } | null
    return body?.password === 'my-current-pass'
      ? route.fulfill({ json: { deleted: true } })
      : route.fulfill({ status: 403, json: { error: 'WRONG_PASSWORD' } })
  })
  await page.route('**/api/auth/sign-out', (route) => route.fulfill({ json: { success: true } }))

  await page.goto('/settings?tab=data&lang=th')
  const deleteBtn = page.getByRole('button', { name: 'ลบข้อมูลของฉันถาวร' })
  await page.getByPlaceholder('DELETE').fill('DELETE')
  await expect(deleteBtn).toBeDisabled()

  const pwInput = page.getByPlaceholder('รหัสผ่านปัจจุบัน')
  await pwInput.fill('wrong-guess')
  await expect(deleteBtn).toBeEnabled()
  await deleteBtn.click()
  await expect(page.getByRole('alert')).toContainText('รหัสผ่านไม่ถูกต้อง')

  await pwInput.fill('my-current-pass')
  await deleteBtn.click()
  await expect(page.getByRole('status')).toContainText('ลบข้อมูลบัญชีของคุณเรียบร้อยแล้ว')
})

test('deleting a Google-only account does not prompt for a password', async ({ page }) => {
  await signedIn(page, ['google'])
  await page.route('**/api/account/summary', (route) =>
    route.fulfill({
      json: {
        summary: {
          clonedVoices: 0,
          endingUnlocks: 0,
          matchesHosted: 0,
          walletBalance: 0,
          hasPassword: false,
        },
      },
    }),
  )
  await page.route('**/api/account/data', (route) => route.fulfill({ json: { deleted: true } }))
  await page.route('**/api/auth/sign-out', (route) => route.fulfill({ json: { success: true } }))

  await page.goto('/settings?tab=data&lang=th')
  await expect(page.getByPlaceholder('รหัสผ่านปัจจุบัน')).toHaveCount(0)
  const deleteBtn = page.getByRole('button', { name: 'ลบข้อมูลของฉันถาวร' })
  await page.getByPlaceholder('DELETE').fill('DELETE')
  await expect(deleteBtn).toBeEnabled()
  await deleteBtn.click()
  await expect(page.getByRole('status')).toContainText('ลบข้อมูลบัญชีของคุณเรียบร้อยแล้ว')
})
