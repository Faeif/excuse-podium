import { z } from 'zod'

/** What an AI app may do for somebody. Changing needs reading too. */
export const CONNECTOR_SCOPES = ['stories:read', 'stories:write'] as const
export type ConnectorScope = (typeof CONNECTOR_SCOPES)[number]

/** What an app did, in as few kinds as its person needs to hear about. */
export const AppDeed = z.enum(['reading', 'testing', 'starting', 'writing'])
export type AppDeed = z.infer<typeof AppDeed>

export const ConnectedApp = z.strictObject({
  id: z.string(),
  /** What the app calls itself. Nobody has checked it, so `site` is always shown with it. */
  name: z.string(),
  site: z.string(),
  since: z.iso.datetime(),
  canEdit: z.boolean(),
  /** Nothing until it did something for the first time. */
  last: z
    .strictObject({
      at: z.iso.datetime(),
      did: AppDeed.nullable(),
      /** It did so just now, and is likely to go on. */
      isAtWork: z.boolean(),
      story: z.strictObject({ id: z.uuid(), title: z.string() }).nullable(),
    })
    .nullable(),
})
export type ConnectedApp = z.infer<typeof ConnectedApp>

export const Connections = z.strictObject({
  /** The address to give to an AI app. */
  url: z.url(),
  apps: z.array(ConnectedApp),
  edits: z.strictObject({ used: z.number().int(), limit: z.number().int().nullable() }),
})
export type Connections = z.infer<typeof Connections>
