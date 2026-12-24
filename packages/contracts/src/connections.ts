import { z } from 'zod'

/** What an AI app may do for somebody. Changing needs reading too. */
export const CONNECTOR_SCOPES = ['stories:read', 'stories:write'] as const
export type ConnectorScope = (typeof CONNECTOR_SCOPES)[number]

export const ConnectedApp = z.strictObject({
  id: z.string(),
  /** What the app calls itself. Nobody has checked it, so `site` is always shown with it. */
  name: z.string(),
  site: z.string(),
  since: z.iso.datetime(),
  canEdit: z.boolean(),
})
export type ConnectedApp = z.infer<typeof ConnectedApp>

export const Connections = z.strictObject({
  /** The address to give to an AI app. */
  url: z.url(),
  apps: z.array(ConnectedApp),
  edits: z.strictObject({ used: z.number().int(), limit: z.number().int().nullable() }),
})
export type Connections = z.infer<typeof Connections>
