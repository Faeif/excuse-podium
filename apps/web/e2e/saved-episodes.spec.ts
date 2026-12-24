import { expect, test } from '@playwright/test'

const ID = '11111111-1111-4111-8111-111111111111'
const episode = {
  shareSlug: 'grill-fire',
  status: 'published',
  backdrop: 'backdrop.rooftop-mookata',
  cast: [{ asset: 'avatar.x1-cat' }],
  text: {
    locale: 'th',
    title: 'หมูกระทะไหม้',
    tagline: 'ใครลืมปิดเตา',
    situation: 'ควันขึ้นทั้งดาดฟ้าแล้วทุกคนหันมามองคุณ',
    cast: { 'cast-1': { name: 'ส้ม', bio: 'ทำหน้าไม่รู้เรื่อง' } },
    blockTitles: {},
  },
}

test('group episodes made before stories could do both stay listed until deleted', async ({
  page,
}) => {
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({
      json: {
        session: { id: 's', userId: 'u', expiresAt: '2030-01-01T00:00:00Z' },
        user: { id: 'u', name: 'ก้อง', email: 'k@example.com', emailVerified: true },
      },
    }),
  )
  await page.route('**/api/my-stories', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/episodes', (route) =>
    route.fulfill({ json: { episodes: [{ id: ID, episode }], history: [] } }),
  )
  await page.route(`**/api/episodes/${ID}`, (route) => route.fulfill({ status: 204 }))
  await page.goto('/episodes/mine?lang=th')
  const row = page.getByRole('listitem').filter({ hasText: 'หมูกระทะไหม้' })
  await expect(row.getByRole('link', { name: 'เปิดหน้าตอน' })).toHaveAttribute(
    'href',
    '/shared/grill-fire',
  )
  await row.getByRole('button', { name: 'ลบ', exact: true }).click()
  await row.getByRole('button', { name: 'กดอีกครั้งเพื่อลบถาวร' }).click()
  await expect(row).toHaveCount(0)
})

test('a share link to a removed episode shows the lost page', async ({ page }) => {
  await page.route('**/api/shared-episodes/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'NOT_FOUND' } }),
  )
  await page.goto('/shared/gone?lang=th')
  await expect(page.getByRole('heading', { name: 'สายสืบสมจี๊ดหาหน้านี้ไม่เจอ' })).toBeVisible()
})

test('links to the old group creator open the one creator', async ({ page }) => {
  await page.goto('/create/party?lang=th')
  await expect(page).toHaveURL(/\/create$/)
  await expect(page.getByRole('link', { name: /เริ่มจากหน้าเปล่า/ })).toBeVisible()
})
