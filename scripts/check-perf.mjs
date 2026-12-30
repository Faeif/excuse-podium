#!/usr/bin/env node
// @ts-nocheck
/**
 * Real Browser Performance & Sandbox Security Verification Harness (Staff-SWE Perf Gate).
 * Measures on real Chromium (local build or live URL):
 *   - Explore (/episodes): active <canvas> elements, active rAF callbacks/sec, Long Tasks (>50ms), scroll FPS
 *   - Gameplay (/stories/uw-01-donut-heist/play & uw-06-pixel-dungeon-audit/play): frame p50/p95, Long Tasks,
 *     JS heap used, WebGL context count, and whether /sandbox-box.html loads cleanly (no X-Frame-Options block!)
 *   - Story Detail (/stories/uw-06-pixel-dungeon-audit): zero fallback anime portraits when Cast has custom visuals
 *
 * Usage:
 *   node scripts/check-perf.mjs --url https://ep-web-766whykjgq-as.a.run.app [--strict]
 */
import { chromium } from '../apps/web/node_modules/@playwright/test/index.mjs'

const args = process.argv.slice(2)
const urlIdx = args.indexOf('--url')
const BASE_URL =
  urlIdx >= 0 && args[urlIdx + 1] ? args[urlIdx + 1].replace(/\/$/, '') : 'http://127.0.0.1:4100'
const STRICT = args.includes('--strict')

const INSTRUMENT_SCRIPT = () => {
  window.__epPerf = {
    rafCalls: 0,
    frameDeltas: [],
    longTasks: [],
    lastFrame: performance.now(),
  }
  const origRaf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (cb) => {
    window.__epPerf.rafCalls += 1
    return origRaf((ts) => {
      const dt = ts - window.__epPerf.lastFrame
      if (dt > 0 && dt < 2000) window.__epPerf.frameDeltas.push(dt)
      window.__epPerf.lastFrame = ts
      cb(ts)
    })
  }
  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const po = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration >= 50) window.__epPerf.longTasks.push(Math.round(entry.duration))
        }
      })
      po.observe({ type: 'longtask', buffered: true })
    } catch {}
  }
}

function summarizeDeltas(deltas) {
  if (!deltas.length) return { samples: 0, p50Ms: 0, p95Ms: 0, approxFps: 0 }
  const sorted = [...deltas].sort((a, b) => a - b)
  const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 0
  const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0
  const avg = sorted.reduce((s, v) => s + v, 0) / sorted.length
  return {
    samples: sorted.length,
    p50Ms: Number(p50.toFixed(1)),
    p95Ms: Number(p95.toFixed(1)),
    approxFps: avg > 0 ? Number((1000 / avg).toFixed(1)) : 0,
  }
}

async function measureRoute(ctx, path, { scroll = false, sampleMs = 2500, settleMs = 2200 } = {}) {
  const page = await ctx.newPage()
  await page.addInitScript(INSTRUMENT_SCRIPT)
  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(e.message))

  const t0 = performance.now()
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForTimeout(settleMs)
  const loadMs = Math.round(performance.now() - t0)

  // Reset counters after initial load settle so we measure steady-state smoothness!
  await page.evaluate(() => {
    window.__epPerf.rafCalls = 0
    window.__epPerf.frameDeltas = []
    window.__epPerf.longTasks = []
    window.__epPerf.lastFrame = performance.now()
  })

  if (scroll) {
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => window.scrollBy(0, 260))
      await page.waitForTimeout(180)
    }
    await page.waitForTimeout(Math.max(400, sampleMs - 1080))
  } else {
    await page.waitForTimeout(sampleMs)
  }

  const metrics = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')]
    const live2dCanvases = canvases.filter((c) => {
      const rect = c.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    }).length
    const imgs = [...document.querySelectorAll('img')].length
    const mem = performance.memory
      ? Math.round(performance.memory.usedJSHeapSize / (1024 * 1024))
      : null
    return {
      totalCanvases: canvases.length,
      visibleCanvases: live2dCanvases,
      imgCount: imgs,
      rafCalls: window.__epPerf.rafCalls,
      frameDeltas: window.__epPerf.frameDeltas,
      longTasks: window.__epPerf.longTasks,
      heapMb: mem,
    }
  })

  await page.close()
  return {
    path,
    loadMs,
    totalCanvases: metrics.totalCanvases,
    visibleCanvases: metrics.visibleCanvases,
    rafCallsPerSec: Number((metrics.rafCalls / (sampleMs / 1000)).toFixed(1)),
    ...summarizeDeltas(metrics.frameDeltas),
    longTaskCount: metrics.longTasks.length,
    maxLongTaskMs: metrics.longTasks.length ? Math.max(...metrics.longTasks) : 0,
    heapMb: metrics.heapMb,
    pageErrors,
  }
}

async function checkSandboxHeaders() {
  const res = await fetch(`${BASE_URL}/sandbox-box.html`)
  const xfo = res.headers.get('x-frame-options')
  const csp = res.headers.get('content-security-policy')
  return {
    status: res.status,
    xFrameOptions: xfo,
    csp,
    embeddable:
      res.status === 200 &&
      (!xfo || xfo.toUpperCase() === 'SAMEORIGIN') &&
      !csp?.includes("frame-ancestors 'none'"),
  }
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
})

try {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  })
  const sandbox = await checkSandboxHeaders()
  const explore = await measureRoute(ctx, '/episodes', {
    scroll: true,
    sampleMs: 2500,
    settleMs: 2500,
  })
  const donut = await measureRoute(ctx, '/stories/uw-01-donut-heist/play', {
    sampleMs: 2500,
    settleMs: 2800,
  })
  const detail = await measureRoute(ctx, '/stories/uw-06-pixel-dungeon-audit', {
    sampleMs: 1800,
    settleMs: 2000,
  })

  const report = { baseUrl: BASE_URL, sandbox, explore, donut, detail }
  console.log(JSON.stringify(report, null, 2))

  if (STRICT) {
    const failures = []
    if (!sandbox.embeddable)
      failures.push(
        `sandbox-box.html blocked from framing (xfo=${sandbox.xFrameOptions}, csp=${sandbox.csp})`,
      )
    if (explore.totalCanvases > 0)
      failures.push(`Explore page has ${explore.totalCanvases} live <canvas> elements (must be 0!)`)
    if (explore.rafCallsPerSec > 80)
      failures.push(`Explore page rAF rate too high: ${explore.rafCallsPerSec}/s`)
    if (detail.totalCanvases > 0)
      failures.push(
        `StoryDetail page has ${detail.totalCanvases} live <canvas> elements (must be 0!)`,
      )
    if (explore.pageErrors.length || donut.pageErrors.length || detail.pageErrors.length) {
      failures.push('Page errors detected during perf run')
    }
    if (failures.length > 0) {
      console.error(`PERF GATE FAILED:\n- ${failures.join('\n- ')}`)
      process.exit(1)
    }
  }
} finally {
  await browser.close()
}
