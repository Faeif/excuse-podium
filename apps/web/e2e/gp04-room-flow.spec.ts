import { JoinRoomResponse, type RoomPhase } from '@ep/contracts'
import { type BrowserContext, expect, test } from '@playwright/test'
import { getRoomTokenStorageKey } from '../src/features/phone-join/PhoneJoinView.tsx'

test.skip(process.env.GP04_LIVE !== '1', 'requires the local Redis-backed GP04 fixture')
test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  },
})

test('runs the same room on the host and three phones through upload finalization', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000)
  if (!baseURL) throw new Error('missing app origin')
  const { gp04HostCookie, startGp04BrowserFixture } = await import(
    '../../../services/api/tests/gp04BrowserFixture.ts'
  )
  const stop = await startGp04BrowserFixture(Number(process.env.GP04_API_PORT ?? 5204), baseURL)
  const contexts: BrowserContext[] = []
  const context = async (phone = false) => {
    const value = await browser.newContext({
      baseURL,
      ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {}),
    })
    contexts.push(value)
    return value
  }

  try {
    const host = await context()
    await host.addCookies([{ ...gp04HostCookie, url: baseURL }])
    await host.addInitScript(() => {
      const decode = AudioContext.prototype.decodeAudioData
      AudioContext.prototype.decodeAudioData = function (this: AudioContext, input: ArrayBuffer) {
        return decode.call(this, input).catch(() => {
          const fixture = this.createBuffer(1, this.sampleRate, this.sampleRate)
          const samples = fixture.getChannelData(0)
          for (let i = 0; i < samples.length; i++) {
            samples[i] = Math.sin((2 * Math.PI * 440 * i) / this.sampleRate) * 0.1
          }
          return fixture
        })
      }
      const connect = AudioNode.prototype.connect
      AudioNode.prototype.connect = function (
        this: AudioNode,
        target: AudioNode | AudioParam,
        output?: number,
        input?: number,
      ) {
        if (target instanceof AudioDestinationNode && this instanceof GainNode) {
          const analyser = (this.context as AudioContext).createAnalyser()
          connect.call(this, analyser, 0, 0)
          ;(window as Window & { fixtureMeter?: AnalyserNode }).fixtureMeter = analyser
        }
        if (target instanceof AudioNode) return connect.call(this, target, output ?? 0, input ?? 0)
        return Reflect.apply(connect, this, [target, output ?? 0])
      } as typeof AudioNode.prototype.connect
    })
    const headers = { origin: baseURL }
    const created = await host.request.post('/api/rooms', {
      headers,
      data: { stageId: 'classroom-r301' },
    })
    expect(created.status()).toBe(201)
    const { roomCode } = await created.json()
    const path = `/api/rooms/${roomCode}`
    const join = async (
      name: string,
      role: 'defendant' | 'jury',
      microphone: 'allowed' | 'blocked' | 'unused',
    ) => {
      const phone = await context(true)
      if (microphone === 'allowed') await phone.grantPermissions(['microphone'])
      if (microphone === 'blocked') {
        await phone.addInitScript(() => {
          Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
            value: () =>
              Promise.reject(new DOMException('Fixture denies microphone', 'NotAllowedError')),
          })
        })
      }
      const joined = await phone.request.post(`${path}/join`, {
        headers,
        data: { displayName: name, preferredRole: role },
      })
      expect(joined.ok()).toBe(true)
      const { playerToken } = JoinRoomResponse.parse(await joined.json())
      await phone.addInitScript(
        ({ storageKey, token }) => {
          sessionStorage.setItem(storageKey, token)
        },
        { storageKey: getRoomTokenStorageKey(roomCode), token: playerToken },
      )
      const page = await phone.newPage()
      await page.goto(`/j/${roomCode}`)
      return page
    }
    // Seats go by arrival, and the first seat speaks first
    const first = await join('บอสทดสอบ', 'defendant', 'allowed')
    const [second, jury, stage] = await Promise.all([
      join('มายด์ทดสอบ', 'defendant', 'blocked'),
      join('ลูกขุนทดสอบ', 'jury', 'unused'),
      host.newPage(),
    ])
    await stage.goto(`/room/${roomCode}`)
    await expect(stage.getByText('บอสทดสอบ').first()).toBeVisible()
    const outputPeak = () =>
      stage.evaluate(() => {
        const meter = (window as Window & { fixtureMeter?: AnalyserNode }).fixtureMeter
        if (!meter) return -1
        const data = new Float32Array(meter.fftSize)
        meter.getFloatTimeDomainData(data)
        return data.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0)
      })
    await stage.getByRole('button', { name: 'เปิดเสียง' }).click()
    await expect.poll(outputPeak).toBeGreaterThan(0.001)

    // A slow machine can let the timer move on first; naming the phase keeps that from skipping one
    const advanceTo = async (targetPhase: RoomPhase) => {
      const response = await host.request.post(`${path}/phase`, {
        headers,
        data: { kind: 'advance', targetPhase },
      })
      expect([200, 409]).toContain(response.status())
    }
    await advanceTo('EYECATCH')
    await expect(jury.getByRole('button', { name: 'โยนการ์ด' })).toBeVisible({ timeout: 12_000 })
    await jury.getByRole('button', { name: 'โยนการ์ด' }).click()
    await expect(jury.getByText('ส่งการ์ดแล้ว')).toBeVisible()
    await expect(stage.getByRole('progressbar', { name: '1 / 2 ใบ' })).toBeVisible()
    await advanceTo('CHALLENGE')
    const pick = first.getByRole('button', { name: 'เลือกโจทย์นี้' }).first()
    await pick.click({ timeout: 12_000 })
    await expect(stage.getByText('เลือกแล้ว', { exact: true })).toBeVisible()
    await advanceTo('PREP')
    await expect(first.getByRole('button', { name: 'พร้อมแล้ว', exact: true })).toBeVisible()
    await first.getByRole('button', { name: 'พร้อมแล้ว', exact: true }).click()
    await expect(stage.getByText('พร้อมแล้ว 1 / 2 คน', { exact: true })).toBeVisible()
    await second.getByRole('button', { name: 'พร้อมแล้ว', exact: true }).click()

    await expect(stage.getByRole('heading', { name: 'บอสทดสอบ กำลังแก้ตัว' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(stage.getByRole('img', { name: 'ระดับสัญญาณไมค์' })).toBeVisible()
    await expect.poll(outputPeak).toBe(0)
    if (process.env.SHOTS === '1') {
      await stage.screenshot({ path: 'screenshots/gp04-host-live-record.png' })
    }
    await expect(second.getByRole('heading', { name: /คนต่อไปคือคุณ/ })).toBeVisible()
    await first.getByRole('button', { name: 'ส่งคำแก้ตัวเลย!' }).click()
    await expect(stage.getByRole('heading', { name: 'กรรมการกำลังปรึกษากัน…' })).toBeVisible({
      timeout: 25_000,
    })

    await expect(stage.getByRole('heading', { name: 'มายด์ทดสอบ กำลังแก้ตัว' })).toBeVisible({
      timeout: 25_000,
    })
    await expect(first.getByText('คุณพูดไปแล้ว')).toBeVisible()
    await second.getByRole('button', { name: 'พิมพ์ข้ออ้างแทน' }).click()
    await second.getByRole('textbox').fill('ขออธิบายเหตุการณ์ทดสอบ')
    await second.getByRole('button', { name: 'ส่งคำแก้ตัวเลย!' }).click()
    await expect(stage.getByRole('heading', { name: 'กรรมการกำลังปรึกษากัน…' })).toBeVisible({
      timeout: 10_000,
    })
    await expect(stage.getByText('ขออธิบายเหตุการณ์ทดสอบ')).toHaveCount(0)
  } finally {
    await Promise.all(contexts.map((value) => value.close()))
    await stop()
  }
})
