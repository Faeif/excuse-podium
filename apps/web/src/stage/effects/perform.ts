import type { StageCut, StageEffectId, StageShot } from '@ep/contracts'

export interface StageParts {
  /** The picture of the place and the things in it, moved by shots. */
  picture: HTMLElement
  /** Whatever the camera looks at: the place and the characters, in separate layers. */
  views: readonly HTMLElement[]
  actor: HTMLElement | null
  /** Everything that comes and goes over the stage is put in here. */
  front: HTMLElement
}

export interface Performance {
  parts: StageParts
  /** 1 is as designed; the player can ask for less. */
  strength: number
  animate: (
    el: Element,
    frames: Keyframe[],
    ms: number,
    options?: KeyframeAnimationOptions,
  ) => Animation
  words: CrowdWords
}

/** What the crowd inside the story writes. */
export interface CrowdWords {
  label: string
  comments: readonly string[]
  laughs: readonly string[]
}

type Perform = (stage: Performance) => void

function put({ parts }: Performance, className: string, text = ''): HTMLElement {
  const el = document.createElement('span')
  el.className = `absolute ${className}`
  el.textContent = text
  parts.front.append(el)
  return el
}

/** Where the speaker's head is, in percent of the stage: whoever speaks stands in the middle. */
function headOf({ parts: { actor, front } }: Performance) {
  const stage = front.getBoundingClientRect()
  const box = (actor ?? front).getBoundingClientRect()
  const y = ((box.top + box.height * 0.18 - stage.top) / stage.height) * 100
  return { x: 50, y: Math.min(60, Math.max(14, y)) }
}

const MARK =
  'font-display font-black leading-none [paint-order:stroke_fill] [-webkit-text-stroke:6px_var(--color-ink)]'

function rise(stage: Performance, el: HTMLElement, ms: number, delay = 0, sway = 0) {
  const { animate, strength } = stage
  const up = 60 + 70 * strength
  animate(
    el,
    [
      { opacity: 0, transform: 'scale(.3)' },
      { opacity: 1, transform: `translate(${sway}px, -14px) scale(1.15)`, offset: 0.18 },
      { opacity: 1, transform: `translate(${-sway}px, ${-up / 2}px)`, offset: 0.65 },
      { opacity: 0, transform: `translate(${sway}px, ${-up}px) scale(.9)` },
    ],
    ms,
    { delay, fill: 'both' },
  )
}

/** Marks that float up from the speaker's head, fanned out so that they never form a neat row. */
function float(stage: Performance, texts: readonly string[], count: number, className: string) {
  const head = headOf(stage)
  for (let i = 0; i < count; i++) {
    const el = put(stage, `${MARK} ${className}`, texts[i % texts.length])
    el.style.left = `${head.x - 16 + ((i * 37) % 32)}%`
    el.style.top = `${head.y + 4 + ((i * 13) % 16)}%`
    rise(stage, el, 1300 + (i % 4) * 160, i * 110, 6 + (i % 3) * 5)
  }
}

/** Moves every view about the same point of the screen, so place and people stay together. */
function camera(stage: Performance, frames: Keyframe[], ms: number, at?: { x: number; y: number }) {
  const { parts, animate } = stage
  const box = parts.front.getBoundingClientRect()
  const point = at ?? { x: 50, y: 45 }
  for (const view of parts.views) {
    const own = view.getBoundingClientRect()
    const x = box.left + (box.width * point.x) / 100 - own.left
    const y = box.top + (box.height * point.y) / 100 - own.top
    animate(
      view,
      frames.map((f) => ({ ...f, transformOrigin: `${x}px ${y}px` })),
      ms,
    )
  }
}

function zoom(stage: Performance, by: number, ms: number) {
  const scale = 1 + by * stage.strength
  camera(
    stage,
    [
      { transform: 'none' },
      { transform: `scale(${scale})`, offset: 0.25 },
      { transform: `scale(${scale * 1.03})`, offset: 0.8 },
      { transform: 'none' },
    ],
    ms,
    headOf(stage),
  )
}

