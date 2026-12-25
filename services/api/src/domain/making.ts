import { randomUUID } from 'node:crypto'
import {
  ClipOrder,
  clipName,
  type DrawnPicture,
  DrawOrder,
  drawCoins,
  type OwnClip,
  type OwnPicture,
  ownAsset,
  readOwnAsset,
} from '@ep/contracts'
import type { ClipRules, DrawRules } from '@ep/scenarios'
import { z } from 'zod'
import { AppError } from '../lib/errors.ts'
import type { OrderOutcome } from '../routes/paidOrder.ts'
import type { Drawer } from './drawer.ts'
import type { Filmer } from './filmer.ts'

const [NewOrder, FaceOrder] = DrawOrder.options

/** Costs the creator coins, so the AI is told when to leave it alone. */
export const MAKING_TOOLS = {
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
  film_clip: {
    description:
      'Have five seconds filmed that begin with the picture of a place, to be shown during one line. It costs more coins than a picture and takes a minute or two, so only when the creator asks for a clip. Describe in English, in at most 400 characters, what moves. You are told its name afterwards; put it in a line with show_clip.',
    input: ClipOrder.pick({ place: true, name: true, wish: true }),
  },
} as const
export type MakingToolName = keyof typeof MAKING_TOOLS
export const isMakingTool = (name: string): name is MakingToolName =>
  Object.hasOwn(MAKING_TOOLS, name)

export interface Workshop {
  drawer: Drawer
  drawRules: DrawRules
  filmer: Filmer
  clipRules: ClipRules
}
export interface OwnThings {
  pictures: OwnPicture[]
  clips: OwnClip[]
}
interface Maker extends Workshop {
  user: string
  listOwn: () => Promise<OwnThings>
}

export interface Made {
  /** What the AI reads. */
  answer: string
  picture?: DrawnPicture
}
/** Something that could be made, and what it costs. Nothing is spent before `make`. */
export interface Offer {
  spentOn: 'picture' | 'clip'
  coins: number
  make: () => Promise<OrderOutcome>
  /** Says what came of it, once it is in the library. */
  tell: (id: string) => Promise<Made>
}

/** Why something cannot be made, in words for the AI that asked. */
export class NotMadeError extends Error {}

const parse = <Input extends z.ZodType>(schema: Input, input: unknown): z.output<Input> => {
  const parsed = schema.safeParse(input)
  if (!parsed.success) throw new NotMadeError(z.prettifyError(parsed.error))
  return parsed.data
}

const chosen = <Model extends { id: string }>(models: readonly Model[], wanted?: string): Model => {
  const model = wanted ? models.find(({ id }) => id === wanted) : models[0]
  if (!model)
    throw new NotMadeError(`there is no model ${wanted}; use ${models.map(({ id }) => id)}`)
  return model
}

/** Only its owner can show the AI a picture they brought, and the AI cannot do that for them. */
function checkVisible({ pictures }: OwnThings, assets: readonly string[]) {
  const isHidden = (asset: string) => {
    const own = readOwnAsset(asset)
    const picture = pictures.find(({ id }) => id === own?.id)
    return own !== null && !(picture?.isDrawn || picture?.isStyle)
  }
  if (assets.some(isHidden))
    throw new NotMadeError(
      'the creator brought one of these pictures and has not let the AI see it',
    )
}

/** What the AI may have made for one creator, whoever counts the coins. */
export function makerFor({ drawer, drawRules, filmer, clipRules, user, listOwn }: Maker) {
  function drawOrder(name: 'draw_picture' | 'draw_face', input: unknown, model: string): DrawOrder {
    if (name === 'draw_picture') {
      const { like: refs, ...wanted } = parse(MAKING_TOOLS.draw_picture.input, input)
      return { what: 'new', ...wanted, refs, model }
    }
    const { portrait, pose } = parse(MAKING_TOOLS.draw_face.input, input)
    const of = readOwnAsset(portrait)?.id
    if (!of) throw new NotMadeError('only characters drawn by AI can get more expressions')
    return { what: 'pose', of, pose, model }
  }

  async function drawing(name: 'draw_picture' | 'draw_face', input: unknown, wanted?: string) {
    const model = chosen(drawRules.models, wanted)
    const order = drawOrder(name, input, model.id)
    const isNew = order.what === 'new'
    if (isNew) checkVisible(await listOwn(), order.refs)
    const job = await drawer.prepare(user, randomUUID(), order)
    if ('id' in job) throw new NotMadeError('it is there already')
    const offer: Offer = {
      spentOn: 'picture',
      coins: isNew
        ? drawCoins(model, order.kind, order.refs.length)
        : drawCoins(model, 'character'),
      make: () => drawer.draw(job),
      tell: async (id) => {
        const picture = (await listOwn()).pictures.find((own) => own.id === id)
        if (!picture) throw new NotMadeError('it got lost')
        const asset = ownAsset(picture.id, picture.kind)
        const use = picture.kind === 'place' ? 'backdrop' : 'portrait'
        return {
          answer: `drawn; its ${use} is "${asset}", with the expressions ${picture.poses.join(', ')}`,
          picture: { asset, name: picture.name, pose: isNew ? 'neutral' : order.pose },
        }
      },
    }
    return offer
  }

  async function filming(input: unknown, wanted?: string): Promise<Offer> {
    const model = chosen(clipRules.models, wanted)
    const order = { ...parse(MAKING_TOOLS.film_clip.input, input), model: model.id }
    checkVisible(await listOwn(), [order.place])
    const job = await filmer.prepare(user, randomUUID(), order)
    if ('id' in job) throw new NotMadeError('it is there already')
    return {
      spentOn: 'clip',
      coins: model.coins,
      make: () => filmer.film(job),
      tell: async (id) => ({ answer: `filmed; it is called "${clipName(id)}"` }),
    }
  }

  return {
    /** What it costs at most, before anything is looked at. */
    priceOf(name: MakingToolName, input: unknown): number {
      if (name === 'film_clip') return clipRules.models[0]?.coins ?? 0
      const [model] = drawRules.models
      if (!model) return 0
      const asked =
        name === 'draw_picture' && MAKING_TOOLS.draw_picture.input.partial().safeParse(input).data
      const { kind = 'character', like = [] } = asked || {}
      return drawCoins(model, kind, like.length)
    },
    offer: (name: MakingToolName, input: unknown, model?: string): Promise<Offer> =>
      name === 'film_clip' ? filming(input, model) : drawing(name, input, model),
  }
}

/** What to tell the AI when something went wrong on the way. */
export const whyNotMade = (error: unknown): string =>
  error instanceof NotMadeError
    ? error.message
    : error instanceof AppError
      ? error.code
      : 'it did not work out'
