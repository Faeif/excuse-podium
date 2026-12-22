import { expect, test } from '@playwright/test'

test('Home keeps an invalid code in the player form and opens Join for a normalized code', async ({
  page,
}) => {
  await page.goto('/?lang=th')
  await expect(page.getByRole('heading', { name: 'สำหรับโฮสต์' })).toBeVisible()
  await expect(page.getByLabel('อีเมล')).toBeVisible()
  await expect(page.getByLabel('รหัสผ่าน')).toBeVisible()

  const code = page.getByRole('textbox', { name: 'รหัสห้อง' })
  await code.fill('0123')
  await code.press('Enter')
  await expect(code).toBeFocused()
  await expect(code).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByRole('alert')).toContainText('กรอกรหัสห้อง 4 ตัว')
  await expect(page).toHaveURL(/\/\?lang=th$/)

  await code.fill('  r327  ')
  await code.press('Enter')
  await expect(page).toHaveURL(/\/j\/R327$/)
})

test('Home uses the shared language switcher and offers Google only when enabled', async ({
  page,
}) => {
  let google = false
  await page.route('**/api/config', (route) =>
    route.fulfill({ json: { auth: { emailPassword: true, google } } }),
  )
  const config = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/config',
  )
  await page.goto('/?lang=en')
  await config
  await expect(page.getByRole('heading', { name: 'For hosts' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toHaveCount(0)

  google = true
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
  await page.getByRole('button', { name: 'ไทย', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'สำหรับโฮสต์' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' })).toBeVisible()
})