const actor = (
  stage: Performance,
  frames: Keyframe[],
  ms: number,
  more?: KeyframeAnimationOptions,
) => {
  if (stage.parts.actor) stage.animate(stage.parts.actor, frames, ms, more)
}

const veil = (stage: Performance, className: string, frames: Keyframe[], ms: number) =>
  stage.animate(put(stage, `inset-0 ${className}`), frames, ms, { fill: 'both' })

const comeAndGo = (peak: number): Keyframe[] => [
  { opacity: 0 },
  { opacity: peak, offset: 0.2 },
  { opacity: peak, offset: 0.8 },
  { opacity: 0 },
]

const RAYS =
  'bg-[repeating-conic-gradient(var(--color-cream)_0_1.1deg,transparent_1.1deg_5deg)] [mask:radial-gradient(closest-side,transparent_48%,var(--color-ink)_78%)]'

function aura(stage: Performance) {
  const { x, y } = headOf(stage)
  const glow = put(
    stage,
    'aspect-square h-3/4 -translate-1/2 rounded-pill bg-radial from-marquee/80 to-transparent to-70% mix-blend-screen',
  )
  glow.style.left = `${x}%`
  glow.style.top = `${y + 20}%`
  stage.animate(
    glow,
    [
      { opacity: 0, scale: 0.6 },
      { opacity: 1, scale: 1 + 0.2 * stage.strength, offset: 0.25 },
      { opacity: 0.7, scale: 1, offset: 0.55 },
      { opacity: 0, scale: 1.4 },
    ],
    1700,
    { fill: 'both' },
  )
  actor(
    stage,
    [
      { transform: 'none' },
      { transform: `scale(${1 + 0.07 * stage.strength})`, offset: 0.3 },
      { transform: 'none' },
    ],
    1300,
  )
}

function comments(stage: Performance, count: number) {
  const width = stage.parts.front.clientWidth
  put(
    stage,
    'top-28 left-3 rounded-pill bg-ink/80 px-3 py-1 font-display text-caption font-bold text-cream md:left-5',
    stage.words.label,
  )
  for (let i = 0; i < count; i++) {
    const el = put(
      stage,
      `${MARK} left-full whitespace-nowrap text-lead ${i % 3 ? 'text-cream' : 'text-marquee'}`,
      stage.words.comments[(i * 3) % stage.words.comments.length],
    )
    el.style.top = `${18 + (i % 5) * 7}%`
    stage.animate(
      el,
      [{ transform: 'none' }, { transform: `translateX(-${width + el.clientWidth + 40}px)` }],
      3600 + (i % 5) * 350,
      { delay: Math.floor(i / 5) * 1100 + (i % 5) * 230, fill: 'both', easing: 'linear' },
    )
  }
}

const combo: Perform = (stage) => {
  const { x, y } = headOf(stage)
  const total = Math.round(6 + 6 * stage.strength)
  for (let i = 1; i <= total; i++) {
    const el = put(
      stage,
      `${MARK} -translate-x-1/2 text-display text-marquee opacity-0`,
      `${stage.words.laughs[0]} x${i}`,
    )
    el.style.left = `${x}%`
    el.style.top = `${y}%`
    const isLast = i === total
    stage.animate(
      el,
      [
        { opacity: 1, transform: 'scale(1.35) rotate(-4deg)' },
        { opacity: 1, transform: 'rotate(-4deg)', offset: isLast ? 0.2 : 0.98 },
        { opacity: 0, transform: 'rotate(-4deg)' },
      ],
      isLast ? 1100 : 100,
      { delay: i * 100 },
    )
  }
}

const NOTHING: Perform = () => {}

