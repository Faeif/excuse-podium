import { expect, type Page, test } from '@playwright/test'
import { SoloAsideRequest, SoloGroupRequest } from '../../../packages/contracts/src/index.ts'
import { answers, SOLO_ID as ID, readUntilAnswer, serveSolo } from './solo-fixture.ts'

/** Stands in for the cast: they bet against the player, and agree to anything whispered to them. */
async function serveCast(page: Page) {
  await page.route('**/api/solo/*/group', (route) => {
    const { members } = SoloGroupRequest.parse(route.request().postDataJSON())
    const [who = ''] = members
    return route.fulfill({
      json: {
        messages: [{ who, text: 'ไม่รอดหรอก พนันด้วยไข่ต้มหนึ่งใบ' }],
        bets: Object.fromEntries(members.map((id) => [id, false])),
      },
    })
  })
  await page.route('**/api/solo/*/aside', (route) => {
    const { to, state } = SoloAsideRequest.parse(route.request().postDataJSON())
    const pact = {
      who: to,
      at: state.nodeId,
      asked: 'ช่วยยืนยันให้หน่อย',
      keeps: true,
      line: 'ข้าเห็นกับตา เรื่องนี้จริงทุกคำ',
    }
    return route.fulfill({ json: { say: 'ได้ แต่ครั้งเดียวนะ', pact } })
  })
}

test('the words of the player hang in the air until somebody answers', async ({ page }) => {
  let answer = () => {}
  const thinking = new Promise<void>((resolve) => {
    answer = resolve
  })
  await serveSolo(page, ID, async () => {
    await thinking
    return null
  })
  await serveCast(page)
  await page.goto(`/stories/${ID}/play?lang=th`)
  await readUntilAnswer(page)
  await page.getByRole('textbox').fill('มังกรคาบการบ้านไปแล้ว')
  await page.getByRole('button', { name: 'แถเลย', exact: true }).click()
  const words = page.locator('[data-flying]')
  await expect(words).toContainText('มังกรคาบการบ้านไปแล้ว')
  await expect(words).toBeInViewport({ ratio: 1 })
  answer()
  await expect(words).toBeHidden()
})

test('somebody nearby is asked to back the player up', async ({ page }) => {
  await serveSolo(page)
  await serveCast(page)
  await page.goto(`/stories/${ID}/play?lang=th`)
  await readUntilAnswer(page)
  const ask = page.getByRole('button', { name: /เป็นพยาน/ }).first()
  for (let turn = 0; turn < 6 && !(await ask.isVisible()); turn++) {
    await answers(page).first().click()
    await readUntilAnswer(page)
  }
  await expect(ask).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await ask.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('ช่วยบอกว่าเราอยู่ด้วยกัน')
  await dialog.getByRole('button', { name: 'กระซิบ', exact: true }).click()
  await expect(dialog.getByText('ได้ แต่ครั้งเดียวนะ')).toBeVisible()
  await dialog.getByRole('button', { name: 'กลับไปตอบ' }).click()
  await expect(page.getByText(/รับเรื่องไว้แล้ว/)).toBeVisible()
})
