import { type ClipModels, ClipOrder, type DrawModels, DrawOrder, drawCoins } from '@ep/contracts'
import type { ClipRules, DrawRules } from '@ep/scenarios'
import type { Hono } from 'hono'
import type { Drawer } from '../domain/drawer.ts'
import type { Filmer } from '../domain/filmer.ts'
import { AppError } from '../lib/errors.ts'
import { type OrderDeps, takeOrders } from './paidOrder.ts'

interface Deps extends OrderDeps {
  drawer: Drawer
  drawRules: DrawRules
  filmer: Filmer
  clipRules: ClipRules
}

/** What the AI makes for somebody's library: pictures and short clips. */
export function registerDrawRoutes<E extends { Variables: { requestId: string } }>(
  app: Hono<E>,
  { drawer, drawRules: rules, filmer, clipRules, ...deps }: Deps,
): void {
  app.get('/api/library/draw', (c) => {
    const models: DrawModels = rules.models.map(({ id, name, coins, coinsPerReference }) => ({
      id,
      name,
      coins,
      coinsPerReference,
    }))
    return c.json(models)
  })

  app.post(
    '/api/library/draw',
    takeOrders(deps, {
      spentOn: 'picture',
      perHour: rules.perHour,
      prepare: (user, key, body) => {
        const order = DrawOrder.safeParse(body)
        if (!order.success) throw new AppError(400, 'BAD_REQUEST')
        return drawer.prepare(user, key, order.data)
      },
      coinsFor: ({ model, subject }) =>
        drawCoins(model, subject.kind, 'refs' in subject ? subject.refs.length : 0),
      make: drawer.draw,
    }),
  )

  app.get('/api/library/film', (c) => {
    const models: ClipModels = clipRules.models.map(({ ask: _, ...model }) => model)
    return c.json(models)
  })

  app.post(
    '/api/library/film',
    takeOrders(deps, {
      spentOn: 'clip',
      perHour: clipRules.perHour,
      prepare: (user, key, body) => {
        const order = ClipOrder.safeParse(body)
        if (!order.success) throw new AppError(400, 'BAD_REQUEST')
        return filmer.prepare(user, key, order.data)
      },
      coinsFor: ({ model }) => model.coins,
      make: filmer.film,
    }),
  )
}
