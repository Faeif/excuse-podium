import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function ageFromIso(bornIso: string): number {
  const [y, m, d] = bornIso.split('-').map(Number)
  if (!y || !m || !d) return 0
  const now = new Date()
  let age = now.getUTCFullYear() - y
  const mm = now.getUTCMonth() + 1
  if (mm < m || (mm === m && now.getUTCDate() < d)) age -= 1
  return age
}

interface WheelColProps {
  values: number[]
  selected: number
  label: (v: number) => string
  ariaLabel: string
  onSelect: (v: number) => void
  onTick?: () => void
}

const ITEM_H = 44

/**
 * Frameless Apple / XChat / Ladder style drum wheel:
 * Floats cleanly on the obsidian canvas with a single shared translucent highlight rail
 * across all three columns (no nested yellow borders or native white selects).
 */
function WheelColumn({ values, selected, label, ariaLabel, onSelect, onTick }: WheelColProps) {
  const ref = useRef<HTMLFieldSetElement>(null)
  const lastIdxRef = useRef(-1)
  const scrollingRef = useRef(false)

  useEffect(() => {
    const idx = values.indexOf(selected)
    if (idx < 0 || !ref.current) return
    const targetTop = idx * ITEM_H
    if (!scrollingRef.current && Math.abs(ref.current.scrollTop - targetTop) > 4) {
      ref.current.scrollTo({ top: targetTop, behavior: 'auto' })
    }
    lastIdxRef.current = idx
  }, [selected, values])

  const selectIndex = (idx: number, smooth: boolean) => {
    const clamped = Math.max(0, Math.min(values.length - 1, idx))
    const val = values[clamped]
    if (val === undefined) return
    if (ref.current) {
      ref.current.scrollTo({ top: clamped * ITEM_H, behavior: smooth ? 'smooth' : 'auto' })
    }
    if (clamped !== lastIdxRef.current) {
      lastIdxRef.current = clamped
      onSelect(val)
      onTick?.()
      navigator.vibrate?.(6)
    }
  }

  const handleScroll = () => {
    if (!ref.current) return
    scrollingRef.current = true
    const idx = Math.max(0, Math.min(values.length - 1, Math.round(ref.current.scrollTop / ITEM_H)))
    if (idx !== lastIdxRef.current) {
      lastIdxRef.current = idx
      const val = values[idx]
      if (val !== undefined) {
        onSelect(val)
        onTick?.()
        navigator.vibrate?.(6)
      }
    }
    window.setTimeout(() => {
      scrollingRef.current = false
    }, 120)
  }

  return (
    <fieldset
      ref={ref}
      aria-label={ariaLabel}
      onScroll={handleScroll}
      onKeyDown={(e) => {
        const cur = values.indexOf(selected)
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          selectIndex(cur + 1, true)
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          selectIndex(cur - 1, true)
        }
      }}
      style={{ paddingBlock: ITEM_H * 2 }}
      className="relative z-10 h-[220px] flex-1 snap-y snap-mandatory overflow-y-auto border-0 px-0 select-none [scrollbar-width:none]"
    >
      {values.map((v, idx) => {
        const active = v === selected
        const dist = Math.abs(idx - values.indexOf(selected))
        return (
          <button
            key={v}
            type="button"
            onClick={() => selectIndex(idx, true)}
            style={{ height: ITEM_H }}
            className={`flex w-full snap-center cursor-pointer items-center justify-center font-sans text-lead tabular-nums transition-all duration-150 ${
              active
                ? 'font-semibold text-cream'
                : dist === 1
                  ? 'font-normal text-cream/45 hover:text-cream/75'
                  : 'font-normal text-cream/20 hover:text-cream/45'
            }`}
          >
            {label(v)}
          </button>
        )
      })}
    </fieldset>
  )
}

export function DobPicker({
  value,
  isTh,
  minAge,
  onChange,
  onTick,
}: {
  value: string
  isTh: boolean
  minAge: number
  onChange: (iso: string) => void
  onTick?: () => void
}) {
  const { t } = useTranslation()
  const monthsText = t('growth.months', { returnObjects: true }) as string[]
  const [yStr, mStr, dStr] = value.split('-')
  const year = Number(yStr) || 2000
  const month = Number(mStr) || 1
  const maxDay = daysInMonth(year, month)
  const day = Math.min(Number(dStr) || 1, maxDay)
  const age = ageFromIso(
    `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  )
  const tooYoung = age < minAge
  const isAdult = age >= 18

  const years = useMemo(() => {
    const cur = new Date().getUTCFullYear()
    const list: number[] = []
    for (let y = cur - 10; y >= cur - 95; y -= 1) list.push(y)
    return list
  }, [])
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => i + 1), [])
  const days = useMemo(() => Array.from({ length: maxDay }, (_, i) => i + 1), [maxDay])

  const emit = (ny: number, nm: number, nd: number) => {
    const clampedDay = Math.min(nd, daysInMonth(ny, nm))
    onChange(
      `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`,
    )
  }

  const monthLabel = (m: number) => monthsText[m - 1] ?? String(m)
  const yearLabel = (y: number) => (isTh ? `${y} (${y + 543})` : String(y))

  return (
    <div className="flex flex-col gap-6 font-sans">
      {/* Large calm selected date readout (XChat style) */}
      <div className="flex flex-col items-center gap-1.5 text-center">
        <p className="text-title font-medium tracking-tight text-cream tabular-nums">
          {String(day).padStart(2, '0')} {monthLabel(month)} {yearLabel(year)}
        </p>
        <p
          className={`text-caption font-medium ${
            tooYoung ? 'text-onair' : isAdult ? 'text-saved/90' : 'text-marquee/90'
          }`}
        >
          {tooYoung
            ? t('growth.dob.tooYoung', { min: minAge })
            : t(isAdult ? 'growth.dob.adultOk' : 'growth.dob.standardOk', { age })}
        </p>
      </div>

      {/* Frameless 3-column drum wheel with one shared subtle highlight bar */}
      <div className="relative mx-auto flex w-full max-w-sm items-center overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 z-0 h-[44px] -translate-y-1/2 rounded-md bg-cream/[0.08]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-16 bg-gradient-to-b from-ink via-ink/80 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-16 bg-gradient-to-t from-ink via-ink/80 to-transparent"
        />
        <WheelColumn
          values={days}
          selected={day}
          label={(v) => String(v).padStart(2, '0')}
          ariaLabel={t('growth.dob.day')}
          onSelect={(v) => emit(year, month, v)}
          {...(onTick && { onTick })}
        />
        <WheelColumn
          values={months}
          selected={month}
          label={monthLabel}
          ariaLabel={t('growth.dob.month')}
          onSelect={(v) => emit(year, v, day)}
          {...(onTick && { onTick })}
        />
        <WheelColumn
          values={years}
          selected={year}
          label={yearLabel}
          ariaLabel={t('growth.dob.year')}
          onSelect={(v) => emit(v, month, day)}
          {...(onTick && { onTick })}
        />
      </div>

      <p className="text-center text-caption text-cream/45">* {t('growth.dob.locked')}</p>
    </div>
  )
}
