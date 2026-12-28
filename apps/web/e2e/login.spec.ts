import { expect, type Page, test } from '@playwright/test'

const HOST = { id: 'host-1', name: 'Mint', email: 'mint@example.com' }

async function offerGoogle(page: Page, google: boolean, mail = false) {
  await page.route('**/api/config', (route) =>
    route.fulfill({ json: { auth: { emailPassword: true, google, mail } } }),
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

test('a new password says what is missing, and a refused address says why', async ({ page }) => {
  await offerGoogle(page, false)
  await page.route('**/api/auth/sign-up/email', (route) =>
    route.fulfill({ status: 400, json: { code: 'EMAIL_UNREACHABLE' } }),
  )
  await page.goto('/login?lang=th')
  await page.getByRole('button', { name: 'ยังไม่มีบัญชี? สมัครเลย' }).click()
  await page.getByLabel('ชื่อของคุณ').fill('Mint')
  await page.getByLabel('อีเมล').fill('mint@gmial.com')
  await page.getByRole('button', { name: /mint@gmail\.com/ }).click()
  await expect(page.getByLabel('อีเมล')).toHaveValue('mint@gmail.com')

  const password = page.getByLabel(/ตั้งรหัสผ่าน/)
  await password.fill('แมวกิน')
  await expect(page.getByText('อีก 4 ตัว')).toBeVisible()
  await password.fill('mintmint12')
  await expect(page.getByText(/ใกล้กับชื่อ/)).toBeVisible()
  await password.fill('แมวกินปลาทูตอนตีสอง')
  await expect(page.getByText('ความยาวใช้ได้แล้ว')).toBeVisible()
  await page.getByRole('button', { name: 'ดู', exact: true }).click()
  await expect(password).toHaveAttribute('type', 'text')

  await page.getByRole('button', { name: 'สมัครแล้วเข้าเลย' }).click()
  await expect(page.getByRole('alert')).toContainText('รับจดหมายไม่ได้')
})

test('when addresses are confirmed by mail, the page says where to look', async ({ page }) => {
  await offerGoogle(page, false)
  await page.route('**/api/auth/sign-in/email', (route) =>
    route.fulfill({ status: 403, json: { code: 'EMAIL_NOT_VERIFIED' } }),
  )
  await page.goto('/login?lang=th')
  await page.getByLabel('อีเมล').fill(HOST.email)
  await page.getByLabel('รหัสผ่าน').fill('not-my-password')
  await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click()
  await expect(page.getByRole('status')).toContainText(HOST.email)
})

test('a new account is confirmed with the number from the mail', async ({ page }) => {
  await offerGoogle(page, false)
  let isIn = false
  await page.route('**/api/auth/sign-up/email', (route) =>
    route.fulfill({ json: { token: null, user: HOST } }),
  )
  await page.route('**/api/auth/email-otp/verify-email', (route) =>
    route.request().postDataJSON().otp === '204816'
      ? route.fulfill({ json: { status: true, token: null, user: HOST } })
      : route.fulfill({ status: 400, json: { code: 'INVALID_OTP' } }),
  )
  await page.route('**/api/auth/sign-in/email', (route) => {
    isIn = true
    return route.fulfill({ json: { token: 'session', user: HOST } })
  })
  await page.goto('/login?lang=th&next=/create')
  await page.getByRole('button', { name: 'ยังไม่มีบัญชี? สมัครเลย' }).click()
  await page.getByLabel('ชื่อของคุณ').fill('Mint')
  await page.getByLabel('อีเมล').fill(HOST.email)
  await page.getByLabel(/ตั้งรหัสผ่าน/).fill('แมวกินปลาทูตอนตีสอง')
  await page.getByRole('button', { name: 'สมัครแล้วเข้าเลย' }).click()

  const code = page.getByLabel('รหัสจากอีเมล')
  await expect(code).toBeFocused()
  await expect(page.getByRole('button', { name: /ส่งใหม่ได้ในอีก/ })).toBeDisabled()
  await code.fill('111 111')
  await expect(page.getByRole('alert')).toContainText('รหัสไม่ตรง')
  await expect(code).toHaveValue('')
  expect(isIn).toBe(false)
  await code.fill('204816')
  await expect.poll(() => isIn).toBe(true)
  await expect(page).toHaveURL(/\/create(\?|$)/)
})

test('a forgotten password is set again with a mailed number', async ({ page }) => {
  await offerGoogle(page, false, true)
  await page.route('**/api/auth/email-otp/request-password-reset', (route) =>
    route.fulfill({ json: { success: true } }),
  )
  await page.route('**/api/auth/email-otp/reset-password', (route) =>
    route.request().postDataJSON().otp === '204816'
      ? route.fulfill({ json: { success: true } })
      : route.fulfill({ status: 400, json: { code: 'INVALID_OTP' } }),
  )
  await page.route('**/api/auth/sign-in/email', (route) =>
    route.fulfill({ json: { token: 'session', user: HOST } }),
  )
  await page.goto('/login?lang=th&next=/create')
  await page.getByLabel('อีเมล').fill(HOST.email)
  await page.getByRole('button', { name: 'ลืมรหัสผ่าน?' }).click()
  await expect(page.getByLabel('อีเมล')).toHaveValue(HOST.email)
  await page.getByRole('button', { name: 'ส่งรหัสให้ฉัน' }).click()

  await expect(page.getByRole('status')).toContainText(HOST.email)
  const code = page.getByLabel('รหัสจากอีเมล')
  const save = page.getByRole('button', { name: 'ตั้งรหัสผ่านแล้วเข้าเลย' })
  await code.fill('111111')
  await page.getByLabel(/ตั้งรหัสผ่าน/).fill('แมวกินปลาทูตอนตีสอง')
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: `${process.env.SHOT_DIR}/forgot-${test.info().project.name}.png`,
      fullPage: true,
    })
  await save.click()
  await expect(page.getByRole('alert')).toContainText('รหัสไม่ตรง')
  await code.fill('204816')
  await save.click()
  await expect(page).toHaveURL(/\/create$/)
})

test('without a way to send mail, nothing is promised about forgotten passwords', async ({
  page,
}) => {
  await offerGoogle(page, false)
  await page.goto('/login?lang=th')
  await expect(page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'ลืมรหัสผ่าน?' })).toHaveCount(0)
})

test('playing alone asks who somebody is first, and brings them back to the story', async ({
  page,
}) => {
  await offerGoogle(page, false)
  let isIn = false
  await page.route('**/api/solo/*', (route) =>
    isIn ? route.fulfill({ status: 404 }) : route.fulfill({ status: 401, json: {} }),
  )
  await page.route('**/api/auth/sign-in/email', (route) => {
    isIn = true
    return route.fulfill({ json: { token: 'session', user: HOST } })
  })
  const story = '/stories/s01-summoned-rider-hero/play'
  await page.goto(`${story}?lang=th`)
  await expect(page).toHaveURL(/\/login\?next=/)
  await expect(page.getByText('สมัครฟรี แล้วกลับไปเล่นต่อเอง')).toBeVisible()
  await expect(page.getByRole('link', { name: 'ลองคดีแรกก่อน' })).toHaveAttribute(
    'href',
    '/stories/case-01-first-day/play',
  )
  await page.getByLabel('อีเมล').fill(HOST.email)
  await page.getByLabel('รหัสผ่าน').fill('not-my-password')
  await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(story))
})
