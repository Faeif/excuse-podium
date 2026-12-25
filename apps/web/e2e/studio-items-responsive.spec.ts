import { findStoryProblems } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'
import { getCase } from '../../../packages/scenarios/src/cases.ts'

const ID = '77777777-7777-4777-8777-777777777777'
const lesson = getCase('case-01-first-day', 'th')
if (!lesson) throw new Error('missing lesson')

const shot = async (page: Page, name: string) => {
  const dir = process.env.SHOT_DIR
  if (!dir) return
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${dir}/items-${name}-${test.info().project.name}.png` })
}

/** A story that is already there, and whatever is saved over it. */
async function openStudio(page: Page) {
  let draft = lesson
  const user = { id: 'u1', name: 'Mint', email: 'mint@example.com' }
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({ json: { user, session: { id: 's', userId: 'u1' } } }),
  )
  await page.route(`**/api/my-stories/${ID}`, (route) => {
    if (route.request().method() === 'PUT') draft = route.request().postDataJSON()
    return route.fulfill({ json: { id: ID, slug: ID, draft, finished: false, version: null } })
  })
  await page.goto(`/create/${ID}`)
  return () => draft
}

const tab = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'ส่วนของเรื่อง' })
    .getByRole('button', { name, exact: true })
    .click()

/** From the list that is open. */
const choose = (page: Page, name: string) =>
  page.getByRole('dialog').getByRole('button', { name }).click()

test('a tool is made, swapped for by somebody, and opens what is hidden', async ({ page }) => {
  const saved = await openStudio(page)
  await tab(page, 'ไอเทม')
  await page.getByRole('button', { name: '+ เพิ่มของ' }).click()
  await page.getByRole('dialog').getByRole('button').filter({ hasText: 'ไฟฉาย' }).first().click()
  await page.getByLabel('ชื่อของ').fill('ไฟฉายจับโกหก')
  await expect(page.getByText(/ยังไม่มีทางได้ของชิ้นนี้/)).toBeVisible()
  await page.getByRole('button', { name: /แสงม่วง/ }).click()
  await page.getByLabel(/^บอกวิธีใช้/).fill('ส่องหน้าคนพูด')
  await shot(page, 'tool')

  await tab(page, 'ฉาก')
  const deals = page.getByRole('region', { name: 'แลก ซื้อ หรือขอของ' })
  await deals.getByRole('button', { name: '+ เพิ่มข้อตกลง' }).click()
  await deals.getByRole('button', { name: 'ผู้เล่นได้อะไร' }).click()
  await choose(page, 'ไฟฉายจับโกหก')
  await deals.getByRole('button', { name: 'ต้องเอาอะไรมาให้' }).click()
  await choose(page, 'แว่นตาใครไม่รู้')
  await deals.getByLabel('พูดอะไรตอนตกลง').fill('เอาไปเลย')
  await shot(page, 'deal')

  await expect
    .poll(() => saved().scenes[0]?.deals?.[0])
    .toMatchObject({
      who: 'film',
      wants: 'specs',
      gives: 'item-1',
      reply: { who: 'film', say: 'เอาไปเลย' },
    })
  expect(saved().items?.at(-1)).toMatchObject({
    name: 'ไฟฉายจับโกหก',
    tool: { kind: 'uv', how: 'ส่องหน้าคนพูด' },
  })
  expect(findStoryProblems(saved())).toEqual([])
})

test('a thing gets a four-digit lock, and a place is closed to visitors', async ({ page }) => {
  const saved = await openStudio(page)
  await page
    .getByRole('region', { name: 'ของในฉาก' })
    .getByRole('button', { name: /จานเค้ก/ })
    .click()
  await page.getByRole('button', { name: 'ใส่รหัส 4 ตัว' }).click()
  const code = page.getByLabel('รหัส 4 ตัว', { exact: true })
  await code.fill('20')
  await code.blur()
  await expect(code).toHaveValue('1234')
  await code.fill('2026')
  await shot(page, 'hidden')
  await expect
    .poll(() => saved().scenes[0]?.things?.find(({ id }) => id === 'cake')?.hidden)
    .toMatchObject({ gives: 'plate-mark', code: '2026' })

  const walk = page.getByRole('region', { name: 'เดินไปมาได้ไหม' })
  await walk.getByRole('button', { name: 'บังคับอยู่ในฉากนี้' }).click()
  await expect.poll(() => saved().map).toMatchObject([{ scene: 'cctv' }])
  await walk.getByRole('button', { name: 'เดินเข้าออกได้อิสระ' }).click()
  await expect.poll(() => saved().map?.length).toBe(2)
  await shot(page, 'walk')
})
