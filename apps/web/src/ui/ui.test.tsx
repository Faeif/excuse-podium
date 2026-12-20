import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { Button } from './Button.tsx'
import { Card } from './Card.tsx'
import { clampPercent, Meter } from './Meter.tsx'
import { Modal } from './Modal.tsx'
import { PhoneShell } from './PhoneShell.tsx'
import { Pill } from './Pill.tsx'
import { StageFrame } from './StageFrame.tsx'
import { Sticker } from './Sticker.tsx'
import { Toast } from './Toast.tsx'

describe('UI primitives', () => {
  test('Button defaults to type=button and enforces 44px minimum tap target', () => {
    const html = renderToStaticMarkup(<Button>Go</Button>)
    expect(html).toContain('type="button"')
    expect(html).toContain('min-h-11')
    expect(html).toContain('min-w-11')
    expect(html).toContain('bg-marquee')
  })

  test('Card and Pill apply semantic Sitcom Stage tokens', () => {
    const cardHtml = renderToStaticMarkup(
      <Card tone="cream" shadow="logic">
        body
      </Card>,
    )
    expect(cardHtml).toContain('bg-cream')
    expect(cardHtml).toContain('shadow-offset-logic')
    expect(cardHtml).toContain('rounded-card')

    const pillHtml = renderToStaticMarkup(<Pill tone="onair">LIVE</Pill>)
    expect(pillHtml).toContain('bg-onair')
    expect(pillHtml).toContain('rounded-pill')
  })

  test('Sticker resolves typed AssetId via @ep/assets manifest', () => {
    const html = renderToStaticMarkup(<Sticker id="sticker.mic" size={40} />)
    expect(html).toContain('<img')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('width="40"')
  })

  test('Meter clamps invalid, negative, and overflow values safely', () => {
    expect(clampPercent(-10, 100)).toBe(0)
    expect(clampPercent(150, 100)).toBe(100)
    expect(clampPercent(Number.NaN, 100)).toBe(0)
    expect(clampPercent(5, 0)).toBe(0)
    expect(clampPercent(7.5, 10)).toBe(75)

    const html = renderToStaticMarkup(<Meter value={8.5} max={10} tone="chaos" valueText="8.5" />)
    expect(html).toContain('role="progressbar"')
    expect(html).toContain('aria-valuenow="8.5"')
    expect(html).toContain('width:85%')
  })

  test('Modal renders nothing when closed and dialog semantics when open', () => {
    expect(renderToStaticMarkup(<Modal open={false}>hidden</Modal>)).toBe('')
    const html = renderToStaticMarkup(
      <Modal open title="Notice" onClose={() => {}} closeLabel="Close">
        content
      </Modal>,
    )
    expect(html).toContain('role="dialog"')
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('min-h-11')
  })

  test('Toast switches ARIA role between alert (onair) and status (saved)', () => {
    expect(renderToStaticMarkup(<Toast tone="onair">err</Toast>)).toContain('role="alert"')
    expect(renderToStaticMarkup(<Toast tone="saved">ok</Toast>)).toContain('role="status"')
  })

  test('PhoneShell and StageFrame render responsive containers', () => {
    const phoneHtml = renderToStaticMarkup(
      <PhoneShell header={<span>H</span>} footer={<span>F</span>}>
        <span>M</span>
      </PhoneShell>,
    )
    expect(phoneHtml).toContain('max-w-[390px]')
    expect(phoneHtml).toContain('min-h-[100dvh]')

    const stageHtml = renderToStaticMarkup(<StageFrame>stage</StageFrame>)
    expect(stageHtml).toContain('bg-ink')
  })
})
