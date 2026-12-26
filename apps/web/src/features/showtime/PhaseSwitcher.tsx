import { FAKE_PHASE_ORDER, type FakeDisplayPhase } from '../../lib/fakeRoom.ts'

/** Jumps between the parts of a pretend round. Only there while developing, with ?fake=1. */
export function PhaseSwitcher({
  label,
  phase,
  onPick,
}: {
  label: string
  phase: FakeDisplayPhase
  onPick: (phase: FakeDisplayPhase) => void
}) {
  return (
    <select
      aria-label={label}
      title={label}
      value={phase}
      onChange={(event) => onPick(event.target.value as FakeDisplayPhase)}
      className="fixed bottom-2 left-2 z-40 cursor-pointer rounded-pill border-2 border-dashed border-cream/40 bg-ink/80 px-3 py-1.5 font-display text-caption font-bold text-cream-dim opacity-60 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-3 focus-visible:outline-cream"
    >
      {FAKE_PHASE_ORDER.map((one) => (
        <option key={one} value={one}>
          {one}
        </option>
      ))}
    </select>
  )
}
