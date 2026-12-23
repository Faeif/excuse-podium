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

  await page.route('**/api/create/publish', (route) =>
    route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        episode: {
          id: 'mookata-smoke-1',
          title: 'ศึกแก้ตัว: หมูกระทะไหม้',
          shareUrl: '/episodes/classroom-r301',
          createdAt: new Date().toISOString(),
        },
      }),
    }),
  )

  await page.goto('/create')
  await expect(page.getByPlaceholder(/ลืมวันครบรอบ/)).toHaveAttribute(
    'maxlength',
    String(CREATE_TEXT_LIMITS.idea),
  )
  await page.getByPlaceholder(/ลืมวันครบรอบ/).fill('ปิ้งหมูกระทะไหม้ทั้งเตาแล้วต้องแก้ตัว')
  await page.getByRole('button', { name: 'สร้างร่างตอนอัตโนมัติ' }).click()
  await expect(page.getByText('สร้างร่างตอนเรียบร้อย!')).toBeVisible()

  await page.getByRole('button', { name: /^2\./ }).click()
  const imageChoices = page
    .getByRole('main')
    .getByRole('button', { pressed: false })
    .filter({ has: page.locator('img') })
  const choice = imageChoices.first()
  const name = await choice.getAttribute('aria-label')
  if (!name) throw new Error('Missing image choice label')
  await choice.click()
  await expect(page.getByRole('button', { name, exact: true, pressed: true }).first()).toBeVisible()
  for (const target of await page.locator('button[aria-pressed]').all()) {
    const box = await target.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44)
    expect(box?.width).toBeGreaterThanOrEqual(44)
  }

  // Go to Step 3 Story Board and verify live DAG validation
  await page.getByRole('button', { name: '3. กติกา & ฉากจบ' }).click()
  await expect(page.getByText(/โครงเรื่องสมบูรณ์! ไปถึงได้ 2 ตอนจบ/)).toBeVisible()

  // Go to Step 4 Publish and get share link
  await page.getByRole('button', { name: '4. ทดลอง & เผยแพร่' }).click()
  await page.getByRole('button', { name: 'เผยแพร่ตอนและรับลิงก์แชร์' }).click()
  await expect(page.getByText('เผยแพร่ตอนสำเร็จแล้ว!')).toBeVisible()
  await expect(page.getByRole('button', { name: 'คัดลอกลิงก์แชร์' })).toBeVisible()
})

test('when the AI cannot draft, the creator is told and keeps what they typed', async ({
  page,
}) => {
  await page.route('**/api/create/draft', (route) =>
    route.fulfill({ status: 503, json: { error: 'INTERNAL_ERROR' } }),
  )
  await page.goto('/create?lang=th')
  const idea = page.getByPlaceholder(/ลืมวันครบรอบ/)
  await idea.fill('แมวกินการบ้านก่อนส่งห้านาที')
  await page.getByRole('button', { name: 'สร้างร่างตอนอัตโนมัติ' }).click()
  await expect(page.getByRole('alert')).toContainText('AI ช่วยร่างไม่ได้ตอนนี้')
  await expect(idea).toHaveValue('แมวกินการบ้านก่อนส่งห้านาที')
})
