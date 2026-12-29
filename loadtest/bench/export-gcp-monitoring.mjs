#!/usr/bin/env node
// Exports real GCP Cloud Monitoring time-series for Excuse Podium Cloud Run & Pub/Sub services.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const PROJECT = process.env.GCP_PROJECT || 'excuse-podium-sda-240229'
const WINDOW_MINUTES = Number(process.env.WINDOW_MINUTES || 45)
const OUT_FILE =
  process.env.OUT_FILE || 'docs/reports/benchmarks/2026-12-29/raw/gcp-monitoring-timeseries.json'

function getAccessToken() {
  return execFileSync('gcloud', ['auth', 'print-access-token'], {
    encoding: 'utf8',
    env: {
      ...process.env,
      CLOUDSDK_METRICS_ENVIRONMENT: `${process.env.CLOUDSDK_METRICS_ENVIRONMENT ? `${process.env.CLOUDSDK_METRICS_ENVIRONMENT} ` : ''}datacloud.antigravity`,
    },
  }).trim()
}

async function queryMetric(token, filter, aligner, reducer, groupBy, startIso, endIso) {
  const params = new URLSearchParams({
    filter,
    'interval.startTime': startIso,
    'interval.endTime': endIso,
    'aggregation.alignmentPeriod': '60s',
    'aggregation.perSeriesAligner': aligner,
    'aggregation.crossSeriesReducer': reducer,
  })
  for (const field of groupBy) {
    params.append('aggregation.groupByFields', field)
  }
  const url = `https://monitoring.googleapis.com/v3/projects/${PROJECT}/timeSeries?${params.toString()}`
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) {
    const txt = await res.text()
    console.warn(`[GCP Monitoring] Query failed (${res.status}): ${txt.slice(0, 200)}`)
    return []
  }
  const data = await res.json()
  return data.timeSeries || []
}

function seriesToMap(seriesList, startMs, labelKey, multiplier = 1) {
  const out = {}
  for (const s of seriesList) {
    const name = s.resource?.labels?.[labelKey] || s.metric?.labels?.[labelKey] || 'unknown'
    const pts = (s.points || [])
      .map((p) => {
        const tsMs = new Date(p.interval.endTime).getTime()
        const rawVal =
          p.value?.doubleValue ??
          (p.value?.int64Value !== undefined ? Number(p.value.int64Value) : 0)
        return {
          tMin: Math.round(((tsMs - startMs) / 60000) * 10) / 10,
          val: Math.round(rawVal * multiplier * 100) / 100,
          ts: p.interval.endTime,
        }
      })
      .sort((a, b) => a.tMin - b.tMin)
    if (pts.length) out[name] = pts
  }
  return out
}

async function main() {
  const endMs = Date.now()
  const startMs = endMs - WINDOW_MINUTES * 60_000
  const startIso = new Date(startMs).toISOString()
  const endIso = new Date(endMs).toISOString()
  const token = getAccessToken()

  const [instSeries, cpuSeries, memSeries, pubsubSeries] = await Promise.all([
    queryMetric(
      token,
      'metric.type="run.googleapis.com/container/instance_count" AND resource.type="cloud_run_revision" AND metric.label.state="active"',
      'ALIGN_MAX',
      'REDUCE_SUM',
      ['resource.label.service_name'],
      startIso,
      endIso,
    ),
    queryMetric(
      token,
      'metric.type="run.googleapis.com/container/cpu/utilizations" AND resource.type="cloud_run_revision"',
      'ALIGN_PERCENTILE_95',
      'REDUCE_MAX',
      ['resource.label.service_name'],
      startIso,
      endIso,
    ),
    queryMetric(
      token,
      'metric.type="run.googleapis.com/container/memory/utilizations" AND resource.type="cloud_run_revision"',
      'ALIGN_PERCENTILE_95',
      'REDUCE_MAX',
      ['resource.label.service_name'],
      startIso,
      endIso,
    ),
    queryMetric(
      token,
      'metric.type="pubsub.googleapis.com/subscription/num_undelivered_messages" AND resource.type="pubsub_subscription"',
      'ALIGN_MAX',
      'REDUCE_SUM',
      ['resource.label.subscription_id'],
      startIso,
      endIso,
    ),
  ])

  const result = {
    project: PROJECT,
    windowMinutes: WINDOW_MINUTES,
    startIso,
    endIso,
    instance_count: seriesToMap(instSeries, startMs, 'service_name', 1),
    cpu_p95: seriesToMap(cpuSeries, startMs, 'service_name', 100),
    mem_p95: seriesToMap(memSeries, startMs, 'service_name', 100),
    pubsub_undelivered: seriesToMap(pubsubSeries, startMs, 'subscription_id', 1),
  }

  writeFileSync(OUT_FILE, JSON.stringify(result, null, 2))
  console.log(
    `[GCP Monitoring] Exported ${Object.keys(result.instance_count).length} services -> ${OUT_FILE}`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
