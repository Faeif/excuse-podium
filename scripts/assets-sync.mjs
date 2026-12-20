// Rebuilds packages/assets from Purist: downloads each renamed hash, writes resized WebP and manifest.json.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const RAW = join(ROOT, 'docs/research/assets-raw')
const OUT = join(ROOT, 'packages/assets')
const WIDTHS = {
  sticker: [128, 256],
  avatar: [256, 512],
  backdrop: [768, 1536],
  cast: [512, 1024],
  character: [512, 1024],
  poster: [512, 1024],
}
const QUALITY = 82

export const kindOf = (/** @type {string} */ id) => id.split('.')[0] ?? ''

async function ensureRaw(/** @type {string} */ hash) {
  const path = join(RAW, hash)
  if (existsSync(path)) return path
  const res = await fetch(`https://purist.design/a/${hash}`)
  if (!res.ok) throw new Error(`download ${hash}: HTTP ${res.status}`)
  mkdirSync(RAW, { recursive: true })
  writeFileSync(path, Buffer.from(await res.arrayBuffer()))
  return path
}

async function build() {
  /** @type {Record<string, string>} */
  const renames = JSON.parse(readFileSync(join(ROOT, 'scripts/asset-renames.json'), 'utf8'))
  rmSync(join(OUT, 'public/files'), { recursive: true, force: true })
  /** @type {Record<string, { kind: string, width: number, height: number, src: Record<string, string> }>} */
  const manifest = {}
  for (const [hash, id] of Object.entries(renames)) {
    const kind = kindOf(id)
    const widths = WIDTHS[/** @type {keyof typeof WIDTHS} */ (kind)]
    if (!widths) throw new Error(`${id}: unknown kind "${kind}"`)
    const input = sharp(await ensureRaw(hash))
    const { width = 0, height = 0 } = await input.metadata()
    /** @type {Record<string, string>} */
    const src = {}
    for (const w of widths.filter((w) => w <= width)) {
      const rel = `files/${kind}/${id.slice(kind.length + 1)}@${w}.webp`
      mkdirSync(dirname(join(OUT, 'public', rel)), { recursive: true })
      await input
        .clone()
        .resize({ width: w })
        .webp({ quality: QUALITY })
        .toFile(join(OUT, 'public', rel))
      src[w] = rel
    }
    manifest[id] = { kind, width, height, src }
  }
  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)))
  writeFileSync(join(OUT, 'manifest.json'), `${JSON.stringify(sorted, null, 2)}\n`)
  console.log(`${Object.keys(sorted).length} assets written`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build()
