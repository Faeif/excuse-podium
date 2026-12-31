import {
  localeUrlPrefix,
  normalizeContentLocale,
  PLANNED_PUBLIC_LOCALES,
  resolveBcp47,
  resolveLocalizedText,
  Slug,
} from '@ep/contracts'
import {
  getCatalogEpisodeById,
  getCatalogSagaPublicEpisode,
  listCatalogSagaSummaries,
  listCatalogSummaries,
  listUnchainedCatalogSummaries,
} from '@ep/scenarios'
import type { Hono } from 'hono'
import manifest from '../../../../packages/assets/manifest.json' with { type: 'json' }

const ASSETS = manifest as Record<string, { src: Record<string, string> }>

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function assetAbsoluteUrl(origin: string, assetId: string | undefined): string {
  if (!assetId) return `${origin}/files/brand/pwa/apple-touch-icon-180.png`
  const entry = ASSETS[assetId]
  const path = entry?.src['1024'] ?? entry?.src['512'] ?? Object.values(entry?.src ?? {})[0]
  if (!path) return `${origin}/files/brand/pwa/apple-touch-icon-180.png`
  return `${origin}/${path.replace(/^\/+/, '')}`
}

function findSummary(id: string) {
  return (
    listCatalogSagaSummaries().find((s) => s.id === id) ??
    listUnchainedCatalogSummaries().find((s) => s.id === id) ??
    listCatalogSummaries().find((s) => s.id === id) ??
    null
  )
}

function renderOgHtml(params: {
  origin: string
  locale: string
  pathSuffix: string
  title: string
  description: string
  imageUrl: string
}): string {
  const bcp47 = resolveBcp47(params.locale)
  const prefix = localeUrlPrefix(normalizeContentLocale(params.locale) ?? 'th')
  const canonical = `${params.origin}/${prefix}${params.pathSuffix}`
  const hreflangs = PLANNED_PUBLIC_LOCALES.map(
    (loc) =>
      `<link rel="alternate" hreflang="${escapeHtml(resolveBcp47(loc))}" href="${escapeHtml(`${params.origin}/${localeUrlPrefix(loc)}${params.pathSuffix}`)}" />`,
  ).join('\n    ')

  const t = escapeHtml(params.title)
  const d = escapeHtml(params.description)
  const img = escapeHtml(params.imageUrl)
  const can = escapeHtml(canonical)

  return `<!doctype html>
<html lang="${escapeHtml(bcp47)}">
  <head>
    <meta charset="UTF-8" />
    <title>${t}</title>
    <meta name="description" content="${d}" />
    <link rel="canonical" href="${can}" />
    ${hreflangs}
    <link rel="alternate" hreflang="x-default" href="${escapeHtml(`${params.origin}/en${params.pathSuffix}`)}" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="${escapeHtml(bcp47.replace('-', '_'))}" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:image" content="${img}" />
    <meta property="og:url" content="${can}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />
    <meta name="twitter:image" content="${img}" />
  </head>
  <body>
    <main>
      <h1>${t}</h1>
      <p>${d}</p>
      <a href="${can}">${t}</a>
    </main>
  </body>
</html>`
}

const DEFAULT_EXPLORE_META = {
  title: 'Excuse Podium — Interactive Manhwa & AI-Directed Visual Novels',
  description:
    'Play 145+ branching romance, fantasy, and open-world stories with a live AI Director, expressive visuals, and highlight clips.',
}