/** What each effect does. Words are drawn by the line itself. */
export const PERFORM: Record<StageEffectId, Perform> = {
  pop: NOTHING,
  wave: NOTHING,
  tremble: NOTHING,
  whisper: NOTHING,
  hop: (stage) =>
    actor(
      stage,
      [
        { transform: 'none' },
        { transform: 'scale(1.04, .94)', offset: 0.15 },
        { transform: `translateY(${-9 * stage.strength}%) scale(.98, 1.03)`, offset: 0.45 },
        { transform: 'scale(1.03, .96)', offset: 0.8 },
        { transform: 'none' },
      ],
      480,
    ),
  lunge: (stage) =>
    actor(
      stage,
      [
        { transform: 'none' },
        { transform: 'scale(.95)', offset: 0.2 },
        { transform: `scale(${1 + 0.32 * stage.strength})`, offset: 0.4 },
        { transform: `scale(${1 + 0.3 * stage.strength})`, offset: 0.75 },
        { transform: 'none' },
      ],
      950,
    ),
  fear: (stage) =>
    actor(
      stage,
      [0, 1, -1, 0].map((side) => ({ transform: `translateX(${side * 1.1 * stage.strength}%)` })),
      110,
      { iterations: 9, easing: 'linear' },
    ),
  knock: (stage) =>
    actor(
      stage,
      [
        { transform: 'none' },
        { transform: 'translate(160%, -40%) rotate(160deg)', offset: 0.4 },
        { transform: 'translateX(160%)', offset: 0.75 },
        { transform: 'none' },
      ],
      1500,
    ),
  aura,
  push: (stage) => zoom(stage, 0.14, 3200),
  snap: (stage) => zoom(stage, 0.42, 1100),
  shake: (stage) =>
    camera(
      stage,
      [0, -1, 0.8, -0.6, 0.4, -0.2, 0].map((side, i) => {
        const x = side * 12 * stage.strength
        return { transform: `translate(${x}px, ${i % 2 ? x / 2 : -x / 2}px) scale(1.03)` }
      }),
      420,
    ),
  tilt: (stage) => {
    const tilted = `rotate(${-3 * stage.strength}deg) scale(1.12)`
    camera(
      stage,
      [
        { transform: 'none' },
        { transform: tilted, offset: 0.2 },
        { transform: tilted, offset: 0.8 },
        { transform: 'none' },
      ],
      2000,
    )
  },
  spot: (stage) => {
    const { x, y } = headOf(stage)
    const light = put(stage, 'inset-0')
    light.style.background = `radial-gradient(ellipse 34% 60% at ${x}% ${y + 14}%, transparent 60%, var(--color-ink))`
    stage.animate(light, comeAndGo(0.8), 2600, { fill: 'both' })
  },
  flicker: (stage) =>
    veil(
      stage,
      'bg-ink',
      [0, 0.6, 0.1, 0.1, 0.65, 0.5, 0.65, 0].map((opacity, i) => ({
        opacity: opacity * Math.min(1, stage.strength),
        offset: [0, 0.08, 0.2, 0.45, 0.52, 0.7, 0.85, 1][i],
      })),
      3200,
    ),
  flash: (stage) =>
    veil(stage, 'bg-cream', [{ opacity: 0.6 * Math.min(1, stage.strength) }, { opacity: 0 }], 450),
  lines: (stage) =>
    veil(
      stage,
      `-inset-1/4 ${RAYS}`,
      [
        { opacity: 0, scale: 1.2 },
        { opacity: 0.75 * stage.strength, scale: 1, offset: 0.15 },
        { opacity: 0.6 * stage.strength, scale: 1.05, offset: 0.8 },
        { opacity: 0 },
      ],
      900,
    ),
  bars: (stage) => {
    for (const side of ['top-0', 'bottom-0']) {
      const away = side === 'top-0' ? '-101%' : '101%'
      stage.animate(
        put(stage, `inset-x-0 h-[7%] bg-ink ${side}`),
        [
          { transform: `translateY(${away})` },
          { transform: 'none', offset: 0.2 },
          { transform: 'none', offset: 0.85 },
          { transform: `translateY(${away})` },
        ],
        3000,
        { fill: 'both' },
      )
    }
  },
  bang: (stage) => float(stage, ['!'], 1, 'text-hero text-onair'),
  ask: (stage) => float(stage, ['?'], 3, 'text-display text-marquee'),
  sweat: (stage) => float(stage, ['💧'], 3, 'text-title'),
  anger: (stage) => float(stage, ['💢'], 2, 'text-heading'),
  love: (stage) =>
    float(stage, ['♥\uFE0E'], Math.round(9 * stage.strength), 'text-heading text-drama'),
  stars: (stage) => float(stage, ['★'], Math.round(9 * stage.strength), 'text-title text-marquee'),
  laugh: (stage) =>
    float(stage, stage.words.laughs, Math.round(6 * stage.strength), 'text-heading text-marquee'),
  comments: (stage) => comments(stage, Math.round(10 * stage.strength)),
  storm: (stage) => {
    const total = Math.round(26 * stage.strength)
    for (let i = 0; i < total; i++) {
      const el = put(
        stage,
        `${MARK} ${i % 4 ? 'text-drama' : 'text-marquee'} ${i % 3 ? 'text-title' : 'text-heading'}`,
        i % 4 ? '♥\uFE0E' : '★',
      )
      el.style.left = `${74 + ((i * 17) % 20)}%`
      el.style.top = `${70 - ((i * 11) % 26)}%`
      rise(stage, el, 2000, i * 70, 12)
    }
  },
  combo,
}

