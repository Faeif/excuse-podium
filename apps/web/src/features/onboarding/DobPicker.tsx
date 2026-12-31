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

function WheelColumn({ values, selected, label, ariaLabel, onSelect, onTick }: WheelColProps) {
  const ref = useRef<HTMLFieldSetElement>(null)
  const itemH = 38
  const lastIdxRef = useRef(-1)

  useEffect(() => {
    const idx = values.indexOf(selected)
    if (idx < 0 || !ref.current) return
    const targetTop = idx * itemH
    if (Math.abs(ref.current.scrollTop - targetTop) > 4) {
      ref.current.scrollTo({ top: targetTop, behavior: 'auto' })
    }
    lastIdxRef.current = idx
  }, [selected, values])

  const handleScroll = () => {
    if (!ref.current) return
    const idx = Math.max(0, Math.min(values.length - 1, Math.round(ref.current.scrollTop / itemH)))
    if (idx !== lastIdxRef.current) {
      lastIdxRef.current = idx
      const val = values[idx]
      if (val !== undefined) {
        onSelect(val)
        onTick?.()
        navigator.vibrate?.(6)
      }
    }
  }

  return (
    <div className="relative h-28 flex-1 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1 top-1/2 z-10 h-10 -translate-y-1/2 rounded-lg border border-marquee/50 bg-marquee/8"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-9 bg-gradient-to-b from-ink-soft to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-9 bg-gradient-to-t from-ink-soft to-transparent"
      />
      <fieldset
        ref={ref}
        aria-label={ariaLabel}
        onScroll={handleScroll}
        style={{ paddingBlock: 38 }}
        className="h-full snap-y snap-mandatory overflow-y-auto border-0 px-0 [scrollbar-width:none]"
      >
        {values.map((v) => {
          const active = v === selected
          return (
            <button
              key={v}
              type="button"
              onClick={() => onSelect(v)}
              style={{ height: itemH }}
              className={`flex w-full snap-center cursor-pointer items-center justify-center font-mono text-small transition-all ${
                active ? 'scale-105 font-black text-cream' : 'text-cream-dim/45'
              }`}
            >
              {label(v)}
            </button>
          )
        })}
      </fieldset>
    </div>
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
    <div className="flex flex-col gap-2.5">
      <div className="hidden grid-cols-3 gap-2 sm:grid">
        <select
          aria-label={t('growth.dob.day')}
          value={day}
          onChange={(e) => {
            emit(year, month, Number(e.target.value))
            onTick?.()
          }}
          className="min-h-11 rounded-xl border border-cream/20 bg-ink-soft px-3 font-mono text-small text-cream focus-visible:border-marquee focus-visible:outline-none"
        >
          {days.map((d) => (
            <option key={d} value={d}>
              {String(d).padStart(2, '0')}
            </option>
          ))}
        </select>
        <select
          aria-label={t('growth.dob.month')}
          value={month}
          onChange={(e) => {
            emit(year, Number(e.target.value), day)
            onTick?.()
          }}
          className="min-h-11 rounded-xl border border-cream/20 bg-ink-soft px-3 font-display text-small text-cream focus-visible:border-marquee focus-visible:outline-none"
        >
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
        <select
          aria-label={t('growth.dob.year')}
          value={year}
          onChange={(e) => {
            emit(Number(e.target.value), month, day)
            onTick?.()
          }}
          className="min-h-11 rounded-xl border border-cream/20 bg-ink-soft px-3 font-mono text-small text-cream focus-visible:border-marquee focus-visible:outline-none"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {yearLabel(y)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex gap-1 rounded-2xl border border-cream/15 bg-ink-soft px-2 py-1 sm:hidden">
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

      <div className="flex flex-wrap items-center justify-between gap-2 text-caption">
        <span
          className={`font-display font-bold ${
            tooYoung ? 'text-onair' : isAdult ? 'text-saved' : 'text-marquee'
          }`}
        >
          {tooYoung
            ? t('growth.dob.tooYoung', { min: minAge })
            : t(isAdult ? 'growth.dob.adultOk' : 'growth.dob.standardOk', { age })}
        </span>
        <span className="text-micro text-cream-dim">{t('growth.dob.locked')}</span>
      </div>
    </div>
  )
}
