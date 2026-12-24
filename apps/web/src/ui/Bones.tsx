import type { ReactNode } from 'react'

/** One grey stand-in, as large as what is coming. */
export function Bone({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block animate-bone rounded-md bg-cream/12 motion-reduce:animate-bone-still ${className}`}
    />
  )
}

/** The shape of something on its way. It comes up late, so a quick answer does not flicker. */
export function Bones({
  label,
  className = '',
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <div role="status" data-bones className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

const some = (count: number) => Array.from({ length: count }, (_, index) => index)

export const PosterBone = () => (
  <span className="flex flex-col gap-2">
    <Bone className="aspect-[3/4] rounded-card" />
    <Bone className="h-4 w-11/12" />
    <Bone className="h-3 w-2/3" />
  </span>
)

/** Posters in the same grid as the real ones. */
export function PosterBones({
  label,
  count,
  className,
}: {
  label: string
  count: number
  className: string
}) {
  return (
    <Bones label={label} className={className}>
      {some(count).map((index) => (
        <PosterBone key={index} />
      ))}
    </Bones>
  )
}

/** Rows with a picture on the left. */
export function RowBones({
  label,
  count,
  className = 'flex flex-col gap-3',
}: {
  label: string
  count: number
  className?: string
}) {
  return (
    <Bones label={label} className={className}>
      {some(count).map((index) => (
        <span key={index} className="flex gap-3 rounded-card border-2 border-cream/10 p-3">
          <Bone className="aspect-square w-24 shrink-0" />
          <span className="flex flex-1 flex-col gap-3 py-1">
            <Bone className="h-5 w-2/3" />
            <Bone className="h-3 w-1/3" />
            <Bone className="mt-auto h-9 w-28 rounded-pill" />
          </span>
        </span>
      ))}
    </Bones>
  )
}

/** A big picture with words on it, and a few lines below. */
export function HeroBones({ label }: { label: string }) {
  return (
    <Bones label={label} className="flex flex-col gap-8">
      <Bone className="h-[26rem] rounded-card" />
      <span className="grid gap-4 md:grid-cols-3">
        {some(3).map((index) => (
          <Bone key={index} className="h-32 rounded-card" />
        ))}
      </span>
    </Bones>
  )
}
