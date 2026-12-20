export type InAppBrowserKind = 'line' | 'instagram' | 'facebook' | 'tiktok' | null

/**
 * Detect LINE / Instagram / Facebook / TikTok in-app WebViews where WebRTC & MediaRecorder
 * microphone capture frequently fails (ROADMAP A11).
 */
export function detectInAppBrowser(userAgent: string): InAppBrowserKind {
  if (!userAgent) return null
  if (/\bLine\//i.test(userAgent)) return 'line'
  if (/\bInstagram\b/i.test(userAgent)) return 'instagram'
  if (/\bFBAN\b|\bFBAV\b/i.test(userAgent)) return 'facebook'
  if (/\bBytedanceWebview\b|\bTikTok\b/i.test(userAgent)) return 'tiktok'
  return null
}

export function getInAppBrowserBannerText(kind: InAppBrowserKind): string | null {
  if (!kind) return null
  const appName =
    kind === 'line'
      ? 'LINE'
      : kind === 'instagram'
        ? 'Instagram'
        : kind === 'facebook'
          ? 'Facebook'
          : 'TikTok'
  return `กำลังเปิดผ่านเบราว์เซอร์ใน ${appName} — แนะนำกด "เปิดใน Safari / Chrome" เพื่อให้ไมค์อัดเสียงติด 100%`
}
