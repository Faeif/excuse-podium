import { expect, test } from '@playwright/test'

test.skip(!process.env.SHOTS, 'only with SHOTS=1')

test('capture GP04 gameplay phases', async ({ page }, info) => {
  const phone = info.project.name === 'phone'
  const screens = phone
    ? [
        { phase: 'SABOTAGE', role: 'jury', heading: 'การ์ดป่วนเวที' },
        { phase: 'PREP', role: 'defendant', heading: 'เตรียมตัวก่อนอัด' },
        { phase: 'CHALLENGE', role: 'defendant', heading: 'เลือกโจทย์ของคุณ' },
        { phase: 'RECORD', role: 'defendant', heading: /ภารกิจแก้ตัว/ },
      ]
    : [
        { phase: 'SABOTAGE', heading: 'การ์ดป่วนเวที' },
        { phase: 'PREP', heading: 'เตรียมตัวก่อนอัด' },
        { phase: 'CHALLENGE', heading: 'เลือกโจทย์ของคุณ' },
        { phase: 'RECORD', heading: 'กำลังอัดพร้อมกัน' },
      ]
  const room = phone ? '/j/R327' : '/room/R327'
  const save = (phase: string) =>
    page.screenshot({ path: `screenshots/gp04-${info.project.name}-${phase.toLowerCase()}.png` })

  if (!phone) {
    await page.goto(`${room}?fake=1&phase=EYECATCH`, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('[data-transition-style]')).toBeVisible()
    await save('EYECATCH')
  }

  for (const screen of screens) {
    const role = 'role' in screen ? `&role=${screen.role}` : ''
    await page.goto(`${room}?fake=1&phase=${screen.phase}${role}`)
    await expect(page.getByRole('heading', { name: screen.heading })).toBeVisible()
    await save(screen.phase)
  }
})
