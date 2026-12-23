// Rebuilds packages/assets from Purist: downloads each renamed hash, writes resized WebP and manifest.json.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const RAW = join(ROOT, 'docs/research/assets-raw')
const OUT = join(ROOT, 'packages/assets')
const WIDTHS = {
  sticker: [128, 256],
  avatar: [256, 512, 1024],
  backdrop: [768, 1536],
  cast: [512, 1024],
  character: [512, 1024],
  poster: [512, 1024],
}
const QUALITY = 82
const FETCH_TIMEOUT_MS = 30_000

export const kindOf = (/** @type {string} */ id) => id.split('.')[0] ?? ''

async function ensureRaw(/** @type {string} */ hash) {
  const path = join(RAW, hash)
  if (existsSync(path)) return path
  const res = await fetch(`https://purist.design/a/${hash}`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`download ${hash}: HTTP ${res.status}`)
  mkdirSync(RAW, { recursive: true })
  const tmp = `${path}.tmp`
  writeFileSync(tmp, Buffer.from(await res.arrayBuffer()))
  renameSync(tmp, path)
  return path
}

async function build() {
  /** @type {Record<string, string>} */
  const renames = JSON.parse(readFileSync(join(ROOT, 'scripts/asset-renames.json'), 'utf8'))
  const seenIds = new Set()
  for (const id of Object.values(renames)) {
    if (seenIds.has(id)) throw new Error(`duplicate asset id in asset-renames.json: ${id}`)
    seenIds.add(id)
  }

  const targetDir = join(OUT, 'public/files')
  const stageDir = join(OUT, 'public/files.tmp')
  rmSync(stageDir, { recursive: true, force: true })
  mkdirSync(stageDir, { recursive: true })

  /** @type {Record<string, { kind: string, width: number, height: number, src: Record<string, string> }>} */
  const manifest = {}
  try {
    for (const [hash, id] of Object.entries(renames)) {
      const kind = kindOf(id)
      const widths = WIDTHS[/** @type {keyof typeof WIDTHS} */ (kind)]
      if (!widths) throw new Error(`${id}: unknown kind "${kind}"`)
      const input = sharp(await ensureRaw(hash))
      const { width = 0, height = 0 } = await input.metadata()
      if (width <= 0) throw new Error(`${id}: invalid source width ${width}`)
      const chosen = widths.filter((w) => w <= width)
      const targets = chosen.length > 0 ? chosen : [width]
      /** @type {Record<string, string>} */
      const src = {}
      for (const w of targets) {
        const sub = `${kind}/${id.slice(kind.length + 1)}@${w}.webp`
        const outPath = join(stageDir, sub)
        mkdirSync(dirname(outPath), { recursive: true })
        await input.clone().resize({ width: w }).webp({ quality: QUALITY }).toFile(outPath)
        src[w] = `files/${sub}`
      }
      manifest[id] = { kind, width, height, src }
    }
  } catch (err) {
    rmSync(stageDir, { recursive: true, force: true })
    throw err
  }

  rmSync(targetDir, { recursive: true, force: true })
  renameSync(stageDir, targetDir)
  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)))
  writeFileSync(join(OUT, 'manifest.json'), `${JSON.stringify(sorted, null, 2)}\n`)
  console.log(`${Object.keys(sorted).length} assets written`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build()
