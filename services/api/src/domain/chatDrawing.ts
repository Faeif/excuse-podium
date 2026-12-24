import { randomUUID } from 'node:crypto'
import {
  type DrawnPicture,
  DrawOrder,
  drawCoins,
  type OwnPicture,
  ownAsset,
  readOwnAsset,
} from '@ep/contracts'
import type { DrawRules } from '@ep/scenarios'
import { z } from 'zod'
import { AppError } from '../lib/errors.ts'
import type { Drawer } from './drawer.ts'

const [NewOrder, FaceOrder] = DrawOrder.options

/** Costs the creator coins, so the AI is told when to leave it alone. */
export const DRAW_TOOLS = {
  draw_picture: {
    description:
      'Have a new character or place drawn in the style of the game, for example when the creator asks for somebody the library has nothing like. It costs the creator coins, so do it only when they ask for a new picture or clearly want a look that no picture you can use comes close to. Describe in English, in at most 400 characters, what is to be seen: looks, clothes, things in hand, or the place, its light and what stands in it. To draw somebody or something they already have in another way, name up to 4 pictures in like: those drawn by AI and those of the game. They are called picture 1, picture 2 and so on in the description, and what you do not mention stays as it is in them. You are told the name to use for it afterwards.',
    input: NewOrder.pick({ kind: true, name: true, wish: true }).extend({
      like: NewOrder.shape.refs,
    }),
  },
  draw_face: {
    description:
      'Have another expression drawn for a character that was drawn by AI before. Costs coins too, so only when the creator asks for it or agreed to it.',
    input: z.strictObject({ portrait: z.string(), pose: FaceOrder.shape.pose }),
  },
} as const
const Asks = DRAW_TOOLS.draw_picture.input.pick({ kind: true, like: true })
export type DrawToolName = keyof typeof DRAW_TOOLS
export const isDrawTool = (name: string): name is DrawToolName => Object.hasOwn(DRAW_TOOLS, name)

export interface ChatDrawer {
  drawer: Drawer
  rules: DrawRules
  usdPerCoin: number
  user: string
  listOwn: () => Promise<OwnPicture[]>
}

interface Asked {
  /** What the AI reads. */
  answer: string
  usd: number
  picture?: DrawnPicture
}

function orderOf(name: DrawToolName, input: unknown, model: string): DrawOrder | string {
  const parsed = DRAW_TOOLS[name].input.safeParse(input)
  if (!parsed.success) return z.prettifyError(parsed.error)
  if ('kind' in parsed.data) {
    const { like: refs, ...wanted } = parsed.data
    return { what: 'new', ...wanted, refs, model }
  }
  const of = readOwnAsset(parsed.data.portrait)?.id
  if (!of) return 'only characters drawn by AI can get more expressions'
  return { what: 'pose', of, pose: parsed.data.pose, model }
}

/** Draws with the money of one message, and never more than it allows. */
export function drawForChat({ drawer, rules, usdPerCoin, user, listOwn }: ChatDrawer) {
  const [model] = rules.models
  let asked = 0
  let own: OwnPicture[] | null = null

  /** What the most expensive outcome of this call would be. */
  const priceOf = (name: DrawToolName, input: unknown) => {
    if (!model) return 0
    const { kind, like } = (name === 'draw_picture' && Asks.safeParse(input).data) || {}
    return drawCoins(model, kind ?? 'character', like?.length) * usdPerCoin
  }

  async function draw(name: DrawToolName, input: unknown, leftUsd: number): Promise<Asked> {
    const refuse = (why: string): Asked => ({ answer: `not drawn: ${why}`, usd: 0 })
    if (!model) return refuse('nothing can draw right now')
    if (asked >= rules.perMessage)
      return refuse('that is enough for one message; go on in the next')
    const price = priceOf(name, input)
    if (price > leftUsd)
      return refuse(
        `it costs ${Math.round(price / usdPerCoin)} coins and only ${Math.max(0, Math.floor(leftUsd / usdPerCoin))} are left of what the creator allows for this message. Tell them they can allow more, or draw it in their library`,
      )
    const order = orderOf(name, input, model.id)
    if (typeof order === 'string') return refuse(order)
    // Only its owner can show the AI a picture they brought, and the AI cannot do that for them.
    own ??= await listOwn()
    const mayBeSeen = new Set(
      own.flatMap(({ id, isDrawn, isStyle }) => (isDrawn || isStyle ? id : [])),
    )
    const isHidden = (asset: string) => {
      const id = readOwnAsset(asset)?.id
      return id !== undefined && !mayBeSeen.has(id)
    }
    if (order.what === 'new' && order.refs.some(isHidden))
      return refuse('the creator brought one of these pictures and has not let the AI see it')
    asked += 1
    try {
      const job = await drawer.prepare(user, randomUUID(), order)
      if ('id' in job) return refuse('it is there already')
      const { usd, result } = await drawer.draw(job)
      if ('error' in result) return { ...refuse(result.error), usd }
      own = await listOwn()
      const picture = own.find(({ id }) => id === result.id)
      if (!picture) return { ...refuse('it got lost'), usd }
      const asset = ownAsset(picture.id, picture.kind)
      const pose = order.what === 'pose' ? order.pose : 'neutral'
      const use = picture.kind === 'place' ? 'backdrop' : 'portrait'
      const answer = `drawn; its ${use} is "${asset}", with the expressions ${picture.poses.join(', ')}`
      return { answer, usd, picture: { asset, name: picture.name, pose } }
    } catch (error) {
      return refuse(error instanceof AppError ? error.code : 'it did not work out')
    }
  }
  return { draw, priceOf, ownNow: () => own }
}
