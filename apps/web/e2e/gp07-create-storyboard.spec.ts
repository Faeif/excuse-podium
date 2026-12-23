import { CREATE_TEXT_LIMITS } from '@ep/contracts'
import { expect, test } from '@playwright/test'

test('GP-07 Create Wizard drafts, validates Story Board DAG, and publishes share link', async ({
  page,
}) => {
  await page.route('**/api/create/draft', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        title: 'ศึกแก้ตัว: หมูกระทะไหม้',
        tagline: 'รอดให้ได้ก่อนโต๊ะข้างๆ แซว!',
        situation: 'ปิ้งหมูไหม้ทั้งกระทะ จงแก้ตัวใน 15 วิ!',
        backdropAssetId: 'backdrop.rooftop-mookata',
        cast: [
          {
            id: 'lead-1',
            name: 'พี่เป๊ะจับผิด',
            role: 'lead',
            bio: 'จับผิดทุกจุด',
            portraitAssetId: 'avatar.m4-biz',
          },
          {
            id: 'side-1',
            name: 'บีมสายปั่น',
            role: 'bubble',
            bio: 'ปั่นทุกประโยค',
            portraitAssetId: 'avatar.f4-chaotic',
          },
          {
            id: 'side-2',
            name: 'เจ้าส้มพยานลับ',
            role: 'bubble',
            bio: 'แฉแบบหน้าตาย',
            portraitAssetId: 'avatar.x1-cat',
          },
        ],
        blocks: [
          { id: 'intro', kind: 'narrator', nextBlockIds: ['scene-1'] },
          {
            id: 'scene-1',
            kind: 'scene',
            nextBlockIds: ['branch-1'],
            inputMode: 'simultaneous_clip',
          },
          { id: 'branch-1', kind: 'branch', nextBlockIds: ['ending-saved', 'ending-busted'] },
          { id: 'ending-saved', kind: 'ending', nextBlockIds: [] },
          { id: 'ending-busted', kind: 'ending', nextBlockIds: [] },
        ],
        blockTitles: {
          intro: 'เกริ่นเปิดฉาก',
          'scene-1': 'ด่านแก้ตัวหลัก',
          'branch-1': 'ทางแยกคำตัดสิน',
          'ending-saved': 'รอดตัวแบบเนียนกริบ',
          'ending-busted': 'โป๊ะแตกคาโพเดียม',
        },
      }),
    }),
  )

  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({
      json: {
        user: { id: 'u1', name: 'Mint', email: 'mint@example.com' },
        session: { id: 's', userId: 'u1' },
      },
    }),
  )
  const saved = new Map<string, Record<string, unknown>>()
  await page.route('**/api/episodes**', async (route) => {
    const request = route.request()
    if (request.method() === 'GET')
      return route.fulfill({ json: { episodes: [...saved.values()], history: [] } })
    const id = '0b9f6a52-2f0e-4c53-9d3c-1f2e3d4c5b6a'
    if (request.method() === 'DELETE') {
      saved.delete(id)
      return route.fulfill({ status: 204 })
    }
    const row = { id, episode: request.postDataJSON(), remixCount: 0 }
    saved.set(id, row)
    return route.fulfill({ status: request.method() === 'POST' ? 201 : 200, json: row })
  })
  await page.route('**/api/shared-episodes/**', (route) => {
    const [row] = saved.values()
    return row ? route.fulfill({ json: row.episode }) : route.fulfill({ status: 404, json: {} })
  })

  await page.goto('/create/party')
  await expect(page.getByPlaceholder(/ลืมวันครบรอบ/)).toHaveAttribute(
    'maxlength',
    String(CREATE_TEXT_LIMITS.idea),
  )
  await page.getByPlaceholder(/ลืมวันครบรอบ/).fill('ปิ้งหมูกระทะไหม้ทั้งเตาแล้วต้องแก้ตัว')
  await page.getByRole('button', { name: 'ให้ AI ร่างทั้งตอน' }).click()
  await expect(page.getByText('สร้างร่างตอนเรียบร้อย!')).toBeVisible()

  await page.getByRole('button', { name: /^2\./ }).click()
  // Each character is edited on its own, and the others keep what they had
  const castName = page.getByRole('textbox', { name: 'ชื่อตัวละคร' })
  const leadName = await castName.inputValue()
  await page.getByRole('button', { name: 'รูปตัวละคร 8' }).click()
  await expect(page.getByRole('button', { name: 'รูปตัวละคร 8', pressed: true })).toBeVisible()
  const second = page
    .getByRole('group', { name: /ตัวละครในฉาก/ })
    .getByRole('button')
    .nth(1)
  await second.click()
  await expect(second).toHaveAttribute('aria-pressed', 'true')
  await castName.fill('น้องควันโขมง')
  await page.getByRole('button', { name: new RegExp(leadName) }).click()
  await expect(castName).toHaveValue(leadName)
  for (const target of await page.locator('button[aria-pressed]').all()) {
    const box = await target.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44)
    expect(box?.width).toBeGreaterThanOrEqual(44)
  }

  // Go to Step 3 Story Board and verify live DAG validation
  await page.getByRole('button', { name: '3. กติกา & ฉากจบ' }).click()
  await expect(page.getByText(/โครงเรื่องสมบูรณ์! ไปถึงได้ 2 ตอนจบ/)).toBeVisible()

  await page.getByRole('textbox', { name: 'กฎข้อ 1' }).fill('ห้ามบอกว่าแมวเป็นคนทำ')

  // Go to Step 4 Publish and get share link
  await page.getByRole('button', { name: '4. ตรวจ & เผยแพร่' }).click()
  await page.getByRole('button', { name: 'เผยแพร่ตอนและรับลิงก์แชร์' }).click()
  await expect(page.getByText('เผยแพร่แล้ว!')).toBeVisible()
  await expect(page.getByRole('button', { name: 'คัดลอกลิงก์แชร์' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'คิวอาร์โค้ดของลิงก์ตอนนี้' })).toBeVisible()
  if (process.env.SHOT_DIR) await page.waitForTimeout(700)
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/published.png`, fullPage: true })
  const [row] = saved.values()
  expect(row?.episode).toMatchObject({
    remixPolicy: 'template',
    hiddenLore: 'ห้ามบอกว่าแมวเป็นคนทำ',
    text: { title: 'ศึกแก้ตัว: หมูกระทะไหม้' },
  })
  expect(JSON.stringify(row?.episode)).toContain('น้องควันโขมง')

  // Publishing again updates the same episode, and it is listed once on My episodes
  await page.getByRole('button', { name: 'เผยแพร่ตอนและรับลิงก์แชร์' }).click()
  await expect(page.getByText('เผยแพร่แล้ว!')).toBeVisible()
  await page.getByRole('link', { name: 'ตอนที่ฉันสร้างไว้' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'หมูกระทะไหม้' })).toHaveCount(1)
  await page.getByRole('link', { name: 'เปิดหน้าตอน' }).click()
  await expect(page.getByRole('heading', { name: 'ศึกแก้ตัว: หมูกระทะไหม้' })).toBeVisible()
  await expect(page.getByText('ห้ามบอกว่าแมวเป็นคนทำ')).toBeHidden()
  if (process.env.SHOT_DIR) await page.waitForTimeout(800)
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/shared.png` })
  if (process.env.SHOT_DIR) await page.setViewportSize({ width: 390, height: 844 })
  if (process.env.SHOT_DIR)
    await page.screenshot({ path: `${process.env.SHOT_DIR}/shared390.png`, fullPage: true })

  await page.goto('/episodes/mine')
  await page.getByRole('button', { name: 'ลบ', exact: true }).click()
  await page.getByRole('button', { name: 'กดอีกครั้งเพื่อลบถาวร' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'หมูกระทะไหม้' })).toHaveCount(0)
})

test('a share link to a removed episode shows the lost page', async ({ page }) => {
  await page.route('**/api/shared-episodes/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'NOT_FOUND' } }),
  )
  await page.goto('/shared/gone?lang=th')
  await expect(page.getByRole('heading', { name: 'สายสืบสมจี๊ดหาหน้านี้ไม่เจอ' })).toBeVisible()
})

test('when the AI cannot draft, the creator is told and keeps what they typed', async ({
  page,
}) => {
  await page.route('**/api/create/draft', (route) =>
    route.fulfill({ status: 503, json: { error: 'INTERNAL_ERROR' } }),
  )
  await page.goto('/create/party?lang=th')
  const idea = page.getByPlaceholder(/ลืมวันครบรอบ/)
  await page.getByRole('button', { name: 'สุ่มไอเดีย' }).click()
  await expect(idea).not.toHaveValue('')
  await idea.fill('แมวกินการบ้านก่อนส่งห้านาที')
  await page.getByRole('button', { name: 'ให้ AI ร่างทั้งตอน' }).click()
  await expect(page.getByRole('alert')).toContainText('AI ช่วยร่างไม่ได้ตอนนี้')
  await expect(idea).toHaveValue('แมวกินการบ้านก่อนส่งห้านาที')
})
