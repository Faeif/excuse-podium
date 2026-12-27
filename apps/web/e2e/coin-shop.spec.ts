import { expect, type Page, test } from '@playwright/test'

const tier = (level: number, minPoints: number, badgeAssetId: string | null) => ({
  level,
  minPoints,
  badgeAssetId,
  rankUpBonusCoins: 20 * level,
  freeCloneGrant: 0,
  maxClonedVoices: 2,
  directorNotesMax: 6,
  activeVoiceNoteCost: 1,
  activeVoiceCloneCost: 50,
  activeCheckinBonusPct: 0,
  activeProAudioTags: false,
})
const pack = (id: string, coins: number, amount: number) => ({
  assetId: `coin.${id.replace('_', '-')}`,
  id,
  coins,
  baseCoins: coins,
  bonusPct: 0,
  liveMinutes: 1,
  amount,
  currency: 'thb',
  mode: 'payment',
  firstTimeOnly: false,
  popular: id === 'legend_149',
  paymentMethods: ['card'],
  available: true,
})
const CATALOG = {
  currency: 'thb',
  costs: { voiceNote: 2 },
  checkin: { dailyCoins: 20, day7BonusCoins: 50 },
  vipTiers: [
    tier(0, 0, null),
    tier(1, 79, 'vip.lv1-bronze'),
    tier(2, 149, 'vip.lv2-silver'),
    tier(3, 299, 'vip.lv3-gold'),
  ],
  packs: [pack('mic_39', 200, 39), pack('smooth_79', 440, 79), pack('legend_149', 950, 149)],
}
const wallet = (level: number, lifetimePoints: number, nextLevelPoints: number | null) => ({
  costs: { voiceNote: 2 },
  wallet: {
    paidBalance: 1240,
    promoBalance: 0,
    totalBalance: 1240,
    liveMinutesRemaining: 10,
    promoExpiresAt: null,
    canClaimDaily: true,
    checkinStreak: 1,
    firstTopupAvailable: false,
    passActiveUntil: null,
    vip: {
      level,
      lifetimePoints,
      nextLevelPoints,
      activeUntil: null,
      isActive: false,
      freeVoiceClonesRemaining: 0,
      canClaimPassDaily: false,
      perks: {
        maxClonedVoices: 2,
        directorNotesMax: 6,
        voiceNoteCost: 2,
        voiceCloneCost: 50,
        checkinBonusPct: 0,
        proAudioTags: false,
      },
    },
  },
})

async function openShop(page: Page) {
  await page.goto('/episodes?lang=en')
  await page.getByRole('button', { name: /coin/i }).first().click()
  return page.getByRole('dialog')
}

async function shoot(page: Page, name: string) {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` })
}

for (const [size, width, height] of [
  ['w', 1440, 900],
  ['p', 390, 844],
] as const) {
  test(`the shop shows the real balance and rank, and keeps pay in reach (${size})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.route('**/api/billing/wallet', (r) => r.fulfill({ json: wallet(2, 229, 299) }))
    await page.route('**/api/billing/catalog*', (r) => r.fulfill({ json: CATALOG }))
    const shop = await openShop(page)
    await expect(shop.getByText('1240')).toBeVisible()
    await expect(shop.getByText('Gold Coins', { exact: true })).toBeVisible()
    await expect(shop.getByText('Play Bonus', { exact: true })).toBeVisible()
    await expect(shop.getByText('AI Trial', { exact: true })).toBeVisible()
    await expect(shop.getByText('229 / 299', { exact: false })).toBeVisible()
    await expect(shop.getByRole('button', { name: /149.*950|950.*149/ }).last()).toBeInViewport({
      ratio: 1,
    })
    await shoot(page, `${size}-m-coin`)
    await shop.getByRole('button', { name: /Lv\.2/ }).click()
    const club = page.getByRole('dialog').last()
    await expect(club.locator('[aria-current="true"]')).toContainText('Lv.2')
    await expect(club.getByRole('listitem').getByRole('img')).toHaveCount(3)
    await shoot(page, `${size}-m-vip`)
  })
}

test('the top rank has no next target', async ({ page }) => {
  await page.route('**/api/billing/wallet', (r) => r.fulfill({ json: wallet(6, 5000, null) }))
  await page.route('**/api/billing/catalog*', (r) => r.fulfill({ json: CATALOG }))
  const shop = await openShop(page)
  await expect(shop.getByText(/5000/)).toBeVisible()
  await expect(shop.getByText(/79 (pts|points)/)).toHaveCount(0)
})

test('a shop that cannot load says so and invents nothing', async ({ page }) => {
  await page.route('**/api/billing/**', (r) => r.fulfill({ status: 503, json: {} }))
  const shop = await openShop(page)
  await expect(shop.getByRole('alert')).toBeVisible()
  await expect(shop.getByText(/Lv\./)).toHaveCount(0)
  await expect(shop.getByRole('tab')).toHaveCount(0)
})
