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

type Perform = (stage: Performance) => unknown

function put({ parts }: Performance, className: string, text = ''): HTMLElement {
  const el = document.createElement('span')
  el.className = `absolute ${className}`
  el.textContent = text
  parts.front.append(el)
  return el
}

/** Where the speaker's head is, in percent of the stage. */
function headOf({ parts: { actor, front } }: Performance) {
  const stage = front.getBoundingClientRect()
  const box = (actor ?? front).getBoundingClientRect()
  // Where they are going, not where they are: whoever starts to speak is still on their way.
  const stands = Number(actor?.closest<HTMLElement>('[data-x]')?.dataset.x ?? 0)
  const y = ((box.top + box.height * 0.18 - stage.top) / stage.height) * 100
  return { x: Math.min(85, Math.max(15, 50 + stands)), y: Math.min(60, Math.max(14, y)) }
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

const veil = (
  stage: Performance,
  className: string,
  frames: Keyframe[],
  ms: number,
  easing?: string,
) =>
  stage.animate(put(stage, `inset-0 ${className}`), frames, ms, {
    fill: 'both',
    ...(easing && { easing }),
  })

const comeAndGo = (peak: number): Keyframe[] => [
  { opacity: 0 },
  { opacity: peak, offset: 0.2 },
  { opacity: peak, offset: 0.8 },
  { opacity: 0 },
]

/** Where each firework goes off, in percent of the stage. */
const BURSTS = [
  [24, 24, 'bg-marquee'],
  [72, 18, 'bg-drama'],
  [48, 34, 'bg-saved'],
  [82, 38, 'bg-logic'],
] as const
/** Where each light stands and how far it leans. */
const BEAMS = [
  [12, 26, 'from-marquee/70'],
  [88, -26, 'from-drama/60'],
  [50, 13, 'from-cream/50'],
] as const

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

const CONFETTI = ['bg-marquee', 'bg-drama', 'bg-logic', 'bg-saved', 'bg-chaos'] as const

/** Comes down over the whole stage, turning as it goes. */
function fall(
  { parts, animate }: Performance,
  el: HTMLElement,
  { ms, delay, drift, spins }: { ms: number; delay: number; drift: number; spins: number },
) {
  const low = parts.front.clientHeight * 1.1
  const side = el.offsetLeft % 2 ? drift : -drift
  animate(
    el,
    [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${side}px, ${low * 0.5}px) rotate(${spins * 160}deg)`, offset: 0.5 },
      { transform: `translate(0, ${low}px) rotate(${spins * 340}deg)`, opacity: 0.9 },
    ],
    ms,
    { delay, fill: 'both', easing: 'linear' },
  )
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
  confetti: (stage) => {
    const total = Math.round(34 * stage.strength)
    for (let i = 0; i < total; i++) {
      const bit = put(stage, `h-3 w-2 rounded-xs ${CONFETTI[i % CONFETTI.length]}`)
      bit.style.left = `${(i * 37) % 100}%`
      bit.style.top = '-4%'
      fall(stage, bit, { ms: 1900 + (i % 5) * 260, delay: (i % 12) * 60, drift: 60, spins: 3 })
    }
  },
  petals: (stage) => {
    const total = Math.round(16 * stage.strength)
    for (let i = 0; i < total; i++) {
      const petal = put(stage, 'h-3 w-4 rounded-tl-full rounded-br-full bg-drama/80')
      petal.style.left = `${(i * 41) % 100}%`
      petal.style.top = '-4%'
      fall(stage, petal, { ms: 4200 + (i % 4) * 600, delay: i * 130, drift: 140, spins: 1 })
    }
  },
  sparks: (stage) => {
    const { x, y } = headOf(stage)
    const total = Math.round(18 * stage.strength)
    for (let i = 0; i < total; i++) {
      const spark = put(stage, 'size-1.5 rounded-pill bg-marquee shadow-float')
      spark.style.left = `${x}%`
      spark.style.top = `${y + 14}%`
      const angle = (i / total) * Math.PI * 2
      const far = 90 + ((i * 53) % 110)
      const to = `translate(${Math.cos(angle) * far}px, ${Math.sin(angle) * far + 40}px)`
      stage.animate(
        spark,
        [
          { transform: 'none', opacity: 1 },
          { transform: to, opacity: 0 },
        ],
        700 + (i % 4) * 120,
        { fill: 'both' },
      )
    }
  },
  smoke: (stage) => {
    for (let i = 0; i < 6; i++) {
      const cloud = put(
        stage,
        'aspect-square h-1/2 rounded-pill bg-radial from-cream/40 to-transparent to-70%',
      )
      cloud.style.left = `${i * 17 - 12}%`
      cloud.style.top = '62%'
      stage.animate(
        cloud,
        [
          { opacity: 0, transform: 'translateY(20%) scale(.6)' },
          { opacity: Math.min(1, stage.strength), offset: 0.3 },
          { opacity: 0, transform: `translate(${i % 2 ? 18 : -18}%, -45%) scale(1.3)` },
        ],
        2600,
        { delay: i * 110, fill: 'both' },
      )
    }
  },
  crack: (stage) => {
    for (let i = 0; i < 9; i++) {
      const line = put(stage, 'h-0.5 w-3/5 origin-left bg-cream/90 shadow-float')
      line.style.left = '56%'
      line.style.top = '34%'
      const turn = `rotate(${i * 40 + ((i * 23) % 17)}deg)`
      stage.animate(
        line,
        [
          { transform: `${turn} scaleX(0)`, opacity: 1 },
          { transform: `${turn} scaleX(${0.6 + (i % 3) * 0.3})`, opacity: 1, offset: 0.08 },
          { transform: `${turn} scaleX(${0.6 + (i % 3) * 0.3})`, opacity: 0.9, offset: 0.8 },
          { transform: `${turn} scaleX(1)`, opacity: 0 },
        ],
        1900,
        { fill: 'both' },
      )
    }
  },
  glitch: (stage) => {
    const by = 14 * stage.strength
    camera(
      stage,
      [0, 1, -0.6, 0, 0.8, -1, 0].map((side) => ({ transform: `translateX(${side * by}px)` })),
      520,
    )
    ;[
      'bg-onair/40 top-[18%] h-[9%]',
      'bg-logic/40 top-[47%] h-[14%]',
      'bg-saved/30 top-[71%] h-[6%]',
    ].forEach((look, i) => {
      stage.animate(
        put(stage, `inset-x-0 mix-blend-screen ${look}`),
        [0, 1, -1, 1, 0].map((side) => ({
          opacity: side === 0 ? 0 : 1,
          transform: `translateX(${side * (4 + i * 3)}%)`,
        })),
        480,
        { delay: i * 60, fill: 'both', easing: 'steps(1)' },
      )
    })
  },
  pulse: (stage) => {
    const edge = put(stage, 'inset-0')
    edge.style.background =
      'radial-gradient(ellipse at 50% 45%, transparent 45%, var(--color-onair) 130%)'
    stage.animate(
      edge,
      [0, 0.9, 0.2, 0.7, 0, 0, 0.9, 0.2, 0.7, 0].map((opacity) => ({
        opacity: opacity * Math.min(1, stage.strength),
      })),
      1900,
      { fill: 'both', easing: 'ease-in-out' },
    )
  },
  freeze: (stage) => {
    const still = [
      { opacity: 0 },
      { opacity: 1, offset: 0.04 },
      { opacity: 1, offset: 0.8 },
      { opacity: 0 },
    ]
    veil(stage, 'backdrop-grayscale backdrop-contrast-125', still, 1500)
    veil(stage, 'border-8 border-cream', still, 1500)
    PERFORM.flash(stage)
  },
  rewind: (stage) => {
    const mark = put(stage, `${MARK} top-24 left-4 text-heading text-cream`, '◀◀')
    stage.animate(mark, comeAndGo(1), 1300, { fill: 'both' })
    const far = stage.parts.front.clientHeight * 1.1
    for (let i = 0; i < 5; i++) {
      const band = put(stage, 'inset-x-0 h-[5%] bg-cream/25 mix-blend-screen')
      band.style.top = '100%'
      stage.animate(band, [{ transform: 'none' }, { transform: `translateY(-${far}px)` }], 520, {
        delay: i * 150,
        fill: 'both',
        easing: 'linear',
      })
    }
    camera(
      stage,
      [0, 7, -6, 5, -4, 3, 0].map((x) => ({ transform: `translateX(${x * stage.strength}px)` })),
      1100,
    )
  },
  fireworks: (stage) => {
    const total = Math.round(16 * Math.min(1.4, stage.strength))
    BURSTS.forEach(([x, y, look], burst) => {
      for (let i = 0; i < total; i++) {
        const spark = put(stage, `size-2 rounded-pill ${look}`)
        spark.style.left = `${x}%`
        spark.style.top = `${y}%`
        const angle = (i / total) * Math.PI * 2
        const far = 70 + (i % 3) * 34
        const [dx, dy] = [Math.cos(angle) * far, Math.sin(angle) * far]
        stage.animate(
          spark,
          [
            { transform: 'scale(0)', opacity: 1 },
            { transform: `translate(${dx}px, ${dy}px)`, opacity: 1, offset: 0.45 },
            { transform: `translate(${dx * 1.1}px, ${dy + 70}px) scale(.3)`, opacity: 0 },
          ],
          1500,
          { delay: burst * 320, fill: 'both' },
        )
      }
    })
  },
  beams: (stage) => {
    const bright = Math.min(1, stage.strength)
    BEAMS.forEach(([x, lean, look], i) => {
      const beam = put(
        stage,
        `bottom-0 h-[130%] w-[26%] origin-bottom bg-linear-to-t ${look} to-transparent mix-blend-screen [clip-path:polygon(46%_100%,54%_100%,100%_0,0_0)]`,
      )
      beam.style.left = `${x - 13}%`
      stage.animate(
        beam,
        [
          { transform: `rotate(${lean}deg)`, opacity: 0 },
          { transform: `rotate(${-lean}deg)`, opacity: bright, offset: 0.35 },
          { transform: `rotate(${lean}deg)`, opacity: bright, offset: 0.75 },
          { transform: 'rotate(0deg)', opacity: 0 },
        ],
        3200,
        { delay: i * 140, fill: 'both', easing: 'ease-in-out' },
      )
    })
  },
  coins: (stage) => {
    const total = Math.round(18 * stage.strength)
    for (let i = 0; i < total; i++) {
      const coin = put(stage, 'size-5 rounded-pill border-3 border-chaos bg-marquee')
      coin.style.left = `${(i * 43) % 100}%`
      coin.style.top = '-6%'
      fall(stage, coin, { ms: 1300 + (i % 4) * 200, delay: (i % 9) * 80, drift: 24, spins: 2 })
    }
  },
  notes: (stage) =>
    float(stage, ['♪', '♫', '♬'], Math.round(6 * stage.strength), 'text-heading text-logic'),
  sleepy: (stage) => float(stage, ['z', 'Z', 'Zz'], 4, 'text-heading text-cream'),
  idea: (stage) => {
    float(stage, ['💡'], 1, 'text-hero')
    PERFORM.flash({ ...stage, strength: stage.strength * 0.4 })
  },
  dizzy: (stage) => {
    const { x, y } = headOf(stage)
    for (let i = 0; i < 4; i++) {
      const star = put(stage, `${MARK} text-title text-marquee`, i % 2 ? '★' : '✦')
      star.style.left = `${x}%`
      star.style.top = `${y - 6}%`
      const round = Array.from({ length: 13 }, (_, step) => {
        const angle = (step / 6 + i / 4) * Math.PI * 2
        return {
          transform: `translate(${Math.cos(angle) * 70}px, ${Math.sin(angle) * 18}px)`,
          opacity: step === 0 || step === 12 ? 0 : 1,
        }
      })
      stage.animate(star, round, 2200, { fill: 'both', easing: 'linear' })
    }
  },
  embers: (stage) => {
    const total = Math.round(22 * stage.strength)
    for (let i = 0; i < total; i++) {
      const ember = put(stage, `size-1.5 rounded-pill ${i % 3 ? 'bg-chaos' : 'bg-marquee'}`)
      ember.style.left = `${(i * 29) % 100}%`
      ember.style.top = '102%'
      const drift = ((i * 47) % 90) - 45
      stage.animate(
        ember,
        [
          { transform: 'none', opacity: 0 },
          { transform: `translate(${drift}px, -30vh)`, opacity: 1, offset: 0.4 },
          { transform: `translate(${-drift}px, -85vh) scale(.4)`, opacity: 0 },
        ],
        2800 + (i % 5) * 300,
        { delay: i * 90, fill: 'both', easing: 'linear' },
      )
    }
  },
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
  whip: (stage, ms) => {
    move([8, 45, 1.35], [80, 42, 1.35], 'cubic-bezier(.8,0,.1,1)')(stage, ms * 0.5)
    stage.animate(
      stage.parts.picture,
      [{ filter: 'blur(0px)' }, { filter: 'blur(14px)' }, { filter: 'blur(0px)' }],
      ms * 0.5,
    )
  },
  drop: move([50, 8, 1.4], [50, 78, 1.3], 'cubic-bezier(.3,.1,.2,1)'),
  sway: (stage, ms) => {
    const { transform } = look(stage, [50, 45, 1.16])
    stage.animate(
      stage.parts.picture,
      [-1.6, 1.6, -1].map((tilt) => ({ transform: `${transform} rotate(${tilt}deg)` })),
      ms,
      { fill: 'forwards', easing: 'ease-in-out' },
    )
  },
  shade: (stage, ms) => {
    move([50, 40, 1.1], [50, 40, 1.22])(stage, ms)
    if (!stage.parts.actor) return
    stage.animate(stage.parts.actor, [{ opacity: 0 }, { opacity: 0.94 }], ms * 0.7, {
      fill: 'forwards',
    })
  },
}

/** A round hole in the dark, as wide as asked for. Both rims have as many corners, so one turns into the other. */
const hole = (radius: number) => {
  const rim = Array.from({ length: 33 }, (_, i) => {
    const angle = (i / 32) * Math.PI * 2
    return `calc(50% + ${Math.cos(angle) * radius}vmax) calc(45% + ${Math.sin(angle) * radius}vmax)`
  })
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${rim.join(', ')})`
}

const slide = (x: number, y = 0) => ({ transform: `translate(${x}%, ${y}%)` })

/** The new place is already there; this uncovers it. */
const UNCOVER: Record<StageCut, Perform> = {
  none: () => {},
  black: (stage) => veil(stage, 'bg-ink', [{ opacity: 1 }, { opacity: 0 }], 900),
  curtain: (stage) =>
    veil(
      stage,
      'bg-onair bg-[repeating-linear-gradient(90deg,transparent_0_3rem,var(--color-ink-soft)_3rem_3.5rem)]',
      [slide(0), { ...slide(0), offset: 0.15 }, slide(0, -101)],
      900,
    ),
  wipe: (stage) =>
    veil(
      stage,
      'bg-marquee -inset-x-1/4',
      [{ transform: 'skewX(-14deg)' }, { transform: 'translateX(130%) skewX(-14deg)' }],
      620,
    ),
  iris: (stage) =>
    veil(
      stage,
      'bg-ink',
      [{ clipPath: hole(0) }, { clipPath: hole(9), offset: 0.45 }, { clipPath: hole(75) }],
      1200,
      'ease-in-out',
    ),
  blinds: (stage) => {
    for (let i = 0; i < 8; i++) {
      const slat = put(stage, 'inset-x-0 h-[13%] origin-top bg-ink')
      slat.style.top = `${i * 12.5}%`
      stage.animate(slat, [{ transform: 'none' }, { transform: 'scaleY(0)' }], 520, {
        delay: 80 + i * 45,
        fill: 'both',
      })
    }
  },
  doors: (stage) => {
    for (const side of [-1, 1]) {
      const door = put(
        stage,
        `inset-y-0 w-1/2 border-marquee bg-ink-soft ${side < 0 ? 'left-0 border-r-4' : 'right-0 border-l-4'}`,
      )
      stage.animate(door, [slide(0), { ...slide(0), offset: 0.2 }, slide(side * 101)], 1100, {
        fill: 'both',
        easing: 'cubic-bezier(.6,0,.2,1)',
      })
    }
  },
  page: (stage) =>
    veil(
      stage,
      'origin-bottom-left bg-cream shadow-float',
      [{ transform: 'none' }, { transform: 'translateX(-112%) rotate(-9deg)' }],
      950,
      'cubic-bezier(.6,0,.3,1)',
    ),
  white: (stage) =>
    veil(stage, 'bg-cream', [{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], 1100),
  // It rolls and thins out. It must never flicker: that much light going on and off is dangerous.
  static: (stage) =>
    veil(
      stage,
      'bg-ink bg-[repeating-linear-gradient(0deg,var(--color-cream-dim)_0_1px,transparent_1px_5px)]',
      [
        { opacity: 1, backgroundPosition: '0 0' },
        { opacity: 0.85, backgroundPosition: '0 60px', offset: 0.5 },
        { opacity: 0, backgroundPosition: '0 140px' },
      ],
      800,
      'linear',
    ),
}

export const uncover = (stage: Performance, cut: StageCut) => UNCOVER[cut](stage)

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
