import { createHash } from 'node:crypto'

export const MAX_GLB_BYTES = 15 * 1024 * 1024 // 15 MB
export const MAX_CHARACTER_TRIS = 50_000
export const MAX_STAGE_TRIS = 120_000
export const MAX_CODE_BUNDLE_BYTES = 512 * 1024 // 512 KB externalized SWE world bundle

const GLB_MAGIC = 0x46546c67 // 'glTF'
const GLB_VERSION = 2
const CHUNK_JSON = 0x4e4f534a // 'JSON'

export interface GlbInspection {
  format: 'glb' | 'vrm'
  bytes: number
  sha256: string
  triCount: number
  meshCount: number
  morphTargetCount: number
  hasDraco: boolean
}

export type GlbValidationResult =
  { ok: true; info: GlbInspection } | { ok: false; code: string; reason: string }

interface GltfAccessor {
  count?: number
}

interface GltfPrimitive {
  indices?: number
  mode?: number
  attributes?: Record<string, number>
  targets?: unknown[]
}

interface GltfJson {
  extensionsUsed?: string[]
  buffers?: { uri?: string }[]
  images?: { uri?: string }[]
  accessors?: GltfAccessor[]
  meshes?: { primitives?: GltfPrimitive[] }[]
}

function isExternalUri(uri: unknown): boolean {
  if (typeof uri !== 'string' || uri.trim().length === 0) return false
  // Allow only embedded base64 data URIs if any; reject http/https/file/relative paths (zero SSRF/hotlinks).
  return !uri.trim().toLowerCase().startsWith('data:')
}

/**
 * Enterprise-grade binary glTF 2.0 / VRM 1.0 ingest validator.
 * Verifies magic bytes, self-contained binary structure (zero external URIs), and Roblox/VRChat triangle budgets.
 */
export function validateGlbBuffer(
  bytes: Uint8Array,
  opts?: { maxTriangles?: number },
): GlbValidationResult {
  const maxTris = opts?.maxTriangles ?? MAX_CHARACTER_TRIS
  if (bytes.byteLength < 20) {
    return { ok: false, code: 'GLB_TOO_SMALL', reason: 'File is too small to be a valid .glb/.vrm' }
  }
  if (bytes.byteLength > MAX_GLB_BYTES) {
    return {
      ok: false,
      code: 'GLB_TOO_LARGE',
      reason: `3D model exceeds ${Math.round(MAX_GLB_BYTES / (1024 * 1024))} MB limit`,
    }
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const magic = view.getUint32(0, true)
  const version = view.getUint32(4, true)
  const totalLength = view.getUint32(8, true)

  if (magic !== GLB_MAGIC || version !== GLB_VERSION) {
    return {
      ok: false,
      code: 'GLB_BAD_HEADER',
      reason: 'Only binary glTF 2.0 (.glb / .vrm) files are accepted',
    }
  }
  if (totalLength > bytes.byteLength || totalLength < 20) {
    return {
      ok: false,
      code: 'GLB_TRUNCATED',
      reason: 'glTF header length does not match file size',
    }
  }

  const chunkLength = view.getUint32(12, true)
  const chunkType = view.getUint32(16, true)
  if (chunkType !== CHUNK_JSON || 20 + chunkLength > bytes.byteLength) {
    return { ok: false, code: 'GLB_MISSING_JSON', reason: 'Missing or invalid glTF JSON chunk' }
  }

  let gltf: GltfJson
  try {
    const jsonText = new TextDecoder('utf-8', { fatal: false }).decode(
      bytes.subarray(20, 20 + chunkLength),
    )
    gltf = JSON.parse(jsonText) as GltfJson
  } catch {
    return { ok: false, code: 'GLB_CORRUPT_JSON', reason: 'Could not parse embedded glTF JSON' }
  }

  // Reject any external URI references in buffers or images (prevents SSRF & broken hotlinks)
  for (const buf of gltf.buffers ?? []) {
    if (isExternalUri(buf.uri)) {
      return {
        ok: false,
        code: 'GLB_EXTERNAL_URI',
        reason: 'External buffer URIs are forbidden; export as self-contained binary .glb/.vrm',
      }
    }
  }
  for (const img of gltf.images ?? []) {
    if (isExternalUri(img.uri)) {
      return {
        ok: false,
        code: 'GLB_EXTERNAL_URI',
        reason: 'External texture URIs are forbidden; embed all textures inside the .glb/.vrm',
      }
    }
  }

  const accessors = gltf.accessors ?? []
  const meshes = gltf.meshes ?? []
  let triCount = 0
  let morphTargetCount = 0

  for (const mesh of meshes) {
    for (const prim of mesh.primitives ?? []) {
      const mode = prim.mode ?? 4 // 4 = TRIANGLES
      if (Array.isArray(prim.targets)) {
        morphTargetCount += prim.targets.length
      }
      let vertexCount = 0
      if (typeof prim.indices === 'number') {
        vertexCount = accessors[prim.indices]?.count ?? 0
      } else if (typeof prim.attributes?.POSITION === 'number') {
        vertexCount = accessors[prim.attributes.POSITION]?.count ?? 0
      }
      if (mode === 4) triCount += Math.floor(vertexCount / 3)
      else if (mode === 5 || mode === 6) triCount += Math.max(0, vertexCount - 2)
    }
  }

  if (triCount > maxTris) {
    return {
      ok: false,
      code: 'GLB_TRI_LIMIT',
      reason: `Triangle count (${triCount.toLocaleString()}) exceeds budget (${maxTris.toLocaleString()})`,
    }
  }

  const exts = gltf.extensionsUsed ?? []
  const isVrm = exts.some((e) => e === 'VRM' || e.startsWith('VRMC_vrm'))
  const hasDraco = exts.includes('KHR_draco_mesh_compression')
  const sha256 = createHash('sha256').update(bytes).digest('hex')

  return {
    ok: true,
    info: {
      format: isVrm ? 'vrm' : 'glb',
      bytes: bytes.byteLength,
      sha256,
      triCount,
      meshCount: meshes.length,
      morphTargetCount,
      hasDraco,
    },
  }
}

export function casObjectKey(sha256: string, ext: 'glb' | 'vrm' | 'js' | 'json'): string {
  return `cas/${sha256}.${ext}`
}

export function casAssetId(sha256: string, kind: 'glb' | 'vrm' | 'code' | 'face-mesh'): string {
  return `cas.${kind}.${sha256.slice(0, 32)}`
}
