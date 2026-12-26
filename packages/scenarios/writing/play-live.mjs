// PLAYER_EMAIL=… PLAYER_PASSWORD=… node play-live.mjs <web> <first id> <second id> [seed] : plays part one to an ending, goes on to part two, and checks that its opening belongs to that ending

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const R = new URL('../../..', import.meta.url).pathname.replace(/\/$/, '')
const pw = createRequire(R + '/apps/web/package.json')('@playwright/test')
const [, , B, one, two, seed = '3'] = process.argv,
  OUT = process.env.PICTURES ?? '/tmp/play-live',
  t0 = Date.now()
let luck = Number(seed)
const rnd = (n) => {
  luck = (luck * 1103515245 + 12345) % 2 ** 31
  return Math.floor((luck / 2 ** 31) * n)
}
const say = (...m) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...m)
const play = JSON.parse(readFileSync(`${R}/packages/scenarios/catalog/plays/${two}.json`)),
  openings = (play.th ?? play).follows?.openings ?? play.story?.follows?.openings ?? []
const b = await pw.chromium.launch(),
  c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'th-TH' })
const page = await c.newPage()
page.setDefaultTimeout(25000)
page.setDefaultNavigationTimeout(70000)
page.on('pageerror', (e) => say('PAGE ERROR', e.message))
page.on('response', (r) => {
  if (r.status() >= 400 && r.url().includes('/api/'))
    say('HTTP', r.status(), new URL(r.url()).pathname)
})
const shot = (n) => page.screenshot({ path: `${OUT}/${two}-${n}.png` })
const next = page.getByRole('button', { name: /ต่อไป$/ }),
  answers = page.locator('[data-options] button'),
  send = page.getByRole('button', { name: 'ส่งคำแถ' }),
  done = page.getByRole('button', { name: 'เล่นอีกครั้ง' })
async function run(label, limit = 260) {
  const heard = [],
    begin = page.getByRole('button', { name: /^เริ่มตอนที่/ })
  await page.waitForTimeout(2500)
  if (await begin.isVisible().catch(() => false)) await begin.click()
  for (let i = 0; i < limit; i++) {
    await next.or(answers.first()).or(done).or(send).first().waitFor()
    if (await send.isVisible()) {
      await page.locator('main input, main textarea').first().fill('แมวข้างห้องเปิดเพลงเอง')
      await send.click()
      await page.getByRole('button', { name: 'เปิดม่าน' }).click()
      await page.waitForTimeout(800)
      continue
    }
    if (await done.isVisible()) {
      await page.waitForTimeout(900)
      await shot(label + '-end')
      const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
      say(label, 'END', text.slice(0, 240))
      return { heard, text }
    }
    if (await answers.first().isVisible()) {
      const all = answers.filter({ visible: true })
      await all.nth(rnd(await all.count())).click()
      await page.waitForTimeout(400)
      continue
    }
    if (heard.length < 4) {
      await page.waitForTimeout(1500)
      heard.push((await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 330))
      if (label === 'two') await shot('two-' + heard.length)
    }
    await next.click({ timeout: 4000 }).catch(() => {})
    await page.waitForTimeout(100)
  }
  return { heard, text: '' }
}
try {
  const who = { email: process.env.PLAYER_EMAIL, password: process.env.PLAYER_PASSWORD },
    auth = await c.request.post(`${B}/api/auth/sign-in/email`, {
      headers: { origin: B },
      data: who,
    })
  say('sign in', auth.status())
  await page.goto(`${B}/stories/${two}?lang=th`)
  await page.waitForTimeout(3500)
  await shot('before')
  say('BEFORE', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 260))
  await page.goto(`${B}/stories/${one}/play?lang=th`)
  const first = await run('one')
  const reached = await page.evaluate((k) => localStorage.getItem(k), `ep.solo.v1.${one}`)
  say('reached', String(reached).slice(0, 200))
  await page.goto(`${B}/stories/${two}/play?lang=th`)
  await page.waitForTimeout(2500)
  await shot('two-0')
  say('RECAP', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 300))
  const go = page.getByRole('button', { name: /เริ่ม|เล่นตอน|ไปต่อ/ }).first()
  if (await go.isVisible().catch(() => false)) await go.click()
  const second = await run('two')
  for (const [i, line] of second.heard.entries()) say('line', i + 1, line.slice(0, 260))
  say(
    'known openings',
    openings
      .map(
        (o) =>
          `${o.ending ?? 'else'}: ${(o.lines?.[0]?.say?.th ?? o.lines?.[0]?.say ?? '').slice(0, 40)}`,
      )
      .join(' | '),
  )
} catch (e) {
  say('STOPPED', e.message.split('\n')[0])
  await shot('stopped')
}
await b.close()
