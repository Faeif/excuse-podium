import { expect, type Page, test } from '@playwright/test'

const HOST = { id: 'host-1', name: 'Mint', email: 'mint@example.com' }

async function offerGoogle(page: Page, google: boolean) {
  await page.route('**/api/config', (route) =>
    route.fulfill({ json: { auth: { emailPassword: true, google } } }),
  )
}

test('a wrong password is explained, and the cast cannot watch', async ({ page }) => {
  await offerGoogle(page, false)
  await page.route('**/api/auth/sign-in/email', (route) =>
    route.fulfill({ status: 401, json: { code: 'INVALID_EMAIL_OR_PASSWORD' } }),
  )
  await page.goto('/login?lang=th')
  await expect(page.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' })).toHaveCount(0)
  await page.getByLabel('อีเมล').fill(HOST.email)
  await page.getByLabel('รหัสผ่าน').fill('not-my-password')
  await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('อีเมลหรือรหัสผ่านไม่ตรง')
  await expect(page.locator('[data-mood="facepalm-done"]').first()).toBeAttached()
  await expect(page.getByLabel('อีเมล')).toHaveValue(HOST.email)
})

test('a new host can create an account and lands back where they were', async ({ page }) => {
  await offerGoogle(page, true)
  let sent: unknown
  await page.route('**/api/auth/sign-up/email', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ json: { token: 'session', user: HOST } })
  })
  await page.goto('/create?lang=th')
  await page.getByRole('link', { name: 'เข้าสู่ระบบ', exact: true }).click()
  await expect(page).toHaveURL(/\/login\?next=%2Fcreate/)
  await page.getByRole('button', { name: 'ยังไม่มีบัญชี? สมัครเลย' }).click()
  await page.getByLabel('ชื่อของคุณ').fill(' Mint ')
  await page.getByLabel('อีเมล').fill(HOST.email)
  await page.getByLabel(/ตั้งรหัสผ่าน/).fill('excuse-podium')
  await page.getByRole('button', { name: 'สมัครแล้วเข้าเลย' }).click()
  await expect(page).toHaveURL(/\/create/)
  expect(sent).toMatchObject({ name: 'Mint', email: HOST.email, password: 'excuse-podium' })
})

test('Google returns hosts to their page, and a refusal is shown', async ({ page }) => {
  await offerGoogle(page, true)
  let sent: unknown
  await page.route('**/api/auth/sign-in/social', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ status: 500, json: {} })
  })
  await page.goto('/login?lang=th&next=%2Fcreate&error=access_denied')
  await expect(page.getByRole('alert')).toContainText('Google ไม่สำเร็จ')
  await page.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' }).click()
  await expect(page.getByRole('alert')).toContainText('ติดต่อเซิร์ฟเวอร์ไม่ได้')
  expect(sent).toMatchObject({
    provider: 'google',
    callbackURL: '/create',
    errorCallbackURL: '/login?next=%2Fcreate',
  })
})

test('someone already signed in skips the page, and never leaves this site', async ({ page }) => {
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({ json: { user: HOST, session: { id: 's1', userId: HOST.id } } }),
  )
  await page.goto('/login?next=https%3A%2F%2Fevil.test%2F')
  await expect(page).toHaveURL(/localhost:\d+\/episodes/)
})
