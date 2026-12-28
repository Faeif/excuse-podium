import type { Locale, PushNotificationEvent } from '@ep/contracts'
import enNotifications from '../../../../packages/i18n/messages/en/notifications.json' with {
  type: 'json',
}
import thNotifications from '../../../../packages/i18n/messages/th/notifications.json' with {
  type: 'json',
}

type PushTemplateKey = keyof typeof thNotifications.push
type PushCatalog = Record<PushTemplateKey, { title: string; body: string }>

// Exhaustive Record<Locale, PushCatalog>: adding a new locale to @ep/contracts forces adding its catalog here.
const CATALOGS: Record<Locale, PushCatalog> = {
  th: thNotifications.push,
  en: enNotifications.push,
}

const MAX_PARAM_LEN = 48

function cleanParam(raw: string | number): string {
  // Strip C0/C1 control characters and newlines so lock-screen copy stays clean and single-line.
  let out = ''
  for (const ch of String(raw)) {
    const code = ch.charCodeAt(0)
    if (code >= 0x20 && code !== 0x7f) out += ch
  }
  return out.trim().slice(0, MAX_PARAM_LEN)
}

function interpolate(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    key in params ? cleanParam(params[key] ?? '') : '',
  )
}

/**
 * Renders a typed PushNotificationEvent into localized { title, body } from @ep/i18n.
 * Late-bound at delivery time so each subscriber device receives its own chosen language.
 */
export function renderPushNotification(
  locale: Locale,
  event: PushNotificationEvent,
): { title: string; body: string } {
  const catalog = CATALOGS[locale] ?? CATALOGS.th
  const template = catalog[event.kind]

  switch (event.kind) {
    case 'challenge_reply':
      return {
        title: interpolate(template.title, { responderName: event.responderName }),
        body: template.body,
      }
    case 'voice_ready':
      return {
        title: interpolate(template.title, { voiceName: event.voiceName }),
        body: template.body,
      }
    case 'story_review_approved':
    case 'story_review_changes':
      return {
        title: interpolate(template.title, { storyTitle: event.storyTitle }),
        body: template.body,
      }
    case 'story_milestone':
      return {
        title: interpolate(template.title, {
          storyTitle: event.storyTitle,
          playCount: event.playCount,
        }),
        body: template.body,
      }
    case 'inbox_message':
      return {
        title: interpolate(template.title, { characterName: event.characterName }),
        body: template.body,
      }
    case 'daily_reminder':
      return {
        title: template.title,
        body: template.body,
      }
  }
}
