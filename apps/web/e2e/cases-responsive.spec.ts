import { type SoloChatReply, SoloChatRequest } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { casePosters } from '../../../packages/scenarios/src/cases.ts'
import { answers, next, readUntilAnswer, serveSolo } from './solo-fixture.ts'

const CASE = 'case-blackout-dorm'
const shot = async (page: Page, name: string) => {
  const dir = process.env.SHOT_DIR
  if (!dir) return
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${dir}/case-${name}-${test.info().project.name}.png` })
}

async function serveCase(page: Page, bubbles: string[] = ['มีอะไรคะ', 'เจ๊กำลังซักผ้า'], id = CASE) {
  const texts: SoloChatRequest[] = []
  await serveSolo(page, id)
  await page.route('**/api/cases?*', (route) =>
    route.fulfill({ json: { cases: casePosters('th') } }),
  )
  await page.route('**/api/solo/*/chat', (route) => {
    const asked = SoloChatRequest.parse(route.request().postDataJSON())
    texts.push(asked)
    const noted = { to: asked.to, fact: 'นอนอยู่ห้องตัวเอง' }
    return route.fulfill({ json: { bubbles, noted } satisfies SoloChatReply })
  })
  return texts
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })

async function find(page: Page, thing: string) {
  await page.locator(`[data-look="${thing}"]`).click()
}

const digit = (page: Page, key: string) =>
  page.getByRole('button', { name: key, exact: true }).click()

async function walkTo(page: Page, place: string) {
  await button(page, 'แผนที่').click()
  await page.getByRole('dialog').getByRole('button', { name: place }).click()
}

test('the first lesson is played from picking up a tool to closing the case', async ({ page }) => {
  test.slow()
  await serveCase(page, [], 'case-01-first-day')
  await page.goto('/stories/case-01-first-day/play')
  await readUntilAnswer(page)
  await expect(answers(page)).toHaveCount(1)

  await button(page, /^ค้นห้อง/).click()
  await find(page, 'cake')
  await expect(page.getByText('ยังไม่มีเครื่องมือที่ใช้ได้')).toBeVisible()
  await shot(page, 'lesson-closed')
  await button(page, 'เก็บเข้ากระเป๋า').click()
  await find(page, 'lens')
  await expect(page.getByText('ใช้ยังไง')).toBeVisible()
  await shot(page, 'lesson-tool')
  await button(page, 'เก็บเข้ากระเป๋า').click()
  await find(page, 'specs')
  await button(page, 'เก็บเข้ากระเป๋า').click()
  await page.getByRole('group', { name: 'เครื่องมือที่มี' }).getByRole('button').click()
  await page.locator('[data-look="cake"]').hover()
  await expect(page.locator('[data-glows]')).toBeVisible()
  await shot(page, 'lesson-beam')
  await find(page, 'cake')
  await expect(page.getByText('ได้ของใหม่!')).toBeVisible()
  await shot(page, 'lesson-got')
  await button(page, 'เก็บเข้ากระเป๋า').click()
  await button(page, 'กลับเข้าเรื่อง').click()

  await button(page, /^กระเป๋า 4/).click()
  await shot(page, 'lesson-bag')
  await page.keyboard.press('Escape')
  await walkTo(page, 'ห้องกล้อง')
  await readUntilAnswer(page)
  await shot(page, 'lesson-deal')
  await button(page, /แลกกับ ลุงผ่อง/).click()
  await expect(page.locator('[data-passed]')).toContainText('ได้ กุญแจตู้เก็บรูป')
  await shot(page, 'lesson-passed')
  await readUntilAnswer(page)
  await button(page, /^ค้นห้อง/).click()
  await find(page, 'photo-safe')
  await button(page, 'ใช้ กุญแจตู้เก็บรูป').click()
  await expect(page.getByText(/หลับตาเดินถือส้อม/)).toBeVisible()
  await button(page, 'เก็บเข้ากระเป๋า').click()
  await button(page, 'กลับเข้าเรื่อง').click()

  await button(page, 'แผนที่').click()
  await shot(page, 'lesson-map')
  await page.getByRole('dialog').getByRole('button', { name: 'ห้องทำงาน' }).click()
  await readUntilAnswer(page)
  await answers(page).filter({ hasText: 'ปิดคดีได้แล้ว' }).click()
  await next(page).waitFor()
  await readUntilAnswer(page)
  await shot(page, 'lesson-close')
  await answers(page).filter({ hasText: 'ละเมอ' }).click()
  await next(page).waitFor()
  await readUntilAnswer(page)
  await expect(page.getByText('ปิดคดีแรกสำเร็จ')).toBeVisible()
})

test('a case is opened from its page, searched, and what is found opens the way on', async ({
  page,
}) => {
  await serveCase(page)
  await page.goto(`/cases/${CASE}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/คืนไฟดับ/)
  await page.getByLabel(/ให้ตัวละครเรียกคุณ/).fill('มิ้นท์')
  await shot(page, 'page')
  await page.getByRole('link', { name: 'เล่นคนเดียว' }).click()
  await readUntilAnswer(page)
  await shot(page, 'hub')

  await button(page, /^ค้นห้อง/).click()
  await shot(page, 'search')
  await find(page, 'clock')
  await expect(page.getByText(/สี่ทุ่มเก้านาที/)).toBeVisible()
  await shot(page, 'note')
  await button(page, 'เก็บเข้ากระเป๋า').click()
  await expect(page.getByText('เจอ 1/5')).toBeVisible()
  await button(page, 'กลับเข้าเรื่อง').click()

  await walkTo(page, 'หน้าหอ')
  await readUntilAnswer(page)
  await button(page, /^ค้นห้อง/).click()
  await find(page, 'rider-phone')
  await shot(page, 'lock')
  for (const key of ['1', '1', '1', '1']) await digit(page, key)
  await expect(page.getByText('รหัสผิด ลองใหม่')).toBeVisible()
  for (const key of ['2', '2', '0', '9']) await digit(page, key)
  await shot(page, 'phone')
  await button(page, /รูปหลุด/).click()
  await expect(page.getByText(/หนีบรองเท้าแตะข้างเดียว/)).toBeVisible()
  await shot(page, 'photo')
  await button(page, 'ย้อนกลับ').click()
  await button(page, /แถแชต/).click()
  await button(page, /ลูกค้าห้อง 212/).click()
  await shot(page, 'chat')
})

