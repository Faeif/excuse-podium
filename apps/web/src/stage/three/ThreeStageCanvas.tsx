import type { ActorVisual, CastPose, Stage3DPreset, StageVisual } from '@ep/contracts'
import { color } from '@ep/tokens'
import { useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { computeMouthOpenness } from '../CastRig.tsx'

type BlockyConfig = Extract<ActorVisual, { kind: 'blocky-3d' }>
type Stage3DConfig = Extract<StageVisual, { kind: 'stage-3d' }>

export interface ThreeActorSpec {
  id: string
  name: string
  pose: CastPose
  config: BlockyConfig
  isSpeaking: boolean
  slotIndex: number
  slotCount: number
}

export interface ThreeStageCanvasProps {
  stageVisual?: Stage3DConfig | undefined
  actors?: readonly ThreeActorSpec[]
  getVoiceRmsLevel?: (() => number) | undefined
  transparent?: boolean
  className?: string
}

interface RigHandles {
  root: THREE.Group
  head: THREE.Mesh
  leftArm: THREE.Group
  rightArm: THREE.Group
  pose: CastPose
  isSpeaking: boolean
}

const PRESET_COLORS: Record<Stage3DPreset, { sky: number; floor: number; accent: number }> = {
  courtroom: { sky: 0x1b1525, floor: 0x4b3621, accent: 0xd97706 },
  interrogation: { sky: 0x0b0e14, floor: 0x1f242d, accent: 0xfef08a },
  classroom: { sky: 0x263445, floor: 0x7c5c3c, accent: 0x38bdf8 },
  rooftop: { sky: 0x1e293b, floor: 0x475569, accent: 0xfb7185 },
  dungeon: { sky: 0x0d0a12, floor: 0x27272a, accent: 0xf97316 },
  'cyber-alley': { sky: 0x09061a, floor: 0x121026, accent: 0x22d3ee },
  spaceship: { sky: 0x050b14, floor: 0x1e293b, accent: 0x38bdf8 },
  cafe: { sky: 0x261a14, floor: 0x5c3d2e, accent: 0xfbbf24 },
  'stage-arena': { sky: 0x140d24, floor: 0x1e1b4b, accent: 0xf43f5e },
  'void-grid': { sky: 0x07070c, floor: 0x11111c, accent: 0xa855f7 },
}

function buildStageEnvironment(scene: THREE.Scene, config: Stage3DConfig) {
  const preset = PRESET_COLORS[config.preset]
  const skyColor = config.sky ? new THREE.Color(config.sky) : new THREE.Color(preset.sky)
  const floorColor = config.floor ? new THREE.Color(config.floor) : new THREE.Color(preset.floor)
  scene.background = skyColor
  if (config.fog > 0) {
    scene.fog = new THREE.FogExp2(skyColor.getHex(), 0.03 + config.fog * 0.07)
  }

  // Lighting mood
  const ambientIntensity =
    config.lighting === 'horror' || config.lighting === 'noir'
      ? 0.35
      : config.lighting === 'neon'
        ? 0.55
        : 0.9
  scene.add(new THREE.AmbientLight(0xffffff, ambientIntensity))

  const keyColor =
    config.lighting === 'sunset'
      ? 0xff9e64
      : config.lighting === 'neon'
        ? 0x22d3ee
        : config.lighting === 'horror'
          ? 0xf43f5e
          : 0xfff8e7
  const keyLight = new THREE.DirectionalLight(keyColor, 1.35)
  keyLight.position.set(4, 9, 6)
  scene.add(keyLight)

  const rimLight = new THREE.PointLight(preset.accent, 2.2, 24)
  rimLight.position.set(-4, 4, -3)
  scene.add(rimLight)

  // Floor plane
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.85, metalness: 0.1 }),
  )
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)

  if (config.preset === 'void-grid' || config.preset === 'cyber-alley') {
    const grid = new THREE.GridHelper(32, 32, preset.accent, 0x312e81)
    grid.position.y = 0.02
    scene.add(grid)
  }

  // Architectural props per preset (lightweight procedural boxes)
  const propMat = new THREE.MeshStandardMaterial({
    color: preset.accent,
    roughness: 0.5,
    metalness: 0.25,
  })
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.8 })

  if (config.preset === 'courtroom') {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(6, 1.4, 1.4), wallMat)
    bench.position.set(0, 0.7, -3.5)
    scene.add(bench)
    for (const x of [-5, 5]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 6, 0.8), propMat)
      pillar.position.set(x, 3, -5)
      scene.add(pillar)
    }
  } else if (config.preset === 'interrogation' || config.preset === 'cafe') {
    const table = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.15, 1.6), propMat)
    table.position.set(0, 1.1, -1.5)
    scene.add(table)
  } else if (config.preset === 'dungeon' || config.preset === 'spaceship') {
    for (let i = -2; i <= 2; i += 2) {
      const archL = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5, 0.6), wallMat)
      archL.position.set(-4.5, 2.5, i * 2.5 - 3)
      const archR = archL.clone()
      archR.position.x = 4.5
      scene.add(archL, archR)
    }
  } else {
    for (const x of [-4.5, 0, 4.5]) {
      const monolith = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 3.6 + Math.abs(x) * 0.3, 1.1),
        wallMat,
      )
      monolith.position.set(x, 1.8, -6)
      scene.add(monolith)
    }
  }
}

