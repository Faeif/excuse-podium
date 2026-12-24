import type { PlanView } from '@ep/contracts'
import { expect, type Page, test } from '@playwright/test'

const SESSION = {
  user: { id: 'u1', name: 'Mint', email: 'mint@example.com' },
  session: { id: 's', userId: 'u1' },
}
const PLANS = {
  free: { stories: 3, pictures: 20, moves: 10, connectorEdits: 100, styles: 0 },
  member: { stories: 20, pictures: 200, moves: 100, connectorEdits: 1000, styles: 0 },
  creator: { stories: null, pictures: 2000, moves: 1000, connectorEdits: null, styles: 4 },
}
const FREE: PlanView = {
  plan: 'free',
  until: null,
  stories: { used: 3, limit: 3 },
  edits: { used: 12, limit: 100 },
  plans: PLANS,
  history: [
    { id: 'a', at: '2026-12-24T03:00:00.000Z', kind: 'story-ai', coins: -8 },
    { id: 'b', at: '2026-12-23T03:00:00.000Z', kind: 'topup', coins: 950 },
  ],
}
const MEMBER: PlanView = {
  ...FREE,
  plan: 'member',
  until: '2027-01-24T03:00:00.000Z',
  stories: { used: 3, limit: 20 },
  edits: { used: 12, limit: 1000 },
}
const WALLET = {
  paidBalance: 942,
  promoBalance: 100,
  totalBalance: 1042,
  aiTrialBalance: 12,
  liveMinutesRemaining: 104,
  promoExpiresAt: null,
  canClaimDaily: false,
  checkinStreak: 1,
  firstTopupAvailable: true,
  passActiveUntil: null,
}
const CARD = {
  id: 'pass_99',
  coins: 300,
  baseCoins: 300,
  bonusPct: 150,
  liveMinutes: 75,
  amount: 99,
  currency: 'thb',
  dailyBonusCoins: 15,
  mode: 'subscription',
  firstTimeOnly: false,
  popular: false,
  paymentMethods: ['card'],
  available: true,
}

const CREATOR = { ...CARD, id: 'creator_299', coins: 1000, amount: 299, dailyBonusCoins: 0 }

async function signedIn(page: Page, plan: PlanView) {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: SESSION }))
  await page.route('**/api/plan', (route) => route.fulfill({ json: plan }))
  await page.route('**/api/billing/wallet', (route) =>
    route.fulfill({ json: { wallet: WALLET, costs: { voiceNote: 2 } } }),
  )
  await page.route('**/api/billing/catalog*', (route) =>
    route.fulfill({
      json: {
        currency: 'thb',
        costs: { voiceNote: 2 },
        checkin: { dailyCoins: 10, day7BonusCoins: 50 },
        packs: [CARD, CREATOR],
      },
    }),
  )
}

async function look(page: Page, name: string) {
  const tooWide = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(tooWide).toBeLessThanOrEqual(0)
  const folder = process.env.SHOT_DIR
  if (folder) await page.screenshot({ path: `${folder}/${name}.png`, fullPage: true })
}

test('what is left is shown, and joining goes to the payment page', async ({ page }, {
  project,
}) => {
  await signedIn(page, FREE)
  let ordered: unknown
  await page.route('**/api/billing/checkout', (route) => {
    ordered = route.request().postDataJSON()
    const { origin } = new URL(page.url())
    return route.fulfill({ json: { checkoutUrl: `${origin}/settings?tab=about` } })
  })
  await page.goto('/settings')
  await page.getByRole('link', { name: 'แพ็กเกจและเหรียญ' }).click()

  await expect(page.getByRole('progressbar', { name: 'เรื่องที่เก็บไว้' })).toHaveAttribute(
    'aria-valuemax',
    '3',
  )
  await expect(page.getByText('942')).toBeVisible()
  await expect(page.getByText('+950')).toBeVisible()
  await expect(page.getByRole('button', { name: 'จัดการแพ็กเกจ' })).toHaveCount(0)
  await look(page, `plan-free-${project.name}`)

  await page.getByRole('button', { name: /^สมัคร\D*99/ }).click()
  await expect(page).toHaveURL(/tab=about/)
  expect(ordered).toMatchObject({
    packId: 'pass_99',
    locale: 'th',
    returnPath: '/settings?tab=plan',
  })
})

test('a member can go and cancel, and is told when there is nothing to cancel', async ({ page }, {
  project,
}) => {
  await signedIn(page, MEMBER)
  let hasMembership = false
  await page.route('**/api/billing/membership', (route) => {
    const { origin } = new URL(page.url())
    return hasMembership
      ? route.fulfill({ json: { url: `${origin}/settings?tab=about` } })
      : route.fulfill({ status: 404, json: {} })
  })
  await page.goto('/settings?tab=plan')
  await expect(page.getByText(/ใช้ได้ถึง/)).toBeVisible()
  await expect(page.getByRole('button', { name: /^สมัคร/ })).toHaveText(/299/)
  await expect(page.getByText('บัตรเดิมหยุดตัดเงินทันที')).toBeVisible()
  await look(page, `plan-member-${project.name}`)

  await page.getByRole('button', { name: 'จัดการแพ็กเกจ' }).click()
  await expect(page.getByText('ไม่พบบัตรรายเดือน')).toBeVisible()
  hasMembership = true
  await page.getByRole('button', { name: 'จัดการแพ็กเกจ' }).click()
  await expect(page).toHaveURL(/tab=about/)
})

test('a creator sees that nothing runs out, and is offered nothing more', async ({ page }, {
  project,
}) => {
  await signedIn(page, {
    ...MEMBER,
    plan: 'creator',
    stories: { used: 41, limit: null },
    edits: { used: 1200, limit: null },
  })
  await page.goto('/settings?tab=plan')
  await expect(page.getByText('ใช้ไป 41 · ไม่จำกัด')).toBeVisible()
  await expect(page.getByRole('button', { name: /^สมัคร/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'จัดการแพ็กเกจ' })).toBeVisible()
  await look(page, `plan-creator-${project.name}`)
})
