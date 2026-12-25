// Rebuilds packages/assets from Purist: downloads each renamed hash, writes resized WebP and manifest.json.
// `--new` keeps every picture that is already there and only builds the ids the manifest lacks.
// A hash stands for one id, for `{ id, clean }` when its background is not quite empty, or for a
// sheet: a list of ids, three in a row, that are cut out one by one.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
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
  prop: [160, 480],
}
const SHEET_COLUMNS = 3
/** Alpha below the first is dust, above the second is solid. */
const DUST = [70, 200]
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

/** Drops the dust around a drawing and cuts it down to what is left. */
async function cutOut(/** @type {import('sharp').Sharp} */ picture) {
  const { data, info } = await picture.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  const [none = 0, solid = 255] = DUST
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let i = 3; i < data.length; i += 4) {
    const alpha = data[i] ?? 0
    data[i] = Math.max(0, Math.min(255, Math.round(((alpha - none) / (solid - none)) * 255)))
    if (data[i] === 0) continue
    const at = (i - 3) / 4
    const [x, y] = [at % width, Math.floor(at / width)]
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  if (right < 0) throw new Error('nothing is drawn here')
  const box = { left, top, width: right - left + 1, height: bottom - top + 1 }
  return { data, raw: { width, height, channels: /** @type {const} */ (4) }, box }
}

/** @typedef {string | string[] | { id: string, clean: true }} Drawn */
const idsOf = (/** @type {Drawn} */ drawn) =>
  typeof drawn === 'string' ? [drawn] : Array.isArray(drawn) ? drawn : [drawn.id]

/**
 * Every picture a downloaded file holds.
 * @returns {AsyncGenerator<{ id: string, picture: import('sharp').Sharp }, void>}
 */
async function* picturesIn(
  /** @type {string} */ path,
  /** @type {Drawn} */ drawn,
  /** @type {(id: string) => boolean} */ isWanted,
) {
  if (typeof drawn === 'string') return yield { id: drawn, picture: sharp(path) }
  if (!Array.isArray(drawn)) {
    const { data, raw } = await cutOut(sharp(path))
    return yield { id: drawn.id, picture: sharp(data, { raw }) }
  }
  const { width = 0 } = await sharp(path).metadata()
  const cell = Math.floor(width / SHEET_COLUMNS)
  for (const [i, id] of drawn.entries()) {
    if (!isWanted(id)) continue
    const [column, row] = [i % SHEET_COLUMNS, Math.floor(i / SHEET_COLUMNS)]
    const at = { left: column * cell, top: row * cell, width: cell, height: cell }
    const { data, raw, box } = await cutOut(sharp(path).extract(at))
    const trimmed = await sharp(data, { raw }).extract(box).png().toBuffer()
    yield { id, picture: sharp(trimmed) }
  }
}

function widthsFor(/** @type {string} */ id, /** @type {number} */ width) {
  const kind = kindOf(id)
  const widths = WIDTHS[/** @type {keyof typeof WIDTHS} */ (kind)]
  if (!widths) throw new Error(`${id}: unknown kind "${kind}"`)
  const fitting = widths.filter((w) => w <= width)
  // Things are cut to their outline, so few of them are as wide as the largest size.
  const isShort = kind === 'prop' && fitting.length < widths.length
  return fitting.length === 0 || isShort ? [...fitting, width] : fitting
}

async function writeSizes(
  /** @type {string} */ stageDir,
  /** @type {string} */ id,
  /** @type {import('sharp').Sharp} */ picture,
) {
  const kind = kindOf(id)
  const { width = 0, height = 0 } = await picture.metadata()
  if (width <= 0) throw new Error(`${id}: invalid source width ${width}`)
  /** @type {Record<string, string>} */
  const src = {}
  for (const w of widthsFor(id, width)) {
    const sub = `${kind}/${id.slice(kind.length + 1)}@${w}.webp`
    const outPath = join(stageDir, sub)
    mkdirSync(dirname(outPath), { recursive: true })
    await picture.clone().resize({ width: w }).webp({ quality: QUALITY }).toFile(outPath)
    src[w] = `files/${sub}`
  }
  return { kind, width, height, src }
}

async function build(/** @type {boolean} */ onlyNew) {
  /** @type {Record<string, Drawn>} */
  const renames = JSON.parse(readFileSync(join(ROOT, 'scripts/asset-renames.json'), 'utf8'))
  const ids = Object.values(renames).flatMap(idsOf)
  const twice = ids.find((id, i) => ids.indexOf(id) !== i)
  if (twice) throw new Error(`duplicate asset id in asset-renames.json: ${twice}`)

  const targetDir = join(OUT, 'public/files')
  const stageDir = join(OUT, 'public/files.tmp')
  rmSync(stageDir, { recursive: true, force: true })
  if (onlyNew) cpSync(targetDir, stageDir, { recursive: true })
  mkdirSync(stageDir, { recursive: true })

  /** @type {Record<string, Awaited<ReturnType<typeof writeSizes>>>} */
  const manifest = onlyNew ? JSON.parse(readFileSync(join(OUT, 'manifest.json'), 'utf8')) : {}
  const isWanted = (/** @type {string} */ id) => !Object.hasOwn(manifest, id)
  try {
    for (const [hash, drawn] of Object.entries(renames)) {
      if (!idsOf(drawn).some(isWanted)) continue
      for await (const { id, picture } of picturesIn(await ensureRaw(hash), drawn, isWanted)) {
        manifest[id] = await writeSizes(stageDir, id, picture)
      }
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

if (process.argv[1] === fileURLToPath(import.meta.url)) await build(process.argv.includes('--new'))
