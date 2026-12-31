import { createHash } from 'node:crypto'
import sharp from 'sharp'

export type ImageUploadPreset = 'avatar' | 'banner' | 'post-image' | 'story-ref'

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024
const MAX_INPUT_PIXELS = 36_000_000

const PRESET_SPECS: Record<
  ImageUploadPreset,
  { width: number; height: number; fit: 'cover' | 'inside'; quality: number }
> = {
  avatar: { width: 512, height: 512, fit: 'cover', quality: 82 },
  banner: { width: 1600, height: 520, fit: 'cover', quality: 82 },
  'post-image': { width: 1440, height: 1440, fit: 'inside', quality: 82 },
  'story-ref': { width: 1024, height: 1024, fit: 'inside', quality: 84 },
}

export interface ProcessedImageResult {
  buffer: Uint8Array
  sha256: string
  bytes: number
  width: number
  height: number
  blurDataUrl: string
}

/**
 * Zero-trust image sanitizer & WebP compressor:
 * - Decodes raw bytes with sharp (rejects invalid/spoofed Content-Type & decompression bombs).
 * - Auto-rotates and strips ALL EXIF/GPS/camera metadata (PDPA safe).
 * - Resizes to exact target dimensions, encodes as WebP, produces a tiny 20x20 LQIP blur placeholder,
 *   and hashes normalized bytes for immutable GCS CAS deduplication.
 */
export async function processUploadedImage(
  raw: Uint8Array,
  preset: ImageUploadPreset,
): Promise<ProcessedImageResult> {
  if (raw.byteLength === 0 || raw.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error('IMAGE_TOO_LARGE')
  }
  const spec = PRESET_SPECS[preset]
  const pipeline = sharp(Buffer.from(raw), {
    limitInputPixels: MAX_INPUT_PIXELS,
    failOn: 'error',
  })
  const metadata = await pipeline.metadata()
  if (!metadata.format || !['jpeg', 'png', 'webp', 'avif', 'gif'].includes(metadata.format)) {
    throw new Error('UNSUPPORTED_IMAGE_FORMAT')
  }

  const normalized = await pipeline
    .rotate()
    .resize(spec.width, spec.height, {
      fit: spec.fit,
      position: 'centre',
      withoutEnlargement: preset === 'post-image' || preset === 'story-ref',
    })
    .webp({ quality: spec.quality, effort: 4 })
    .toBuffer({ resolveWithObject: true })

  const lqip = await sharp(normalized.data)
    .resize(20, 20, { fit: 'inside' })
    .webp({ quality: 35 })
    .toBuffer()

  const outBytes = new Uint8Array(normalized.data)
  const sha256 = createHash('sha256').update(outBytes).digest('hex')
  return {
    buffer: outBytes,
    sha256,
    bytes: outBytes.byteLength,
    width: normalized.info.width,
    height: normalized.info.height,
    blurDataUrl: `data:image/webp;base64,${lqip.toString('base64')}`,
  }
}