/** Looks at one point of the picture (percent) from a distance (1 is the whole picture). */
function look(
  { parts: { picture, front } }: Performance,
  [x, y, near]: readonly [number, number, number],
) {
  const wide = picture.offsetWidth * near
  const high = picture.offsetHeight * near
  const within = (wanted: number, size: number, view: number) => {
    const most = Math.max(0, (size - view) / 2)
    return Math.max(-most, Math.min(most, ((50 - wanted) / 100) * size))
  }
  const dx = within(x, wide, front.clientWidth)
  const dy = within(y, high, front.clientHeight)
  return { transform: `translate(${dx}px, ${dy}px) scale(${near})` }
}

type Look = readonly [x: number, y: number, near: number]
const move =
  (from: Look, to: Look, easing = 'ease-in-out') =>
  (stage: Performance, ms: number) => {
    stage.animate(stage.parts.picture, [look(stage, from), look(stage, to)], ms, {
      fill: 'forwards',
      easing,
    })
  }

const CLOSE_LOOKS: readonly Look[] = [
  [74, 32, 1.6],
  [26, 58, 1.6],
  [50, 38, 1.15],
]

/** Each shot fills its time and stays on its last picture. */
export const SHOOT: Record<StageShot, (stage: Performance, ms: number) => void> = {
  pan: move([14, 46, 1.3], [86, 46, 1.3]),
  pull: move([50, 36, 1.7], [50, 45, 1.02], 'cubic-bezier(.2,.7,.2,1)'),
  closer: move([58, 45, 1.05], [62, 38, 1.4]),
  rise: move([44, 88, 1.35], [50, 20, 1.35]),
  cuts: (stage, ms) => {
    CLOSE_LOOKS.forEach((at, i) => {
      const [x, y, near] = at
      stage.animate(
        stage.parts.picture,
        [look(stage, at), look(stage, [x, y, near * 1.05])],
        ms / 3,
        {
          delay: (ms / 3) * i,
          fill: 'forwards',
          easing: 'linear',
        },
      )
    })
  },
  blur: (stage, ms) => {
    move([50, 45, 1.12], [50, 45, 1.02])(stage, ms)
    stage.animate(
      stage.parts.picture,
      [{ filter: 'blur(18px)' }, { filter: 'blur(14px)', offset: 0.2 }, { filter: 'blur(0px)' }],
      Math.min(ms, 2400),
    )
  },
  hand: (stage, ms) => {
    const sway = [
      [50, 45],
      [52, 43.5],
      [48.5, 46],
      [51, 47],
      [48, 44],
      [50, 45],
    ] as const
    stage.animate(
      stage.parts.picture,
      sway.map(([x, y]) => look(stage, [x, y, 1.18])),
      ms,
      {
        fill: 'forwards',
        easing: 'ease-in-out',
      },
    )
  },
  manga: (stage, ms) => {
    move([50, 45, 1.02], [50, 45, 1.1])(stage, ms)
    const src = stage.parts.picture.querySelector('img')?.getAttribute('src')
    const box = put(stage, 'inset-0 flex -skew-x-6 scale-x-110 gap-1.5 bg-cream')
    ;['12% 30%', '50% 60%', '88% 35%'].forEach((spot, i) => {
      const pane = document.createElement('span')
      pane.className = 'flex-1 bg-size-[auto_170%] bg-no-repeat'
      pane.style.backgroundImage = `url("${src}")`
      pane.style.backgroundPosition = spot
      box.append(pane)
      stage.animate(
        pane,
        [{ transform: `translateY(${i % 2 ? 101 : -101}%)` }, { transform: 'none' }],
        420,
        { delay: i * 260, fill: 'both', easing: 'cubic-bezier(.2,.9,.3,1)' },
      )
    })
    // The panels cover the dark ground the words stand on.
    const ground = put(
      stage,
      'inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-ink via-ink/70 to-transparent',
    )
    for (const layer of [box, ground])
      stage.animate(layer, [{ opacity: 1 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], ms, {
        fill: 'forwards',
      })
  },
  shade: (stage, ms) => {
    move([50, 40, 1.1], [50, 40, 1.22])(stage, ms)
    if (!stage.parts.actor) return
    stage.animate(stage.parts.actor, [{ opacity: 0 }, { opacity: 0.94 }], ms * 0.7, {
      fill: 'forwards',
    })
  },
}

const OPENED: Record<
  Exclude<StageCut, 'none'>,
  { className: string; frames: Keyframe[]; ms: number }
> = {
  black: { className: 'bg-ink', frames: [{ opacity: 1 }, { opacity: 0 }], ms: 900 },
  curtain: {
    className:
      'bg-onair bg-[repeating-linear-gradient(90deg,transparent_0_3rem,var(--color-ink-soft)_3rem_3.5rem)]',
    frames: [
      { transform: 'none' },
      { transform: 'none', offset: 0.15 },
      { transform: 'translateY(-101%)' },
    ],
    ms: 900,
  },
  wipe: {
    className: 'bg-marquee -inset-x-1/4',
    frames: [{ transform: 'skewX(-14deg)' }, { transform: 'translateX(130%) skewX(-14deg)' }],
    ms: 620,
  },
}

/** The new place is already there; this uncovers it. */
export function uncover(stage: Performance, cut: StageCut) {
  if (cut === 'none') return
  const { className, frames, ms } = OPENED[cut]
  veil(stage, className, frames, ms)
}

export function showTitle(stage: Performance, name: string, style: 'stamp' | 'band') {
  if (style === 'stamp') {
    const stamp = put(
      stage,
      'top-[22%] left-4 border-l-4 border-marquee pl-3 font-display text-lead font-bold text-cream text-shadow-lg md:left-10 md:text-title',
      name,
    )
    stage.animate(
      stamp,
      [
        { opacity: 1, clipPath: 'inset(0 100% 0 0)' },
        { opacity: 1, clipPath: 'inset(0 0 0 0)', offset: 0.35 },
        { opacity: 1, clipPath: 'inset(0 0 0 0)', offset: 0.85 },
        { opacity: 0, clipPath: 'inset(0 0 0 0)' },
      ],
      3600,
      { fill: 'both', delay: 300 },
    )
    return
  }
  const band = put(
    stage,
    'inset-x-0 top-[26%] -rotate-2 border-y-3 border-ink bg-marquee px-6 py-3 text-center font-display text-title font-black text-ink md:text-display',
    name,
  )
  stage.animate(
    band,
    [
      { transform: 'translateX(-110%)' },
      { transform: 'none', offset: 0.18 },
      { transform: 'none', offset: 0.8 },
      { transform: 'translateX(110%)' },
    ],
    2300,
    { fill: 'both', delay: 250 },
  )
}