/** Builds a procedural Roblox-R6-inspired blocky 3D character from validated declarative JSON. */
function buildBlockyR6(spec: ThreeActorSpec): RigHandles {
  const { config } = spec
  const root = new THREE.Group()

  const headMat = new THREE.MeshStandardMaterial({ color: config.colors.head, roughness: 0.45 })
  const torsoMat = new THREE.MeshStandardMaterial({ color: config.colors.torso, roughness: 0.55 })
  const armMat = new THREE.MeshStandardMaterial({ color: config.colors.arms, roughness: 0.5 })
  const legMat = new THREE.MeshStandardMaterial({ color: config.colors.legs, roughness: 0.6 })
  const eyeMat = new THREE.MeshStandardMaterial({ color: color.ink })

  // Legs
  for (const side of [-0.26, 0.26]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.0, 0.48), legMat)
    leg.position.set(side, 0.5, 0)
    root.add(leg)
  }

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.1, 0.54), torsoMat)
  torso.position.set(0, 1.55, 0)
  root.add(torso)

  // Head + minimal eyes/visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.72), headMat)
  head.position.set(0, 2.52, 0)
  root.add(head)

  if (config.face === 'visor') {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.16, 0.08),
      new THREE.MeshStandardMaterial({ color: color.logic, emissive: color.logic }),
    )
    visor.position.set(0, 0.06, 0.36)
    head.add(visor)
  } else if (config.face !== 'blank') {
    for (const ex of [-0.15, 0.15]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.05), eyeMat)
      eye.position.set(ex, 0.08, 0.36)
      head.add(eye)
    }
  }

  // Hat
  if (config.hat !== 'none') {
    const hatMat = new THREE.MeshStandardMaterial({ color: color.marquee, roughness: 0.4 })
    const hat = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, config.hat === 'tophat' ? 0.55 : 0.24, 0.84),
      hatMat,
    )
    hat.position.set(0, 0.48, 0)
    head.add(hat)
  }

  // Pivoted arms
  const leftArm = new THREE.Group()
  leftArm.position.set(-0.76, 2.02, 0)
  const lMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 0.44), armMat)
  lMesh.position.set(0, -0.42, 0)
  leftArm.add(lMesh)
  root.add(leftArm)

  const rightArm = new THREE.Group()
  rightArm.position.set(0.76, 2.02, 0)
  const rMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 0.44), armMat)
  rMesh.position.set(0, -0.42, 0)
  rightArm.add(rMesh)
  if (config.prop !== 'none') {
    const propMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.72, 0.14),
      new THREE.MeshStandardMaterial({ color: color.onair }),
    )
    propMesh.position.set(0, -0.82, 0.26)
    propMesh.rotation.x = Math.PI * 0.35
    rightArm.add(propMesh)
  }
  root.add(rightArm)

  const spacing = 2.1
  const offsetX = (spec.slotIndex - (spec.slotCount - 1) / 2) * spacing
  root.position.set(offsetX, 0, 0)

  return { root, head, leftArm, rightArm, pose: spec.pose, isSpeaking: spec.isSpeaking }
}

