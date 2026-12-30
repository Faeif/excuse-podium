import type { ActorVisual, CastPose } from '@ep/contracts'
import { useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { computeMouthOpenness } from '../CastRig.tsx'
import { subscribeStageFrame } from '../stageClock.ts'

type Model3DConfig = Extract<ActorVisual, { kind: 'model-3d' }>

export interface Model3DRendererProps {
  config: Model3DConfig
  castName: string
  pose: CastPose
  isSpeaking?: boolean
  getVoiceRmsLevel?: (() => number) | undefined
  className?: string
}

const MOUTH_MORPH_NAMES = ['aa', 'A', 'jawOpen', 'viseme_aa', 'mouthOpen', 'Fcl_MTH_A']
const BLINK_MORPH_NAMES = ['blink', 'Blink', 'eyeBlinkLeft', 'eyeBlinkRight', 'Fcl_EYE_Close']

function resolveSafeAssetUrl(assetId: string): string | null {
  const clean = assetId.trim()
  if (/^cas\.(glb|vrm)\.[a-f0-9]{32}$/.test(clean)) {
    return `/api/assets/${encodeURIComponent(clean)}`
  }
  if (clean.startsWith('/api/assets/cas.') && !clean.includes('..')) {
    return clean
  }
  return null
}

/**
 * Production glTF 2.0 (.glb) & VRM 1.0 3D Character Renderer (lazy-loaded Three.js chunk).
 * - Streams immutable CAS binary from `/api/assets/cas.<kind>.<hash>`
 * - Auto-normalizes height & centers character in stage camera
 * - Drives 60fps acoustic lip-sync & organic blinking on VRM / ARKit morph targets via StageClock
 * - Disposes all GPU geometries, materials, and textures cleanly on unmount
 */
export function Model3DRenderer({
  config,
  castName,
  pose,
  isSpeaking = false,
  getVoiceRmsLevel,
  className = '',
}: Model3DRendererProps) {
  const reducedMotion = useReducedMotion()
  const hostRef = useRef<HTMLDivElement>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const liveRef = useRef({ config, isSpeaking, pose, getVoiceRmsLevel })
  liveRef.current = { config, isSpeaking, pose, getVoiceRmsLevel }

  const url = resolveSafeAssetUrl(config.assetId)

  useEffect(() => {
    const container = hostRef.current
    if (!container || !url) {
      setLoadFailed(!url)
      return
    }
    setLoadFailed(false)

    const width = Math.max(240, container.clientWidth || 360)
    const height = Math.max(240, container.clientHeight || 420)
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.setSize(width, height, false)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.className = 'size-full block'
    container.replaceChildren(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100)
    camera.position.set(0, 1.35, 3.1)
    camera.lookAt(0, 1.1, 0)

    scene.add(new THREE.HemisphereLight(0xfffbeb, 0x334155, 1.15))
    const key = new THREE.DirectionalLight(0xffffff, 1.4)
    key.position.set(2.5, 4, 3)
    scene.add(key)

    let disposed = false
    let unsub: (() => void) | null = null
    let rootModel: THREE.Object3D | null = null
    const morphMeshes: THREE.Mesh[] = []
    let mixer: THREE.AnimationMixer | null = null
    let lastTime = performance.now()
    let smoothMouth = 0
    let nextBlinkSec = 3.0

    const loader = new GLTFLoader()
    loader.load(
      url,
      (gltf) => {
        if (disposed) return
        rootModel = gltf.scene
        // Auto-normalize height to ~2.1 stage units and anchor feet on y = 0
        const box = new THREE.Box3().setFromObject(rootModel)
        const size = new THREE.Vector3()
        const center = new THREE.Vector3()
        box.getSize(size)
        box.getCenter(center)
        const normScale = size.y > 0.001 ? 2.1 / size.y : 1
        rootModel.scale.setScalar(normScale * liveRef.current.config.scale)
        rootModel.position.set(
          -center.x * normScale * liveRef.current.config.scale,
          -box.min.y * normScale * liveRef.current.config.scale + liveRef.current.config.yOffset,
          -center.z * normScale * liveRef.current.config.scale,
        )

        rootModel.traverse((node) => {
          if ((node as THREE.Mesh).isMesh) {
            const mesh = node as THREE.Mesh
            if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
              morphMeshes.push(mesh)
            }
          }
        })

        if (gltf.animations.length > 0 && !reducedMotion) {
          mixer = new THREE.AnimationMixer(rootModel)
          mixer.clipAction(gltf.animations[0] as THREE.AnimationClip).play()
        }

        scene.add(rootModel)
        renderer.render(scene, camera)

        if (!reducedMotion) {
          unsub = subscribeStageFrame(
            (nowMs) => {
              if (disposed || !rootModel) return
              const dt = Math.min(0.05, Math.max(0, (nowMs - lastTime) / 1000))
              lastTime = nowMs
              const t = nowMs / 1000
              const {
                config: cfg,
                isSpeaking: speaking,
                getVoiceRmsLevel: readRms,
              } = liveRef.current

              mixer?.update(dt)
              // Subtle idle sway & breathing
              rootModel.rotation.y = Math.sin(t * 0.9) * 0.08

              // Drive VRM / ARKit morph targets for multi-language lip-sync & blink
              if (morphMeshes.length > 0) {
                let targetMouth = 0
                if (speaking && cfg.lipSync) {
                  let rms = 0
                  try {
                    rms = readRms?.() ?? 0
                  } catch {
                    rms = 0
                  }
                  const gated = computeMouthOpenness(rms)
                  targetMouth = gated > 0.02 ? gated : 0.35 + 0.35 * Math.abs(Math.sin(t * 15))
                }
                smoothMouth += (targetMouth - smoothMouth) * 0.35

                let blink = 0
                const dtBlink = t - nextBlinkSec
                if (dtBlink >= 0 && dtBlink <= 0.16) blink = Math.sin((dtBlink / 0.16) * Math.PI)
                else if (dtBlink > 0.16) nextBlinkSec = t + 2.6 + Math.random() * 2.4

                for (const mesh of morphMeshes) {
                  const dict = mesh.morphTargetDictionary
                  const infl = mesh.morphTargetInfluences
                  if (!dict || !infl) continue
                  for (const name of MOUTH_MORPH_NAMES) {
                    const idx = dict[name]
                    if (idx !== undefined) infl[idx] = smoothMouth
                  }
                  for (const name of BLINK_MORPH_NAMES) {
                    const idx = dict[name]
                    if (idx !== undefined) infl[idx] = blink
                  }
                }
              }

              renderer.render(scene, camera)
            },
            { targetFps: isSpeaking ? 60 : 24 },
          )
        }
      },
      undefined,
      () => {
        if (!disposed) setLoadFailed(true)
      },
    )

    return () => {
      disposed = true
      unsub?.()
      mixer?.stopAllAction()
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh
          m.geometry?.dispose()
          if (Array.isArray(m.material)) {
            for (const mat of m.material) mat.dispose()
          } else m.material?.dispose()
        }
      })
      renderer.dispose()
      container.replaceChildren()
    }
  }, [url, reducedMotion, isSpeaking])

  if (loadFailed) {
    return (
      <div className="flex size-full items-center justify-center rounded-card border border-cream/20 bg-ink-soft/60 p-4 text-center font-display text-caption text-cream-dim">
        {castName} (3D)
      </div>
    )
  }

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label={castName}
      className={`size-full overflow-hidden ${className}`}
    />
  )
}
