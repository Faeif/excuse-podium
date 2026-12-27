import { randomUUID } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { RoomCode, RoomSnapshot } from '@ep/contracts'
import { expect, test } from '@playwright/test'
import detail from '../../../packages/scenarios/stages/rooftop-mookata/en.json' with {
  type: 'json',
}
import spec from '../../../packages/scenarios/stages/rooftop-mookata/stage.json' with {
  type: 'json',
}

const OFFICIAL_STAGE_COUNT = readdirSync(
  new URL('../../../packages/scenarios/stages', import.meta.url),
  { withFileTypes: true },
).filter((entry) => entry.isDirectory()).length

test('catalog and setup use the real pack and configured modes', async ({ page }) => {
  await page.route('**/api/config', (route) =>
    route.fulfill({
      json: { flags: { playModes: ['party', 'solo'], liveMode: 'off', createMode: 'off' } },
    }),
  )
  await page.goto('/episodes?lang=en')
  const cards = page.locator('a[href^="/episodes/"]:not([href="/episodes/mine"])')
  await expect(cards).toHaveCount(OFFICIAL_STAGE_COUNT)
  await cards.filter({ hasText: detail.title }).click()
  await expect(page.getByText(detail.cast.guy.name, { exact: false }).first()).toBeVisible()
  await expect(page.getByText(`${spec.situations.length} situations`)).toBeVisible()
  await page.getByRole('button', { name: /Host Party/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: /Solo|Online/ })).toHaveCount(0)
  let submissions = 0
  await page.route('**/api/rooms', async (route) => {
    submissions++
    expect(route.request().postDataJSON()).toEqual({
      stageId: spec.id,
      locale: 'en',
      mode: 'party',
      turnOrder: 'oneByOne',
    })
    await route.fulfill({ status: 429, json: { error: 'RATE_LIMITED' } })
  })
  await dialog.getByRole('button', { name: /Open the room/ }).evaluate((button) => {
    ;(button as HTMLButtonElement).click()
    ;(button as HTMLButtonElement).click()
  })
  await expect(dialog.getByRole('alert')).toContainText('Please wait')
  expect(submissions).toBe(1)
})

test('email host signs in and opens the lobby returned by the real API', async ({
  page,
  request,
  baseURL,
}) => {
  test.skip(
    process.env.GP03_LIVE !== '1',
    'requires local Better Auth, migrated Postgres and Redis',
  )
  if (!baseURL || !['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname))
    throw new Error('Local test origin required')
  const email = `gp03-${randomUUID()}@example.test`
  const password = randomUUID()
  const account = await request.post('/api/auth/sign-up/email', {
    headers: { origin: baseURL },
    data: { name: 'GP03', email, password },
  })
  expect(account.ok()).toBe(true)
  await page.goto('/?lang=en')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/episodes$/)
  const cards = page.locator('a[href^="/episodes/"]:not([href="/episodes/mine"])')
  await expect(cards).toHaveCount(OFFICIAL_STAGE_COUNT)
  await cards.filter({ hasText: detail.title }).click()
  await page.getByRole('button', { name: /Host Party/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: /Solo|Online/ })).toHaveCount(0)
  const response = page.waitForResponse(
    (res) => new URL(res.url()).pathname === '/api/rooms' && res.request().method() === 'POST',
  )
  await dialog.getByRole('button', { name: /Open the room/ }).click()
  const created = await response
  expect(created.status()).toBe(201)
  const data = await created.json()
  const code = RoomCode.parse(data.roomCode)
  expect(RoomSnapshot.parse(data.snapshot)).toMatchObject({
    code,
    stageId: spec.id,
    locale: 'en',
    mode: 'party',
    phase: 'LOBBY',
  })
  await expect(page).toHaveURL(new URL(`/room/${code}`, baseURL).href)
  await expect(page.getByText(code, { exact: false }).first()).toBeVisible()
})
