import { expect, test } from '@playwright/test'

test.describe('GP-05 Jury Phone full flow', () => {
  test('2 Jury phone contexts complete Card Throw -> Predict -> Vote + React + Snipe -> Runoff -> Result -> Closed', async ({
    browser,
  }) => {
    const contextA = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const contextB = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const pageA = await contextA.newPage()
    const pageB = await contextB.newPage()

    // 1. Both jurors open SABOTAGE (Card Throw)
    await Promise.all([
      pageA.goto('/j/R327?fake=1&phase=SABOTAGE&role=jury'),
      pageB.goto('/j/R327?fake=1&phase=SABOTAGE&role=jury'),
    ])
    await expect(pageA.getByRole('button', { name: /โยนการ์ด/ })).toBeVisible()
    await expect(pageB.getByRole('button', { name: /โยนการ์ด/ })).toBeVisible()

    // 2. PREP -> Predict winner & lock
    await pageA.getByLabel(/ตัวสลับช่วงเวลา|Phase Switcher/).selectOption('PREP')
    await pageB.getByLabel(/ตัวสลับช่วงเวลา|Phase Switcher/).selectOption('PREP')
    await expect(pageA.getByRole('heading', { name: /คิดว่าใครจะรอด/ })).toBeVisible()
    const lockBtnA = pageA.getByRole('button', { name: /ยืนยันคำทาย/ })
    const boxA = await lockBtnA.boundingBox()
    expect(boxA?.height ?? 0).toBeGreaterThanOrEqual(44)
    await expect(lockBtnA).toBeDisabled()
    await pageA.getByRole('button', { name: /บอส/ }).click()
    await lockBtnA.click()
    await expect(pageA.getByText(/ทายแล้ว:/)).toBeVisible()

    // Juror B predicts second defendant
    await pageB.getByRole('button', { name: /มายด์/ }).click()
    await pageB.getByRole('button', { name: /ยืนยันคำทาย/ }).click()
    await expect(pageB.getByText(/ทายแล้ว:/)).toBeVisible()

    // 3. SHOWTIME -> Vote (CAP! / SAVED!) + Reaction Spam + Snipe Toast
    await pageA.getByLabel(/ตัวสลับช่วงเวลา|Phase Switcher/).selectOption('SHOWTIME')
    await pageB.getByLabel(/ตัวสลับช่วงเวลา|Phase Switcher/).selectOption('SHOWTIME')

    const capBtnA = pageA.getByRole('button', { name: /CAP!\s*แถไม่เนียน/ })
    const savedBtnB = pageB.getByRole('button', { name: /SAVED!\s*รอดหวุดหวิด/ })
    expect((await capBtnA.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
    expect((await savedBtnB.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)

    await capBtnA.click()
    await savedBtnB.click()
    await expect(pageA.getByText(/คุณโหวต CAP! แล้ว/)).toBeVisible()
    await expect(pageB.getByText(/คุณโหวต SAVED! แล้ว/)).toBeVisible()

    // Reaction spam buttons
    const fireBtn = pageA.getByRole('button', { name: 'เดือด!' })
    await fireBtn.click()
    await fireBtn.click()
    await expect(pageA.getByText(/ส่งไปแล้ว 2 ครั้ง/)).toBeVisible()

    // Snipe bonus toast simulation in preview mode
    await pageA.getByRole('button', { name: /ลองจำลองดักคำโดน/ }).click()
    await expect(pageA.getByText(/ดักคำสำเร็จ! \+200/)).toBeVisible()

    // No horizontal overflow at 390px
    const overflowA = await pageA.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(overflowA).toBe(false)

    // 4. RUNOFF -> Tie-break vote
    await pageA.getByLabel(/ตัวสลับช่วงเวลา|Phase Switcher/).selectOption('RUNOFF')
    await expect(pageA.getByRole('heading', { name: /โหวตชี้ขาด/ })).toBeVisible()
    await pageA.getByRole('button', { name: /เชียร์ บอส/ }).click()
    await expect(pageA.getByText(/โหวตชี้ขาดให้ บอส แล้ว/)).toBeVisible()

    // 5. RESULTS -> My Result Jury
    await pageA.getByLabel(/ตัวสลับช่วงเวลา|Phase Switcher/).selectOption('RESULTS')
    await expect(pageA.getByRole('heading', { name: /จบเกมแล้ว/ })).toBeVisible()
    await expect(pageA.getByText(/โบนัสรวม \+800/)).toBeVisible()
    await expect(pageA.getByText(/โบนัสอันดับ 1/)).toBeVisible()

    // 6. CLOSED -> Room Closed
    await pageA.getByLabel(/ตัวสลับช่วงเวลา|Phase Switcher/).selectOption('CLOSED')
    await expect(pageA.getByRole('heading', { name: /ห้องนี้ปิดแล้ว/ })).toBeVisible()

    await contextA.close()
    await contextB.close()
  })
})
