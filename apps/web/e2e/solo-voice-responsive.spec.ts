import { expect, type Page, test } from '@playwright/test'
import { answers, next, readUntilAnswer, SOLO_ID, SOLO_STORY, serveSolo } from './solo-fixture.ts'

test.use({
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
})

const word = SOLO_STORY.words.must[0] ?? ''
const SPOKEN = `ข้าน้อยขอสาบานว่าเป็นเรื่องของ${word}ล้วนๆ`
const EAR = 'wss://ear.example.test/listen'

/** A stand-in for the speech service: hears SPOKEN as soon as sound arrives. */
async function serveMic(page: Page, heard: string) {
  await page.route('**/api/solo/*/mic', (route) =>
    route.fulfill({
      json: {
        tempApiKey: 'temp:test',
        speakSeconds: 15,
        pauseMs: 700,
        sttConfig: { websocketUrl: EAR, model: 'stt-rt-v6' },
      },
    }),
  )
  await page.routeWebSocket(EAR, (socket) => {
    const say = (isFinal: boolean, finished: boolean) =>
      socket.send(
        JSON.stringify({ tokens: heard ? [{ text: heard, is_final: isFinal }] : [], finished }),
      )
    let started = false
    socket.onMessage((message) => {
      if (message === '') return say(true, true)
      if (typeof message === 'string' || started) return
      started = true
      say(false, false)
    })
  })
}

async function openStory(page: Page) {
  await page.goto(`/stories/${SOLO_ID}/play?lang=th`)
  await readUntilAnswer(page)
}

test('speaking sends itself once the player stops talking', async ({ page }) => {
  await serveSolo(page)
  await serveMic(page, SPOKEN)
  await openStory(page)
  const speak = page.getByRole('button', { name: 'พูดเลย' })
  const send = page.getByRole('button', { name: 'แถเลย', exact: true })
  expect((await speak.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await expect(send).toBeVisible()
  expect((await send.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await speak.click()
  await expect(page.getByRole('textbox')).toHaveValue(SPOKEN)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await expect(page.getByText(/^เชื่อแล้ว!/)).toBeVisible()
  await expect(page.locator('[data-line]')).toContainText(SPOKEN)
})

test('an undecided character asks back and the microphone opens by itself', async ({ page }) => {
  await serveSolo(page, SOLO_ID, async () => ({ sway: 1, line: 'แล้วม้าไปไหนล่ะ', leansTo: null }))
  await serveMic(page, SPOKEN.replace(word, ''))
  await openStory(page)
  await page.getByRole('button', { name: 'พูดเลย' }).click()
  await expect(page.locator('[data-line]')).toContainText('แล้วม้าไปไหนล่ะ')
  await expect(page.getByText('พูดได้อีก 2 ครั้ง')).toBeVisible()
  await expect(page.getByText('ครั้งสุดท้ายแล้ว!')).toBeVisible()
  await expect(page.getByText(/^เชื่อแล้ว!/)).toBeVisible()
})

test('silence is called out and typing still works', async ({ page }) => {
  await serveSolo(page)
  await serveMic(page, '')
  await openStory(page)
  await page.getByRole('button', { name: 'พูดเลย' }).click()
  await page.getByRole('button', { name: /^พูดจบแล้ว/ }).click()
  await expect(page.getByRole('alert')).toContainText('ไม่ได้ยินเสียง')
  await page.getByRole('textbox').fill(SPOKEN)
  await page.getByRole('button', { name: 'แถเลย', exact: true }).click()
  await expect(page.getByText(/^เชื่อแล้ว!/)).toBeVisible()
})

test('a microphone that will not open leaves typing ready', async ({ page }) => {
  await serveSolo(page)
  await page.route('**/api/solo/*/mic', (route) => route.fulfill({ status: 429 }))
  await openStory(page)
  await page.getByRole('button', { name: 'พูดเลย' }).click()
  await expect(page.getByRole('alert')).toContainText('พิมพ์แทนได้เลย')
  await expect(page.getByRole('textbox')).toBeEditable()
})

test('leaving in the middle of speaking switches the microphone off', async ({ page }) => {
  await page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      const stream = await open(wanted)
      Object.assign(window, { lastStream: stream })
      return stream
    }
  })
  await serveSolo(page)
  // Hears nothing: heard words send themselves after a pause, before a slow computer can leave.
  await serveMic(page, '')
  await openStory(page)
  await page.getByRole('button', { name: 'พูดเลย' }).click()
  await expect(page.getByRole('button', { name: /^พูดจบแล้ว/ })).toBeVisible()
  await answers(page).first().click()
  await expect(next(page)).toBeVisible()
  const states = await page.evaluate(() =>
    (window as unknown as { lastStream: MediaStream }).lastStream
      .getTracks()
      .map(({ readyState }) => readyState),
  )
  expect(states).toEqual(['ended'])
})
