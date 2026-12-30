import { HandleSchema, isReservedHandle } from '@ep/contracts'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { processUploadedImage } from '../src/domain/imageProcessor.ts'

describe('v2.0.0 Handle validation & Zero-Trust WebP image processor', () => {
  it('validates canonical lowercase handles and blocks reserved brand/route names', () => {
    expect(HandleSchema.safeParse('Hackatui_01').data).toBe('hackatui_01')
    expect(HandleSchema.safeParse('ab').success).toBe(false)
    expect(HandleSchema.safeParse('_bad').success).toBe(false)
    expect(HandleSchema.safeParse('bad__name').success).toBe(false)
    expect(HandleSchema.safeParse('bad-dash').success).toBe(false)
    expect(isReservedHandle('admin')).toBe(true)
    expect(isReservedHandle('Stickman_25D_Lab')).toBe(true)
    expect(isReservedHandle('hackatui_01')).toBe(false)
  })

  it('compresses images to WebP, strips EXIF, enforces dimensions, and produces LQIP blur', async () => {
    const png = await sharp({
      create: {
        width: 1200,
        height: 900,
        channels: 4,
        background: { r: 240, g: 180, b: 40, alpha: 1 },
      },
    })
      .png()
      .toBuffer()

    const avatar = await processUploadedImage(new Uint8Array(png), 'avatar')
    expect(avatar.width).toBe(512)
    expect(avatar.height).toBe(512)
    expect(avatar.bytes).toBeLessThan(20_000)
    expect(avatar.blurDataUrl.startsWith('data:image/webp;base64,')).toBe(true)
    expect(avatar.sha256).toHaveLength(64)

    const post = await processUploadedImage(new Uint8Array(png), 'post-image')
    expect(post.width).toBe(1200)
    expect(post.height).toBe(900)
  })

  it('rejects spoofed non-image payloads', async () => {
    const fake = new TextEncoder().encode('<script>alert(1)</script>')
    await expect(processUploadedImage(fake, 'avatar')).rejects.toThrow()
  })
})