/**
 * Single Shared WebGL Canvas rendering both `stage-3d` environments and up to 3 `blocky-3d` actors
 * in one Three.js scene (prevents iOS Safari WebGL context exhaustion).
 */
export default function ThreeStageCanvas({
  stageVisual,
  actors = [],
  getVoiceRmsLevel,
  transparent = false,
  className = '',
}: ThreeStageCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useReducedMotion()
  const [webglFailed, setWebglFailed] = useState(false)
  const rmsRef = useRef(getVoiceRmsLevel)
  rmsRef.current = getVoiceRmsLevel

  useEffect(() => {
    const container = hostRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: transparent })
    } catch {
      setWebglFailed(true)
      return
    }

    const width = Math.max(320, container.clientWidth || 640)
    const height = Math.max(240, container.clientHeight || 480)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    container.replaceChildren(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80)

    if (stageVisual) {
      buildStageEnvironment(scene, stageVisual)
      if (stageVisual.camera === 'dramatic-low') camera.position.set(0, 1.2, 5.4)
      else if (stageVisual.camera === 'over-shoulder') camera.position.set(2.4, 2.5, 4.8)
      else camera.position.set(0, 2.6, 6.2)
    } else {
      scene.add(new THREE.AmbientLight(0xffffff, 1.0))
      const light = new THREE.DirectionalLight(0xffffff, 1.1)
      light.position.set(3, 6, 5)
      scene.add(light)
      camera.position.set(0, 2.0, 4.6)
    }
    camera.lookAt(0, 1.6, 0)

    const rigs = actors.map((spec) => {
      const rig = buildBlockyR6(spec)
      scene.add(rig.root)
      return rig
    })

    const onResize = () => {
      const w = Math.max(240, container.clientWidth || width)
      const h = Math.max(200, container.clientHeight || height)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    const resizeObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null
    resizeObs?.observe(container)

    let rafId = 0
    const start = performance.now()
    const renderFrame = (now: number) => {
      const t = (now - start) / 1000
      if (stageVisual?.camera === 'orbit-slow' && !reducedMotion) {
        camera.position.x = Math.sin(t * 0.25) * 2.2
        camera.lookAt(0, 1.6, 0)
      }
      let level = 0
      try {
        level = rmsRef.current?.() ?? 0
      } catch {
        level = 0
      }
      const open = computeMouthOpenness(level)
      for (const rig of rigs) {
        const talk = rig.isSpeaking ? Math.max(0.25, open) : 0
        rig.root.position.y = reducedMotion ? 0 : Math.abs(Math.sin(t * 6)) * talk * 0.14
        rig.head.rotation.y = reducedMotion ? 0 : Math.sin(t * 1.8) * 0.12
        if (rig.pose === 'shocked-rage') {
          rig.leftArm.rotation.x = -2.4
          rig.rightArm.rotation.x = -2.4
        } else if (rig.pose === 'roast-laugh') {
          rig.leftArm.rotation.x = -0.3
          rig.rightArm.rotation.x = -1.1 - talk * 0.4
        } else if (rig.pose === 'facepalm-done') {
          rig.leftArm.rotation.x = -1.9
          rig.rightArm.rotation.x = 0.1
        } else {
          rig.leftArm.rotation.x = Math.sin(t * 3) * 0.15 - talk * 0.5
          rig.rightArm.rotation.x = -Math.sin(t * 3) * 0.15 - talk * 0.5
        }
      }
      renderer.render(scene, camera)
      if (!reducedMotion) rafId = requestAnimationFrame(renderFrame)
    }

    renderFrame(start)

    return () => {
      cancelAnimationFrame(rafId)
      resizeObs?.disconnect()
      renderer.dispose()
    }
  }, [stageVisual, actors, transparent, reducedMotion])

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className={`size-full bg-gradient-to-b from-ink-soft via-ink to-ink ${className}`}
      />
    )
  }

  return <div ref={hostRef} className={`size-full overflow-clip ${className}`} />
}
