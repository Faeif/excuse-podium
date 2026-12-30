import { describe, expect, it } from 'vitest'
import { MAX_CHARACTER_TRIS, validateGlbBuffer } from '../src/domain/glbValidator.ts'

function buildTestGlb(manifest: Record<string, unknown>): Uint8Array {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(manifest))
  const pad = (4 - (jsonBytes.byteLength % 4)) % 4
  const chunkLen = jsonBytes.byteLength + pad
  const totalLen = 12 + 8 + chunkLen
  const out = new Uint8Array(totalLen)
  const view = new DataView(out.buffer)
  view.setUint32(0, 0x46546c67, true) // glTF
  view.setUint32(4, 2, true)
  view.setUint32(8, totalLen, true)
  view.setUint32(12, chunkLen, true)
  view.setUint32(16, 0x4e4f534a, true) // JSON
  out.set(jsonBytes, 20)
  for (let i = 0; i < pad; i++) out[20 + jsonBytes.byteLength + i] = 0x20
  return out
}

describe('Enterprise GLB / VRM Binary Ingest Validator (v1.9.0)', () => {
  it('accepts valid self-contained .glb and detects VRM + morph targets + triangle counts', () => {
    const glb = buildTestGlb({
      asset: { version: '2.0' },
      extensionsUsed: ['VRMC_vrm', 'KHR_draco_mesh_compression'],
      accessors: [{ count: 3000 }],
      meshes: [
        { primitives: [{ indices: 0, mode: 4, targets: [{ POSITION: 0 }, { POSITION: 0 }] }] },
      ],
    })
    const res = validateGlbBuffer(glb)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.info.format).toBe('vrm')
      expect(res.info.triCount).toBe(1000)
      expect(res.info.morphTargetCount).toBe(2)
      expect(res.info.hasDraco).toBe(true)
      expect(res.info.sha256).toHaveLength(64)
    }
  })

  it('rejects external buffer/image URIs (SSRF & hotlink guard)', () => {
    const evil = buildTestGlb({
      asset: { version: '2.0' },
      images: [{ uri: 'https://evil.example/leak.png' }],
    })
    const res = validateGlbBuffer(evil)
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.code).toBe('GLB_EXTERNAL_URI')
  })

  it('enforces strict character triangle budget (<= 50,000 tris)', () => {
    const heavy = buildTestGlb({
      asset: { version: '2.0' },
      accessors: [{ count: (MAX_CHARACTER_TRIS + 100) * 3 }],
      meshes: [{ primitives: [{ indices: 0, mode: 4 }] }],
    })
    const res = validateGlbBuffer(heavy)
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.code).toBe('GLB_TRI_LIMIT')
  })

  it('rejects non-glTF binary payloads cleanly', () => {
    const fake = new TextEncoder().encode('not-a-real-glb-file-at-all-123456')
    const res = validateGlbBuffer(fake)
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.code).toBe('GLB_BAD_HEADER')
  })
})
