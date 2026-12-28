import { expect, test } from '@playwright/test'
import { CreatedStory } from '../../../packages/contracts/src/index.ts'
import { SOLO_ID as ID, next, serveStory } from './solo-fixture.ts'
import written from './solo-story.json' with { type: 'json' }

const [first, second] = written.scenes
const who = written.cast[0]?.id
/** Pitch dark, one lamp, and a door that takes the key behind the radio. */
const story = CreatedStory.parse({
  ...written,
  helper: who,
  items: [{ id: 'key', name: 'กุญแจสนิม', asset: 'prop.old-key', tool: { kind: 'open' } }],
  scenes: [
    {
      ...first,
      id: 'cellar',
      name: 'ห้องใต้ดิน',
      backdrop: 'backdrop.basement-parking',
      dark: true,
      deals: undefined,
      lines: [{ say: 'ไฟดับพรึ่บ ประตูข้างหลังล็อก' }],
      things: [
        {
          id: 'lamp',
          name: 'โคมไฟ',
          asset: 'prop.desk-lamp',
          x: 36,
          y: 78,
          size: 18,
          turnsOn: { lights: true },
        },
        {
          id: 'radio',
          name: 'วิทยุ',
          asset: 'prop.old-radio',
          x: 50,
          y: 80,
          size: 16,
          note: 'เสียงซ่าแล้วมีคนพูดว่า กุญแจอยู่ในรถเข็น',
          turnsOn: { sound: 'static' },
        },
        {
          id: 'cart',
          name: 'รถเข็นขายลูกชิ้น',
          asset: 'prop.food-cart',
          x: 60,
          y: 88,
          size: 34,
          tip: 'รถเข็นนั่นไม่ใช่ของฉันนะ ลองคุ้ยดูสิ',
          hidden: { gives: 'key' },
        },
        {
          id: 'door',
          name: 'ประตูเหล็ก',
          asset: 'prop.door-metal',
          x: 44,
          y: 72,
          size: 44,
          door: { to: 'way-out', with: 'key', hint: 'ลูกบิดไม่ขยับ รูกุญแจเป็นสนิม' },
        },
      ],
      after: { kind: 'ask', prompt: 'จะออกไปยังไง', options: [] },
    },
    {
      ...second,
      id: 'way-out',
      things: undefined,
      deals: undefined,
      after: { kind: 'go', next: 'finish' },
    },
  ],
  map: undefined,
  oldLies: undefined,
  endings: written.endings.slice(-1),
})

// Says which tap was in the way instead of running out of time.
test.use({ actionTimeout: 6000 })

test('a dark room is lit, searched and left through its locked door', async ({ page }) => {
  await serveStory(page, story)
  await page.goto(`/stories/${ID}/play?lang=th`)
  await page.getByRole('button', { name: 'มองหาทางไปต่อ' }).click()

  const room = page.getByRole('dialog', { name: /ห้องใต้ดิน/ })
  await expect(room.getByText('มืดจนมองไม่เห็นอะไรเลย')).toBeVisible()
  await expect(room.getByRole('button', { name: /ประตูเหล็ก/ })).toHaveCount(0)
  await room.getByRole('button', { name: /โทรถาม/ }).click()
  await expect(room.getByText('ลองดูตรงที่กะพริบอยู่นั่นสิ')).toBeVisible()
  await room.getByRole('button', { name: /เปิด$/ }).click()

  await room.getByRole('button', { name: /ประตูเหล็ก/ }).click()
  await expect(room.getByText('ลูกบิดไม่ขยับ รูกุญแจเป็นสนิม')).toBeVisible()
  await room.getByRole('button', { name: 'กลับไปดูต่อ' }).click()

  await room.locator('[data-look="radio"]').click()
  await expect(room.getByText('กุญแจอยู่ในรถเข็น')).toBeVisible()
  await room.getByRole('button', { name: 'เก็บเข้ากระเป๋า' }).click()
  await expect(room.locator('[data-look="radio"] [data-on]')).toBeVisible()

  await room.locator('[data-look="cart"]').click()
  await room.getByRole('button', { name: 'ดูให้ละเอียดกว่านี้' }).click()
  await room.getByRole('button', { name: 'เก็บเข้ากระเป๋า' }).click()
  await room.getByRole('button', { name: /ประตูเหล็ก/ }).click()
  await room.getByRole('button', { name: 'ไขด้วยกุญแจสนิม' }).click()
  await expect(room).toBeHidden()
  await expect(next(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'มองหาทางไปต่อ' })).toBeHidden()
})