const EXPLORE_META: Record<string, { title: string; description: string }> = {
  th: {
    title: 'Excuse Podium — เลือกเรื่องมังฮวา & โลกอิสระเล่นกับ AI ผู้กำกับสด',
    description:
      'สำรวจนิยายภาพ โรแมนซ์ แฟนตาซี และโลกอิสระกว่า 145 เรื่อง เล่นตอบอิสระหลายฉากจบ พร้อมเสียงและมุมกล้องระดับภาพยนตร์',
  },
  en: {
    title: 'Excuse Podium — Interactive Manhwa & AI-Directed Visual Novels',
    description:
      'Play 145+ branching romance, fantasy, and open-world stories with a live AI Director, expressive visuals, and highlight clips.',
  },
  id: {
    title: 'Excuse Podium — Novel Visual & Manhwa Interaktif bersama Sutradara AI',
    description:
      'Jelajahi 145+ cerita romantis, fantasi, dan dunia bebas dengan banyak akhir cerita.',
  },
  vi: {
    title: 'Excuse Podium — Truyện Tương Tác & Manhwa cùng Đạo Diễn AI',
    description: 'Khám phá hơn 145 câu chuyện tình cảm, kỳ ảo với nhiều nhánh kết thúc sống động.',
  },
  es: {
    title: 'Excuse Podium — Novelas Visuales y Manhwa Interactivos con IA',
    description:
      'Explora más de 145 historias de romance, fantasía y mundos libres con múltiples finales.',
  },
  'pt-BR': {
    title: 'Excuse Podium — Romances Interativos e Manhwa com Diretor IA',
    description:
      'Explore mais de 145 histórias ramificadas com visuais cinematográficos e múltiplos finais.',
  },
  'zh-TW': {
    title: 'Excuse Podium — 互動韓漫與 AI 導演即時視覺小說',
    description: '探索超過 145 部戀愛、奇幻與自由世界故事，體驗多重結局與電影級運鏡。',
  },
  ko: {
    title: 'Excuse Podium — AI 디렉터와 즐기는 인터랙티브 웹소설·로판',
    description:
      '145편 이상의 로맨스·판타지·자유 세계 이야기를 실시간 AI 연출과 멀티 엔딩으로 플레이하세요.',
  },
  ja: {
    title: 'Excuse Podium — AIディレクターと紡ぐインタラクティブ物語',
    description:
      '145作品以上の恋愛・ファンタジー・マルチエンディング物語をリアルタイム演出で体験。',
  },
}

/**
 * Lightweight crawler-only OG / hreflang endpoint so LINE, KakaoTalk, Discord, X, Naver, and Google
 * receive rich localized metadata without adding full SSR complexity to the game SPA.
 */
export function registerOgRoutes(app: Hono<{ Variables: { requestId: string } }>) {
  app.get('/api/og/:locale/episodes', (c) => {
    const loc = normalizeContentLocale(c.req.param('locale')) ?? 'th'
    const meta = EXPLORE_META[loc] ?? DEFAULT_EXPLORE_META
    const proto = c.req.header('x-forwarded-proto') || 'https'
    const host = c.req.header('x-forwarded-host') || c.req.header('host') || 'excusepodium.app'
    const origin = `${proto}://${host}`
    const html = renderOgHtml({
      origin,
      locale: loc,
      pathSuffix: '/episodes',
      title: meta.title,
      description: meta.description,
      imageUrl: assetAbsoluteUrl(origin, 'poster.saga-02-velvet-contract-cover'),
    })
    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
      },
    })
  })

  app.get('/api/og/:locale/stories/:id', (c) => {
    const loc = normalizeContentLocale(c.req.param('locale')) ?? 'th'
    const idParsed = Slug.safeParse(c.req.param('id'))
    if (!idParsed.success) return c.text('Not found', 404)

    const summary = findSummary(idParsed.data)
    const ep = getCatalogSagaPublicEpisode(idParsed.data) ?? getCatalogEpisodeById(idParsed.data)
    if (!summary && !ep) return c.text('Not found', 404)

    const title = resolveLocalizedText(
      {
        ...(summary?.localized
          ? Object.fromEntries(Object.entries(summary.localized).map(([k, v]) => [k, v.title]))
          : {}),
        th: summary?.titleTh ?? ep?.titleTh,
        en: summary?.titleEn ?? ep?.titleEn,
      },
      loc,
    )
    const description = resolveLocalizedText(
      {
        ...(summary?.localized
          ? Object.fromEntries(Object.entries(summary.localized).map(([k, v]) => [k, v.hook]))
          : {}),
        th: summary?.hookTh ?? ep?.hookTh,
        en: summary?.hookEn ?? ep?.hookEn,
      },
      loc,
    )
    const cover =
      summary?.primaryBackdropId ??
      (ep && 'primaryBackdropId' in ep ? ep.primaryBackdropId : undefined)
    const proto = c.req.header('x-forwarded-proto') || 'https'
    const host = c.req.header('x-forwarded-host') || c.req.header('host') || 'excusepodium.app'
    const origin = `${proto}://${host}`

    const html = renderOgHtml({
      origin,
      locale: loc,
      pathSuffix: `/stories/${idParsed.data}`,
      title: `${title} — Excuse Podium`,
      description,
      imageUrl: assetAbsoluteUrl(origin, cover),
    })
    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
      },
    })
  })
}