test('the player texts a suspect, sends a picture of what was found, and is remembered', async ({
  page,
}) => {
  const texts = await serveCase(page)
  await page.goto(`/stories/${CASE}/play`)
  await readUntilAnswer(page)
  await button(page, /^ค้นห้อง/).click()
  await find(page, 'slipper')
  await button(page, 'เก็บเข้ากระเป๋า').click()
  await button(page, 'กลับเข้าเรื่อง').click()

  await button(page, 'มือถือของฉัน').click()
  await shot(page, 'mine')
  await button(page, /แถแชต/).click()
  await button(page, /เจ๊หงส์/).click()
  await button(page, 'รองเท้าแตะข้างเดียว').click()
  await page.getByLabel('พิมพ์ถึงเจ๊หงส์ เจ้าของหอ').fill('รองเท้าใครคะ')
  await button(page, 'ส่ง').click()
  await expect(page.getByText('เจ๊กำลังซักผ้า')).toBeVisible()
  await expect(page.getByText(/ส่งได้อีก 4 ข้อความ/)).toBeVisible()
  await shot(page, 'texting')
  expect(texts[0]).toMatchObject({ to: 'hong', text: 'รองเท้าใครคะ', show: 'slipper', thread: [] })

  await page.getByLabel('พิมพ์ถึงเจ๊หงส์ เจ้าของหอ').fill('จริงเหรอ')
  await button(page, 'ส่ง').click()
  await expect(page.getByText(/ส่งได้อีก 3 ข้อความ/)).toBeVisible()
  expect(texts[1]?.thread).toHaveLength(3)
  await button(page, 'ย้อนกลับ').click()
  await expect(page.getByText('จำคำพูดคุณไว้ 1 เรื่อง')).toBeVisible()
})

test('being left on read says so, and a message that did not arrive can be sent again', async ({
  page,
}) => {
  await serveCase(page, [])
  await page.goto(`/stories/${CASE}/play`)
  await readUntilAnswer(page)
  await button(page, 'มือถือของฉัน').click()
  await button(page, /แถแชต/).click()
  await page.getByRole('dialog').getByRole('button', { name: /ลุงผ่อง/ }).click()
  const box = page.getByLabel(/พิมพ์ถึงลุงผ่อง/)
  await box.fill('ลุงหลับไหม')
  await button(page, 'ส่ง').click()
  await expect(page.getByText('อ่านแล้วไม่ตอบ')).toBeVisible()
  await page.route('**/api/solo/*/chat', (route) => route.abort())
  await box.fill('ลุง')
  await button(page, 'ส่ง').click()
  await expect(page.getByText(/ส่งไม่ไป/)).toBeVisible()
  await expect(box).toHaveValue('ลุง')
})
