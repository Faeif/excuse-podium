import type { ActorVisual, CastPose, Stage3DPreset, StageVisual } from '@ep/contracts'
import { color } from '@ep/tokens'
import { useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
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
  id: string
  root: THREE.Group
  head: THREE.Mesh
  leftArm: THREE.Group
  rightArm: THREE.Group
}

const PRESET_PALETTE: Record<
  Stage3DPreset,
  { sky: number; horizon: number; floor: number; accent: number }
> = {
  'backyard-fence': { sky: 0xbfe3ff, horizon: 0xfff3d6, floor: 0x5ca84c, accent: 0x9c6a3f },
  'voxel-meadow': { sky: 0x8ecaff, horizon: 0xdff2ff, floor: 0x5ea840, accent: 0x38bdf8 },
  'bank-vault': { sky: 0xe6e8ec, horizon: 0xd5d8df, floor: 0xcfd4dc, accent: 0xd4a537 },
  'toon-porch': { sky: 0xc9b1f0, horizon: 0xf9e6c8, floor: 0x9c6036, accent: 0x7c3aed },
  'donut-street': { sky: 0x162238, horizon: 0x2a3b5c, floor: 0x475569, accent: 0xf472b6 },
  courtroom: { sky: 0x2b1f2f, horizon: 0x452d3d, floor: 0x6b4226, accent: 0xd97706 },
  interrogation: { sky: 0x111827, horizon: 0x1f2937, floor: 0x2d3748, accent: 0xfef08a },
  classroom: { sky: 0xdbeafe, horizon: 0xfef3c7, floor: 0xa17449, accent: 0x166534 },
  rooftop: { sky: 0xfda4af, horizon: 0xfde68a, floor: 0x64748b, accent: 0xf43f5e },
  dungeon: { sky: 0x181220, horizon: 0x271d33, floor: 0x3f3f46, accent: 0xf97316 },
  'cyber-alley': { sky: 0x0b0820, horizon: 0x1e1342, floor: 0x17152e, accent: 0x22d3ee },
  spaceship: { sky: 0x081326, horizon: 0x172a4a, floor: 0x334155, accent: 0x38bdf8 },
  cafe: { sky: 0x3b251c, horizon: 0x66402c, floor: 0x8a5a3c, accent: 0xfbbf24 },
  'stage-arena': { sky: 0x1b1133, horizon: 0x311c59, floor: 0x231d4a, accent: 0xf43f5e },
  'void-grid': { sky: 0x0d0b1a, horizon: 0x1d1638, floor: 0x141226, accent: 0xa855f7 },
}

/** 3-band quantized DataTexture so MeshToonMaterial renders crisp cel-shaded lighting steps. */
function createToonRamp(): THREE.DataTexture {
  const bands = new Uint8Array([95, 95, 95, 255, 185, 185, 185, 255, 255, 255, 255, 255])
  const tex = new THREE.DataTexture(bands, 3, 1, THREE.RGBAFormat)
  tex.minFilter = THREE.NearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.needsUpdate = true
  return tex
}

/** Procedural vertical sky gradient backdrop texture. */
function createSkyTexture(topHex: number, bottomHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128)
    grad.addColorStop(0, `#${topHex.toString(16).padStart(6, '0')}`)
    grad.addColorStop(1, `#${bottomHex.toString(16).padStart(6, '0')}`)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 4, 128)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Adds an inverted-hull comic ink outline mesh to stylized 3D props & characters. */
function addToonMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  outlineMat: THREE.Material,
  pos: [number, number, number],
  outlineScale = 1.045,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(...pos)
  mesh.castShadow = true
  mesh.receiveShadow = true
  if (outlineScale > 1) {
    const hull = new THREE.Mesh(geo, outlineMat)
    hull.scale.setScalar(outlineScale)
    mesh.add(hull)
  }
  parent.add(mesh)
  return mesh
}

/** Procedural crisp signboard texture for stylized 3D environments (DONUT SHOP, VAULT #7, NEON BKK). */
function createSignTexture(
  text: string,
  bg: string,
  fg: string,
  border: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 512, 128)
    ctx.strokeStyle = border
    ctx.lineWidth = 14
    ctx.strokeRect(7, 7, 498, 114)
    ctx.fillStyle = fg
    ctx.font = '900 56px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 256, 68)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Procedural crisp dollar-bill texture for floating bank vault cash. */
function createCashBillTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = color.saved
    ctx.fillRect(0, 0, 128, 64)
    ctx.strokeStyle = color.ink
    ctx.lineWidth = 4
    ctx.strokeRect(6, 6, 116, 52)
    ctx.fillStyle = color.cream
    ctx.beginPath()
    ctx.arc(64, 32, 16, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = color.ink
    ctx.font = '900 24px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('$', 64, 33)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Procedural pixelated voxel grass-side texture (green top overhang + textured dirt). */
function createVoxelGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = color['muted-on-cream']
    ctx.fillRect(0, 0, 64, 64)
    ctx.fillStyle = color.saved
    ctx.fillRect(0, 0, 64, 18)
    for (let x = 0; x < 64; x += 8) {
      ctx.fillRect(x, 18, 8, (x / 8) % 2 === 0 ? 8 : 4)
    }
    ctx.fillStyle = color['ink-soft']
    for (let i = 0; i < 16; i++) {
      ctx.fillRect(((i * 19) % 56) + 4, ((i * 13) % 32) + 28, 6, 6)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestFilter
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Builds an expressive CanvasTexture face for Roblox-R6 Blocky 3D characters (eyes + brows + mouth). */
function createBlockyFaceTexture(
  face: BlockyConfig['face'],
  baseColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = baseColor
    ctx.fillRect(0, 0, 128, 128)
    ctx.strokeStyle = color.ink
    ctx.fillStyle = color.ink
    ctx.lineCap = 'round'
    ctx.lineWidth = 6

    if (face === 'visor') {
      ctx.fillStyle = color.ink
      ctx.fillRect(14, 38, 100, 30)
      ctx.fillStyle = color.logic
      ctx.fillRect(20, 44, 88, 18)
      ctx.fillStyle = color.paper
      ctx.fillRect(28, 48, 28, 5)
    } else if (face === 'pixel') {
      ctx.fillRect(30, 40, 16, 16)
      ctx.fillRect(82, 40, 16, 16)
      ctx.fillRect(42, 82, 44, 10)
    } else if (face === 'smug') {
      // Half-lidded confident eyes + raised brow + sideways grin
      ctx.fillStyle = color.paper
      ctx.fillRect(26, 44, 24, 16)
      ctx.fillRect(78, 44, 24, 16)
      ctx.fillStyle = color.ink
      ctx.fillRect(38, 48, 10, 10)
      ctx.fillRect(90, 48, 10, 10)
      ctx.beginPath()
      ctx.moveTo(22, 40)
      ctx.lineTo(54, 44)
      ctx.moveTo(74, 44)
      ctx.lineTo(106, 36)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(42, 86)
      ctx.quadraticCurveTo(66, 98, 92, 78)
      ctx.stroke()
    } else if (face === 'anime') {
      for (const ex of [38, 90]) {
        ctx.fillStyle = color.paper
        ctx.beginPath()
        ctx.ellipse(ex, 50, 14, 18, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = color.ink
        ctx.beginPath()
        ctx.arc(ex, 52, 8, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = color.paper
        ctx.beginPath()
        ctx.arc(ex - 4, 46, 3.5, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = color.drama
      ctx.beginPath()
      ctx.arc(24, 72, 7, 0, Math.PI * 2)
      ctx.arc(104, 72, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(64, 82, 16, 0.15, Math.PI - 0.15)
      ctx.stroke()
    } else if (face !== 'blank') {
      // Classic cartoon Roblox smile
      ctx.beginPath()
      ctx.arc(40, 48, 8, 0, Math.PI * 2)
      ctx.arc(88, 48, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(64, 74, 22, 0.2, Math.PI - 0.2)
      ctx.stroke()
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Builds 15 distinct, shadowed, toon-shaded 3D environments (zero grey monoliths, zero legless tables). */
function buildStageEnvironment(
  scene: THREE.Scene,
  config: Stage3DConfig,
  ramp: THREE.DataTexture,
  outlineMat: THREE.Material,
  animatedProps: { mesh: THREE.Object3D; speed: number; baseY: number }[],
) {
  const pal = PRESET_PALETTE[config.preset]
  const skyHex = config.sky ? new THREE.Color(config.sky).getHex() : pal.sky
  const floorHex = config.floor ? new THREE.Color(config.floor).getHex() : pal.floor

  scene.background = createSkyTexture(skyHex, pal.horizon)
  if (config.fog > 0) {
    scene.fog = new THREE.FogExp2(pal.horizon, 0.015 + config.fog * 0.04)
  }

  // Warm sky/ground hemisphere bounce + directional sunlight with real soft cast shadows!
  const hemiIntensity = config.lighting === 'horror' || config.lighting === 'noir' ? 0.5 : 0.95
  scene.add(new THREE.HemisphereLight(pal.horizon, floorHex, hemiIntensity))

  const keyColor =
    config.lighting === 'sunset'
      ? 0xffb370
      : config.lighting === 'neon'
        ? 0x38bdf8
        : config.lighting === 'horror'
          ? 0xf43f5e
          : 0xfffbeb
  const keyLight = new THREE.DirectionalLight(keyColor, config.lighting === 'noir' ? 1.1 : 1.55)
  keyLight.position.set(6, 12, 8)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(1024, 1024)
  keyLight.shadow.camera.near = 1
  keyLight.shadow.camera.far = 36
  keyLight.shadow.camera.left = -12
  keyLight.shadow.camera.right = 12
  keyLight.shadow.camera.top = 12
  keyLight.shadow.camera.bottom = -12
  scene.add(keyLight)

  const rimLight = new THREE.PointLight(pal.accent, 1.8, 22)
  rimLight.position.set(-5, 4.5, -2)
  scene.add(rimLight)

  const toon = (hex: number, emissive = 0x000000) =>
    new THREE.MeshToonMaterial({ color: hex, gradientMap: ramp, emissive })

  // Ground floor receiving real shadows
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), toon(floorHex))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  if (config.preset === 'backyard-fence') {
    // Viral Ref 4: Low-poly clustered trees + wooden slatted fence + stepping stones + lawn chair + clouds!
    const fenceMat = toon(0xa67449)
    const bushMat = toon(0x4d9e3f)
    const trunkMat = toon(0x6b4423)
    const stoneMat = toon(0xe2e8f0)
    // Back fence planks
    for (let x = -7.5; x <= 7.5; x += 0.65) {
      addToonMesh(
        scene,
        new THREE.BoxGeometry(0.55, 2.3, 0.14),
        fenceMat,
        outlineMat,
        [x, 1.15, -3.6],
        1.03,
      )
    }
    addToonMesh(
      scene,
      new THREE.BoxGeometry(16, 0.18, 0.2),
      toon(0x8a5b32),
      outlineMat,
      [0, 1.75, -3.55],
      1.01,
    )
    addToonMesh(
      scene,
      new THREE.BoxGeometry(16, 0.18, 0.2),
      toon(0x8a5b32),
      outlineMat,
      [0, 0.65, -3.55],
      1.01,
    )
    // Center divider fence
    addToonMesh(
      scene,
      new THREE.BoxGeometry(0.14, 1.5, 2.8),
      fenceMat,
      outlineMat,
      [0, 0.75, -2.2],
      1.02,
    )
    // 3 Low-poly stylized trees behind fence
    for (const tx of [-4.6, 0, 4.6]) {
      addToonMesh(
        scene,
        new THREE.CylinderGeometry(0.28, 0.4, 3.6, 7),
        trunkMat,
        outlineMat,
        [tx, 1.8, -5.2],
        1.03,
      )
      for (const [ox, oy, oz, r] of [
        [0, 4.3, -5.2, 1.55],
        [-1.0, 3.7, -5.0, 1.15],
        [1.0, 3.8, -5.1, 1.2],
      ] as const) {
        addToonMesh(
          scene,
          new THREE.IcosahedronGeometry(r, 1),
          bushMat,
          outlineMat,
          [tx + ox, oy, oz],
          1.03,
        )
      }
    }
    // Stepping stones, sprouting garden beds, striped lawn chair + drifting clouds (Viral Ref 4!)
    for (const sx of [-4.2, -2.6, -1.2, 1.4, 2.8, 4.2]) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.08, 12), stoneMat)
      stone.position.set(sx, 0.04, -1.5)
      stone.receiveShadow = true
      scene.add(stone)
    }
    // Bushy garden hedge dots along back fence
    for (let hx = -6.4; hx <= 6.4; hx += 1.25) {
      if (Math.abs(hx) < 0.7) continue
      addToonMesh(
        scene,
        new THREE.SphereGeometry(0.42, 8, 8),
        bushMat,
        outlineMat,
        [hx, 0.32, -3.2],
        1.04,
      )
    }
    // Two soil garden patches with lush curling pea-vine stalks & dangling pea pods!
    for (const gx of [-2.5, 2.5]) {
      addToonMesh(
        scene,
        new THREE.BoxGeometry(1.7, 0.14, 1.0),
        trunkMat,
        outlineMat,
        [gx, 0.07, -2.35],
        1.03,
      )
      for (const [ox, h] of [
        [-0.48, 0.78],
        [0, 0.96],
        [0.48, 0.72],
      ] as const) {
        addToonMesh(
          scene,
          new THREE.CylinderGeometry(0.05, 0.07, h, 6),
          toon(0x22c55e),
          outlineMat,
          [gx + ox, h / 2 + 0.1, -2.35],
          1.06,
        )
        addToonMesh(
          scene,
          new THREE.SphereGeometry(0.24, 7, 7),
          bushMat,
          outlineMat,
          [gx + ox, h + 0.12, -2.35],
          1.05,
        )
        addToonMesh(
          scene,
          new THREE.CapsuleGeometry(0.07, 0.24, 4, 6),
          toon(0x84cc16),
          outlineMat,
          [gx + ox + 0.16, h * 0.65, -2.2],
          1.06,
        )
      }
    }
    // Grounded striped folding lawn chair WITH crisp white tubular legs & armrests (Ref 4!)
    const chairX = 4.55
    const chairZ = -2.25
    const whiteMat = toon(0xf8fafc)
    for (const [lx, lz] of [
      [-0.42, -0.34],
      [0.42, -0.34],
      [-0.42, 0.34],
      [0.42, 0.34],
    ] as const) {
      addToonMesh(
        scene,
        new THREE.CylinderGeometry(0.04, 0.04, 0.56, 6),
        whiteMat,
        outlineMat,
        [chairX + lx, 0.28, chairZ + lz],
        1.06,
      )
    }
    addToonMesh(
      scene,
      new THREE.BoxGeometry(0.92, 0.1, 0.76),
      toon(0xea580c),
      outlineMat,
      [chairX, 0.56, chairZ],
      1.04,
    )
    addToonMesh(
      scene,
      new THREE.BoxGeometry(0.32, 0.11, 0.77),
      whiteMat,
      outlineMat,
      [chairX, 0.565, chairZ],
      1.02,
    )
    addToonMesh(
      scene,
      new THREE.BoxGeometry(0.92, 0.88, 0.1),
      toon(0xea580c),
      outlineMat,
      [chairX, 1.0, chairZ - 0.34],
      1.04,
    )
    addToonMesh(
      scene,
      new THREE.BoxGeometry(0.32, 0.89, 0.11),
      whiteMat,
      outlineMat,
      [chairX, 1.0, chairZ - 0.34],
      1.02,
    )
    for (const ax of [-0.46, 0.46]) {
      addToonMesh(
        scene,
        new THREE.BoxGeometry(0.08, 0.06, 0.72),
        whiteMat,
        outlineMat,
        [chairX + ax, 0.84, chairZ],
        1.05,
      )
    }
    // Fluffy multi-puff cartoon clouds floating behind trees
    for (const [cx, cy] of [
      [-3.8, 5.2],
      [0.4, 5.6],
      [4.0, 5.1],
    ] as const) {
      const cloud = new THREE.Group()
      cloud.position.set(cx, cy, -8.5)
      for (const [ox, oy, r] of [
        [-0.7, -0.05, 0.52],
        [0, 0.14, 0.68],
        [0.72, -0.05, 0.5],
      ] as const) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), whiteMat)
        puff.position.set(ox, oy, 0)
        cloud.add(puff)
      }
      scene.add(cloud)
      animatedProps.push({ mesh: cloud, speed: 0.35, baseY: cy })
    }
  } else if (config.preset === 'voxel-meadow') {
    // Viral Ref 5: Pixel-textured voxel grass ledges, voxel trees, blocky flowers, baby voxel dragon & clouds!
    const voxelSideMat = new THREE.MeshToonMaterial({
      map: createVoxelGrassTexture(),
      gradientMap: ramp,
    })
    const grassTop = toon(0x69b842)
    const dirt = toon(0x8b5a2b)
    const leaf = toon(0x3a8c2e)
    const wood = toon(0x6e4726)
    const grassMats = [voxelSideMat, voxelSideMat, grassTop, dirt, voxelSideMat, voxelSideMat]
    for (let gx = -6; gx <= 6; gx += 1) {
      const h = Math.abs(gx) >= 4 ? 2 : 1
      for (let gy = 0; gy < h; gy++) {
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(1, 1, 1),
          gy === h - 1 ? grassMats : dirt,
        )
        block.position.set(gx, gy + 0.5, -4.5)
        block.castShadow = true
        block.receiveShadow = true
        scene.add(block)
      }
    }
    for (const tx of [-4.5, 4.5]) {
      for (let y = 0; y < 3; y++) {
        addToonMesh(
          scene,
          new THREE.BoxGeometry(1.0, 1.0, 1.0),
          wood,
          outlineMat,
          [tx, y + 1.5, -4.5],
          1.015,
        )
      }
      addToonMesh(
        scene,
        new THREE.BoxGeometry(3.0, 1.4, 2.6),
        leaf,
        outlineMat,
        [tx, 4.3, -4.5],
        1.02,
      )
      addToonMesh(
        scene,
        new THREE.BoxGeometry(1.8, 0.9, 1.6),
        leaf,
        outlineMat,
        [tx, 5.4, -4.5],
        1.02,
      )
    }
    // Iconic dark-purple Dragon Egg on a mossy stone pedestal on the left!
    const nest = new THREE.Group()
    addToonMesh(
      nest,
      new THREE.BoxGeometry(1.4, 0.45, 1.4),
      toon(0x64748b),
      outlineMat,
      [0, 0.22, 0],
      1.03,
    )
    addToonMesh(
      nest,
      new THREE.BoxGeometry(0.76, 0.88, 0.76),
      toon(0x1e1b4b),
      outlineMat,
      [0, 0.86, 0],
      1.04,
    )
    addToonMesh(
      nest,
      new THREE.BoxGeometry(0.54, 0.32, 0.54),
      toon(0x312e81),
      outlineMat,
      [0, 1.38, 0],
      1.04,
    )
    for (const [ex, ey, ez] of [
      [-0.2, 0.9, 0.4],
      [0.18, 1.08, 0.4],
      [0.04, 0.7, 0.4],
    ] as const) {
      const speck = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, 0.06),
        toon(0xd946ef, 0xa21caf),
      )
      speck.position.set(ex, ey, ez)
      nest.add(speck)
    }
    nest.position.set(-2.75, 0, -2.1)
    scene.add(nest)
    // Cute blocky Ender Dragon with spread wings, snout & glowing purple eyes on the right meadow!
    const dragonBody = new THREE.Group()
    addToonMesh(
      dragonBody,
      new THREE.BoxGeometry(1.1, 0.9, 1.8),
      toon(0x1f2937),
      outlineMat,
      [0, 1.25, 0],
      1.03,
    )
    addToonMesh(
      dragonBody,
      new THREE.BoxGeometry(0.9, 0.75, 0.95),
      toon(0x111827),
      outlineMat,
      [0, 1.9, 0.78],
      1.03,
    )
    addToonMesh(
      dragonBody,
      new THREE.BoxGeometry(0.56, 0.38, 0.52),
      toon(0x1f2937),
      outlineMat,
      [0, 1.72, 1.35],
      1.04,
    )
    // Blocky spread wings
    for (const side of [-1, 1]) {
      const wing = addToonMesh(
        dragonBody,
        new THREE.BoxGeometry(1.65, 0.14, 0.95),
        toon(0x374151),
        outlineMat,
        [side * 1.25, 1.72, -0.15],
        1.03,
      )
      wing.rotation.z = side * 0.28
    }
    for (const ex of [-0.24, 0.24]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.08), toon(0xd946ef, 0xa21caf))
      eye.position.set(ex, 1.96, 1.28)
      dragonBody.add(eye)
    }
    for (const lx of [-0.36, 0.36]) {
      addToonMesh(
        dragonBody,
        new THREE.BoxGeometry(0.3, 0.85, 0.3),
        toon(0x111827),
        outlineMat,
        [lx, 0.42, 0.4],
        1.04,
      )
      addToonMesh(
        dragonBody,
        new THREE.BoxGeometry(0.3, 0.85, 0.3),
        toon(0x111827),
        outlineMat,
        [lx, 0.42, -0.5],
        1.04,
      )
    }
    dragonBody.position.set(3.15, 0, -2.5)
    dragonBody.rotation.y = -0.38
    scene.add(dragonBody)
    for (const [fx, fz, col] of [
      [-3.2, -1.2, 0xfacc15],
      [-2.1, -2.4, 0xef4444],
      [1.8, -1.5, 0xfacc15],
      [3.8, -1.1, 0xfacc15],
    ] as const) {
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.12), leaf)
      stem.position.set(fx, 0.17, fz)
      const bloom = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.3), toon(col))
      bloom.position.set(fx, 0.42, fz)
      scene.add(stem, bloom)
    }
    for (const [cx, cy, cz] of [
      [-4, 6.2, -7],
      [3.2, 6.8, -8],
    ] as const) {
      const cloud = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 1.4), toon(0xffffff))
      cloud.position.set(cx, cy, cz)
      scene.add(cloud)
      animatedProps.push({ mesh: cloud, speed: 0.4, baseY: cy })
    }
  } else if (config.preset === 'bank-vault') {
    // Viral Ref 3: Glossy bank lobby + giant circular golden vault door + digital counter sign + drifting cash!
    const wall = new THREE.Mesh(new THREE.BoxGeometry(18, 9, 0.6), toon(0xd6dae0))
    wall.position.set(0, 4.5, -5.2)
    wall.receiveShadow = true
    scene.add(wall)
    for (let x = -7; x <= 7; x += 0.9) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 8.6, 0.2), toon(0xb8c0cc))
      slat.position.set(x, 4.3, -4.85)
      scene.add(slat)
    }
    // Overhead digital marquee sign ("VAULT #7") cleanly above the golden vault ring!
    const vaultSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.8),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('VAULT #7', color.ink, color.marquee, color.marquee),
      }),
    )
    vaultSign.position.set(0, 4.72, -4.55)
    scene.add(vaultSign)
    const ring = addToonMesh(
      scene,
      new THREE.TorusGeometry(1.88, 0.22, 12, 32),
      toon(0xeab308, 0x3b2a00),
      outlineMat,
      [0, 2.15, -4.5],
      1.03,
    )
    const innerVault = new THREE.Mesh(new THREE.CircleGeometry(1.74, 28), toon(0xfef3c7, 0x3b2e10))
    innerVault.position.set(0, 2.15, -4.65)
    scene.add(innerVault)
    // Stacks of shiny gold bullion bars flanking the vault door
    for (const gx of [-3.3, 3.3]) {
      addToonMesh(
        scene,
        new THREE.BoxGeometry(0.9, 0.32, 0.5),
        toon(0xfacc15),
        outlineMat,
        [gx, 0.16, -3.4],
        1.04,
      )
      addToonMesh(
        scene,
        new THREE.BoxGeometry(0.75, 0.3, 0.45),
        toon(0xeab308),
        outlineMat,
        [gx, 0.46, -3.4],
        1.04,
      )
    }
    // Crisp textured dollar bills fluttering in the vault air
    const billMat = new THREE.MeshBasicMaterial({
      map: createCashBillTexture(),
      side: THREE.DoubleSide,
    })
    for (let i = 0; i < 12; i++) {
      const bill = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.34), billMat)
      const bx = (i - 5.5) * 1.1
      const by = 1.35 + (i % 3) * 1.15
      bill.position.set(bx, by, -2.1 - (i % 3) * 0.65)
      bill.rotation.set(i * 0.35, i * 0.65, 0.25)
      scene.add(bill)
      animatedProps.push({ mesh: bill, speed: 1.2 + i * 0.15, baseY: by })
    }
    void ring
  } else if (config.preset === 'toon-porch') {
    // Viral Ref 5: Comic-outlined purple wooden porch + broom + purple slippers right on the steps!
    const siding = toon(0xa855f7)
    addToonMesh(scene, new THREE.BoxGeometry(16, 8, 0.5), siding, outlineMat, [0, 4, -4.6], 1.01)
    for (let y = 0.8; y < 7.5; y += 0.75) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(16, 0.06, 0.1), toon(0x3b0764))
      line.position.set(0, y, -4.32)
      scene.add(line)
    }
    addToonMesh(
      scene,
      new THREE.BoxGeometry(3.1, 4.7, 0.3),
      toon(0xffffff),
      outlineMat,
      [0, 2.35, -4.25],
      1.02,
    )
    const interior = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 4.3), toon(0xfbbf24, 0x451a03))
    interior.position.set(0, 2.25, -4.08)
    scene.add(interior)
    addToonMesh(
      scene,
      new THREE.BoxGeometry(1.4, 2.6, 0.18),
      toon(0x5b21b6),
      outlineMat,
      [3.5, 3.2, -4.2],
      1.03,
    )
    addToonMesh(
      scene,
      new THREE.BoxGeometry(14, 0.35, 3.2),
      toon(0xb4693a),
      outlineMat,
      [0, 0.18, -2.6],
      1.01,
    )
    // Cute purple flip-flop slippers resting on the wooden porch (Ref 5!)
    for (const sx of [-1.25, -0.65]) {
      addToonMesh(
        scene,
        new THREE.BoxGeometry(0.42, 0.12, 0.76),
        toon(0xfde68a),
        outlineMat,
        [sx, 0.42, -1.8],
        1.05,
      )
      addToonMesh(
        scene,
        new THREE.TorusGeometry(0.18, 0.05, 6, 12, Math.PI),
        toon(0x7c3aed),
        outlineMat,
        [sx, 0.5, -1.85],
        1.06,
      )
    }
    // Warm porch ceiling lantern above the doorway
    addToonMesh(
      scene,
      new THREE.CylinderGeometry(0.28, 0.22, 0.36, 8),
      toon(0xfef08a, 0xf59e0b),
      outlineMat,
      [1.55, 4.45, -4.15],
      1.05,
    )
    // White wooden porch railing on the right side (Ref 5!)
    addToonMesh(
      scene,
      new THREE.BoxGeometry(3.2, 0.14, 0.16),
      toon(0xffffff),
      outlineMat,
      [3.6, 1.45, -1.6],
      1.03,
    )
    for (const rx of [2.3, 3.0, 3.7, 4.4, 5.0]) {
      addToonMesh(
        scene,
        new THREE.BoxGeometry(0.12, 1.15, 0.12),
        toon(0xffffff),
        outlineMat,
        [rx, 0.88, -1.6],
        1.04,
      )
    }
    // Broom leaning on left porch wall
    addToonMesh(
      scene,
      new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8),
      toon(0xd97706),
      outlineMat,
      [-4.0, 1.8, -3.9],
      1.05,
    )
    addToonMesh(
      scene,
      new THREE.ConeGeometry(0.32, 0.75, 8),
      toon(0xeab308),
      outlineMat,
      [-4.0, 0.65, -3.9],
      1.05,
    )
  } else if (config.preset === 'donut-street') {
    // Viral Ref 2: Cozy night street with full "DONUT SHOP" sign, glass storefront, detailed police bike & warm neighbor house!
    addToonMesh(
      scene,
      new THREE.BoxGeometry(6.8, 4.8, 3.0),
      toon(0x9a3412),
      outlineMat,
      [-2.35, 2.4, -5.2],
      1.02,
    )
    // Glowing DONUT SHOP rooftop signboard positioned cleanly below top HUD!
    const shopSign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 1.05),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('DONUT SHOP', color.cream, color.onair, color.chaos),
      }),
    )
    shopSign.position.set(-2.35, 4.05, -3.62)
    scene.add(shopSign)
    // Warm lit shop window + glass frame mullions + pink glazed donut display!
    const shopGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.5), toon(0xfef3c7, 0x6b4400))
    shopGlow.position.set(-2.35, 1.75, -3.66)
    scene.add(shopGlow)
    addToonMesh(
      scene,
      new THREE.TorusGeometry(0.34, 0.12, 8, 16),
      toon(0xf472b6),
      outlineMat,
      [-3.3, 1.95, -3.55],
      1.05,
    )
    addToonMesh(
      scene,
      new THREE.BoxGeometry(0.12, 2.5, 0.12),
      toon(0xffffff),
      outlineMat,
      [-2.35, 1.75, -3.6],
      1.02,
    )
    addToonMesh(
      scene,
      new THREE.BoxGeometry(4.6, 0.12, 0.12),
      toon(0xffffff),
      outlineMat,
      [-2.35, 1.92, -3.6],
      1.02,
    )
    // Striped red/white awning
    for (let i = 0; i < 6; i++) {
      addToonMesh(
        scene,
        new THREE.BoxGeometry(0.88, 0.34, 1.05),
        toon(i % 2 === 0 ? 0xef4444 : 0xffffff),
        outlineMat,
        [-4.55 + i * 0.88, 3.22, -3.35],
        1.03,
      )
    }
    // Cozy night-time neighbor house on right background with glowing yellow window (Ref 2!)
    addToonMesh(
      scene,
      new THREE.BoxGeometry(3.4, 3.6, 2.4),
      toon(0x334155),
      outlineMat,
      [4.6, 1.8, -6.6],
      1.02,
    )
    addToonMesh(
      scene,
      new THREE.ConeGeometry(2.7, 1.5, 4),
      toon(0x1e293b),
      outlineMat,
      [4.6, 4.3, -6.6],
      1.02,
    ).rotation.y = Math.PI / 4
    const houseWin = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.95), toon(0xfef08a, 0xfacc15))
    houseWin.position.set(4.3, 2.45, -5.36)
    scene.add(houseWin)
    // Detailed blue/white POLICE motorcycle on right curb with windshield, handlebars, chrome exhaust, saddlebag decal & strobe!
    const bike = new THREE.Group()
    for (const wx of [-0.88, 0.88]) {
      addToonMesh(
        bike,
        new THREE.TorusGeometry(0.42, 0.13, 10, 18),
        toon(0x1f2937),
        outlineMat,
        [wx, 0.44, 0],
        1.05,
      )
      addToonMesh(
        bike,
        new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12),
        toon(0xcbd5e1),
        outlineMat,
        [wx, 0.44, 0],
        1.04,
      ).rotation.x = Math.PI / 2
    }
    // Engine block + chrome exhaust pipe
    addToonMesh(
      bike,
      new THREE.BoxGeometry(0.75, 0.46, 0.44),
      toon(0x94a3b8),
      outlineMat,
      [0.05, 0.62, 0],
      1.04,
    )
    const pipe = addToonMesh(
      bike,
      new THREE.CylinderGeometry(0.08, 0.1, 1.2, 8),
      toon(0xe2e8f0),
      outlineMat,
      [-0.45, 0.44, 0.28],
      1.06,
    )
    pipe.rotation.z = Math.PI / 2
    // Contoured black seat + blue/white fuel tank
    addToonMesh(
      bike,
      new THREE.BoxGeometry(0.95, 0.22, 0.44),
      toon(0x111827),
      outlineMat,
      [-0.18, 1.02, 0],
      1.05,
    )
    addToonMesh(
      bike,
      new THREE.BoxGeometry(0.78, 0.38, 0.48),
      toon(0x2563eb),
      outlineMat,
      [0.46, 1.08, 0],
      1.04,
    )
    addToonMesh(
      bike,
      new THREE.BoxGeometry(0.42, 0.16, 0.51),
      toon(0xf8fafc),
      outlineMat,
      [0.48, 1.12, 0],
      1.02,
    )
    // Slanted front fork + handlebars + windshield
    const fork = addToonMesh(
      bike,
      new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8),
      toon(0xcbd5e1),
      outlineMat,
      [0.84, 0.96, 0],
      1.06,
    )
    fork.rotation.z = 0.26
    addToonMesh(
      bike,
      new THREE.BoxGeometry(0.14, 0.58, 0.56),
      toon(0xe0f2fe),
      outlineMat,
      [0.96, 1.48, 0],
      1.04,
    )
    // Police saddlebag with crisp "POLICE" label + glowing blue strobe pole!
    addToonMesh(
      bike,
      new THREE.BoxGeometry(0.78, 0.46, 0.66),
      toon(0x1d4ed8),
      outlineMat,
      [-0.66, 0.84, 0],
      1.04,
    )
    const policeDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.24),
      new THREE.MeshBasicMaterial({
        map: createSignTexture('POLICE', color.logic, color.paper, color.paper),
      }),
    )
    policeDecal.position.set(-0.66, 0.86, 0.35)
    bike.add(policeDecal)
    addToonMesh(
      bike,
      new THREE.CylinderGeometry(0.035, 0.035, 0.45, 6),
      toon(0xcbd5e1),
      outlineMat,
      [-0.95, 1.24, 0],
      1.06,
    )
    const siren = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), toon(0x38bdf8, 0x38bdf8))
    siren.position.set(-0.95, 1.5, 0)
    bike.add(siren)
    bike.position.set(2.85, 0.26, -2.1)
    scene.add(bike)
    animatedProps.push({ mesh: siren, speed: 5.5, baseY: 1.5 })
    // Sidewalk curb + streetlamp + starry night sky dots
    addToonMesh(
      scene,
      new THREE.BoxGeometry(18, 0.28, 3.2),
      toon(0x94a3b8),
      outlineMat,
      [0, 0.14, -2.2],
      1.01,
    )
    addToonMesh(
      scene,
      new THREE.CylinderGeometry(0.1, 0.12, 5.2, 8),
      toon(0x334155),
      outlineMat,
      [5.0, 2.6, -3.4],
      1.04,
    )
    const lampBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 12),
      toon(0xfef08a, 0xfacc15),
    )
    lampBulb.position.set(5.0, 5.2, -3.4)
    scene.add(lampBulb)
    for (const [sx, sy] of [
      [1.8, 5.8],
      [3.5, 6.4],
      [5.4, 5.9],
      [-5.8, 6.2],
    ] as const) {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), toon(0xffffff, 0xffffff))
      star.position.set(sx, sy, -8)
      scene.add(star)
    }
  } else if (config.preset === 'courtroom') {
    // Ornate judge bench, red royal carpet runner, fluted pillars with plinths & capitals
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 16), toon(0xb91c1c))
    carpet.rotation.x = -Math.PI / 2
    carpet.position.set(0, 0.02, 0)
    carpet.receiveShadow = true
    scene.add(carpet)
    addToonMesh(
      scene,
      new THREE.BoxGeometry(6.4, 1.5, 1.5),
      toon(0x78350f),
      outlineMat,
      [0, 0.75, -3.6],
      1.02,
    )
    addToonMesh(
      scene,
      new THREE.BoxGeometry(6.8, 0.22, 1.75),
      toon(0xd97706),
      outlineMat,
      [0, 1.55, -3.6],
      1.02,
    )
    for (const x of [-4.6, 4.6]) {
      addToonMesh(
        scene,
        new THREE.BoxGeometry(1.1, 0.4, 1.1),
        toon(0xd6d3d1),
        outlineMat,
        [x, 0.2, -4.5],
        1.03,
      )
      addToonMesh(
        scene,
        new THREE.CylinderGeometry(0.42, 0.46, 5.4, 10),
        toon(0xe7e5e4),
        outlineMat,
        [x, 3.1, -4.5],
        1.03,
      )
      addToonMesh(
        scene,
        new THREE.BoxGeometry(1.1, 0.4, 1.1),
        toon(0xd97706),
        outlineMat,
        [x, 5.9, -4.5],
        1.03,
      )
    }
  } else if (config.preset === 'cafe' || config.preset === 'interrogation') {
    // Actual table WITH 4 legs + chairs + overhead pendant lamp!
    const isCafe = config.preset === 'cafe'
    const topMat = toon(isCafe ? 0xb45309 : 0x475569)
    const legMat = toon(0x1f2937)
    addToonMesh(
      scene,
      new THREE.BoxGeometry(3.2, 0.16, 1.6),
      topMat,
      outlineMat,
      [0, 1.05, -2.0],
      1.02,
    )
    for (const lx of [-1.35, 1.35]) {
      for (const lz of [-2.6, -1.4]) {
        addToonMesh(
          scene,
          new THREE.BoxGeometry(0.14, 1.02, 0.14),
          legMat,
          outlineMat,
          [lx, 0.51, lz],
          1.04,
        )
      }
    }
    // Hanging lamp shade + warm bulb
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), legMat)
    cord.position.set(0, 5.2, -2.0)
    const shade = addToonMesh(
      scene,
      new THREE.ConeGeometry(0.65, 0.5, 12),
      toon(isCafe ? 0xf59e0b : 0x334155),
      outlineMat,
      [0, 4.1, -2.0],
      1.04,
    )
    scene.add(cord)
    void shade
  } else if (config.preset === 'classroom') {
    // Green chalkboard + wooden tray + student desks WITH legs
    addToonMesh(
      scene,
      new THREE.BoxGeometry(7.2, 2.8, 0.2),
      toon(0x14532d),
      outlineMat,
      [0, 2.8, -4.8],
      1.02,
    )
    addToonMesh(
      scene,
      new THREE.BoxGeometry(7.4, 0.18, 0.32),
      toon(0xb45309),
      outlineMat,
      [0, 1.35, -4.65],
      1.02,
    )
    for (const dx of [-2.4, 2.4]) {
      addToonMesh(
        scene,
        new THREE.BoxGeometry(1.6, 0.12, 1.0),
        toon(0xd97706),
        outlineMat,
        [dx, 0.95, -2.4],
        1.02,
      )
      for (const lx of [-0.68, 0.68]) {
        addToonMesh(
          scene,
          new THREE.BoxGeometry(0.1, 0.92, 0.1),
          toon(0x334155),
          outlineMat,
          [dx + lx, 0.46, -2.4],
          1.04,
        )
      }
    }
  } else if (config.preset === 'cyber-alley' || config.preset === 'void-grid') {
    const grid = new THREE.GridHelper(32, 32, pal.accent, 0x312e81)
    grid.position.y = 0.02
    scene.add(grid)
    // Bright neon front fill so Blocky 3D characters pop crisply in the cyber alley!
    const frontFill = new THREE.PointLight(0x38bdf8, 2.2, 14)
    frontFill.position.set(0, 3.0, 4.2)
    scene.add(frontFill)
    const magentaRim = new THREE.PointLight(0xf43f5e, 1.9, 14)
    magentaRim.position.set(3.5, 3.4, -1.5)
    scene.add(magentaRim)
    for (const [bx, h, label, fg, border] of [
      [-4.6, 5.8, 'BKK 2099', color.logic, color.logic],
      [4.6, 6.4, 'CYBER BAR', color.drama, color.drama],
    ] as const) {
      addToonMesh(
        scene,
        new THREE.BoxGeometry(2.6, h, 3.2),
        toon(0x1e1b4b),
        outlineMat,
        [bx, h / 2, -4.4],
        1.02,
      )
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 0.72),
        new THREE.MeshBasicMaterial({
          map: createSignTexture(label, color.ink, fg, border),
        }),
      )
      sign.position.set(bx * 0.92, 3.6, -2.7)
      scene.add(sign)
      // Vertical neon accent light tubes cleanly on the inner alley edge (behind signs, zero intersection!)
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, h - 0.8, 0.12),
        toon(bx < 0 ? 0x22d3ee : 0xf43f5e, bx < 0 ? 0x22d3ee : 0xf43f5e),
      )
      strip.position.set(bx < 0 ? bx + 1.36 : bx - 1.36, h / 2, -2.92)
      scene.add(strip)
    }
    // Glowing road center dashes
    for (const rz of [-1.2, -3.2, -5.2]) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 1.1), toon(0x22d3ee, 0x22d3ee))
      dash.position.set(0, 0.03, rz)
      scene.add(dash)
    }
  } else {
    // Stylized arched hall / rooftop / arena with spotlight podium & glowing ring
    const podium = addToonMesh(
      scene,
      new THREE.CylinderGeometry(2.4, 2.7, 0.35, 20),
      toon(pal.accent),
      outlineMat,
      [0, 0.17, -1.8],
      1.02,
    )
    const archRing = addToonMesh(
      scene,
      new THREE.TorusGeometry(3.4, 0.22, 10, 28, Math.PI),
      toon(pal.accent, 0x221122),
      outlineMat,
      [0, 1.2, -4.6],
      1.03,
    )
    void podium
    void archRing
  }
}

/** Builds a stylized CanvasTexture outfit (collar, lapels, chest badge, belt & stitching) for Blocky 3D torsos. */
function createBlockyTorsoTexture(baseColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = baseColor
    ctx.fillRect(0, 0, 128, 128)
    // Subtle vertical seam + jacket collar & lapels
    ctx.fillStyle = color.paper
    ctx.beginPath()
    ctx.moveTo(46, 0)
    ctx.lineTo(64, 34)
    ctx.lineTo(82, 0)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = color.ink
    ctx.fillRect(61, 30, 6, 72)
    // Neon/gold chest emblem badge
    ctx.fillStyle = color.marquee
    ctx.fillRect(78, 28, 26, 16)
    ctx.strokeStyle = color.ink
    ctx.lineWidth = 4
    ctx.strokeRect(78, 28, 26, 16)
    // Pocket & stitched belt with buckle
    ctx.fillStyle = color['ink-soft']
    ctx.fillRect(0, 102, 128, 18)
    ctx.fillStyle = color.marquee
    ctx.fillRect(52, 104, 24, 14)
    ctx.strokeRect(52, 104, 24, 14)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Builds a toon-shaded, outlined Roblox-R6 character with CanvasTexture face & torso outfit, distinct 3D hats & props. */
function buildBlockyR6(
  spec: ThreeActorSpec,
  ramp: THREE.DataTexture,
  outlineMat: THREE.Material,
): RigHandles {
  const { config } = spec
  const root = new THREE.Group()

  const headMat = new THREE.MeshToonMaterial({ color: config.colors.head, gradientMap: ramp })
  const faceTex = createBlockyFaceTexture(config.face, config.colors.head)
  const faceMat = new THREE.MeshToonMaterial({ map: faceTex, gradientMap: ramp })
  const torsoMat = new THREE.MeshToonMaterial({ color: config.colors.torso, gradientMap: ramp })
  const torsoFrontTex = createBlockyTorsoTexture(config.colors.torso)
  const torsoFrontMat = new THREE.MeshToonMaterial({ map: torsoFrontTex, gradientMap: ramp })
  const armMat = new THREE.MeshToonMaterial({ color: config.colors.arms, gradientMap: ramp })
  const legMat = new THREE.MeshToonMaterial({ color: config.colors.legs, gradientMap: ramp })

  // Soft grounded contact shadow disc so Blocky 3D actors stay anchored over 2D Illustrated Environment Plates!
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.92, 20),
    new THREE.MeshBasicMaterial({ color: 0x0a0908, transparent: true, opacity: 0.42 }),
  )
  shadowDisc.rotation.x = -Math.PI / 2
  shadowDisc.position.set(0, 0.02, 0)
  root.add(shadowDisc)

  // Legs
  for (const side of [-0.27, 0.27]) {
    addToonMesh(
      root,
      new THREE.BoxGeometry(0.46, 1.0, 0.48),
      legMat,
      outlineMat,
      [side, 0.5, 0],
      1.05,
    )
  }

  // Torso with crisp stylized outfit front texture
  const torsoGeo = new THREE.BoxGeometry(1.06, 1.12, 0.54)
  const torsoMesh = new THREE.Mesh(torsoGeo, [
    torsoMat,
    torsoMat,
    torsoMat,
    torsoMat,
    torsoFrontMat,
    torsoMat,
  ])
  torsoMesh.position.set(0, 1.56, 0)
  torsoMesh.castShadow = true
  const torsoHull = new THREE.Mesh(torsoGeo, outlineMat)
  torsoHull.scale.setScalar(1.04)
  torsoMesh.add(torsoHull)
  root.add(torsoMesh)

  // Head with crisp CanvasTexture front face
  const headMaterials = [headMat, headMat, headMat, headMat, faceMat, headMat]
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.76), headMaterials)
  head.position.set(0, 2.54, 0)
  head.castShadow = true
  const headHull = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.76), outlineMat)
  headHull.scale.setScalar(1.05)
  head.add(headHull)
  root.add(head)

  // Distinct 3D Hats per enum!
  const goldMat = new THREE.MeshToonMaterial({ color: color.marquee, gradientMap: ramp })
  const darkMat = new THREE.MeshToonMaterial({ color: color['ink-soft'], gradientMap: ramp })
  const accentMat = new THREE.MeshToonMaterial({ color: color.onair, gradientMap: ramp })
  if (config.hat === 'tophat') {
    addToonMesh(
      head,
      new THREE.CylinderGeometry(0.58, 0.58, 0.08, 12),
      darkMat,
      outlineMat,
      [0, 0.42, 0],
      1.05,
    )
    addToonMesh(
      head,
      new THREE.CylinderGeometry(0.38, 0.42, 0.58, 12),
      darkMat,
      outlineMat,
      [0, 0.72, 0],
      1.05,
    )
  } else if (config.hat === 'cap') {
    addToonMesh(
      head,
      new THREE.BoxGeometry(0.82, 0.28, 0.82),
      accentMat,
      outlineMat,
      [0, 0.44, 0],
      1.05,
    )
    addToonMesh(
      head,
      new THREE.BoxGeometry(0.8, 0.08, 0.45),
      accentMat,
      outlineMat,
      [0, 0.34, 0.52],
      1.05,
    )
  } else if (config.hat === 'crown') {
    addToonMesh(
      head,
      new THREE.CylinderGeometry(0.44, 0.38, 0.34, 6),
      goldMat,
      outlineMat,
      [0, 0.52, 0],
      1.06,
    )
  } else if (config.hat === 'helmet') {
    const cyanMat = new THREE.MeshToonMaterial({ color: color.logic, gradientMap: ramp })
    addToonMesh(
      head,
      new THREE.BoxGeometry(0.92, 0.48, 0.92),
      cyanMat,
      outlineMat,
      [0, 0.32, 0],
      1.05,
    )
  } else if (config.hat === 'horns') {
    for (const sx of [-0.32, 0.32]) {
      const horn = addToonMesh(
        head,
        new THREE.ConeGeometry(0.14, 0.48, 7),
        accentMat,
        outlineMat,
        [sx, 0.58, 0],
        1.06,
      )
      horn.rotation.z = sx < 0 ? 0.35 : -0.35
    }
  } else if (config.hat === 'headphones') {
    addToonMesh(
      head,
      new THREE.TorusGeometry(0.46, 0.06, 8, 16, Math.PI),
      darkMat,
      outlineMat,
      [0, 0.12, 0],
      1.06,
    )
    for (const sx of [-0.46, 0.46]) {
      addToonMesh(
        head,
        new THREE.BoxGeometry(0.16, 0.34, 0.28),
        accentMat,
        outlineMat,
        [sx, 0.04, 0],
        1.06,
      )
    }
  }

  // Pivoted arms + distinct 3D props
  const leftArm = new THREE.Group()
  leftArm.position.set(-0.77, 2.04, 0)
  addToonMesh(
    leftArm,
    new THREE.BoxGeometry(0.4, 1.0, 0.44),
    armMat,
    outlineMat,
    [0, -0.42, 0],
    1.05,
  )
  root.add(leftArm)

  const rightArm = new THREE.Group()
  rightArm.position.set(0.77, 2.04, 0)
  addToonMesh(
    rightArm,
    new THREE.BoxGeometry(0.4, 1.0, 0.44),
    armMat,
    outlineMat,
    [0, -0.42, 0],
    1.05,
  )
  if (config.prop === 'sword') {
    const bladeMat = new THREE.MeshToonMaterial({ color: color.logic, gradientMap: ramp })
    addToonMesh(
      rightArm,
      new THREE.BoxGeometry(0.1, 0.95, 0.06),
      bladeMat,
      outlineMat,
      [0, -0.95, 0.42],
      1.06,
    )
    addToonMesh(
      rightArm,
      new THREE.BoxGeometry(0.36, 0.1, 0.12),
      goldMat,
      outlineMat,
      [0, -0.58, 0.3],
      1.06,
    )
  } else if (config.prop === 'pickaxe') {
    const woodMat = new THREE.MeshToonMaterial({ color: 0x8b5a2b, gradientMap: ramp })
    const cyanMat = new THREE.MeshToonMaterial({ color: color.logic, gradientMap: ramp })
    addToonMesh(
      rightArm,
      new THREE.BoxGeometry(0.1, 0.85, 0.1),
      woodMat,
      outlineMat,
      [0, -0.85, 0.34],
      1.06,
    )
    addToonMesh(
      rightArm,
      new THREE.BoxGeometry(0.68, 0.14, 0.12),
      cyanMat,
      outlineMat,
      [0, -1.24, 0.42],
      1.06,
    )
  } else if (config.prop === 'mic') {
    addToonMesh(
      rightArm,
      new THREE.CylinderGeometry(0.05, 0.05, 0.46, 8),
      darkMat,
      outlineMat,
      [0, -0.8, 0.25],
      1.06,
    )
    addToonMesh(
      rightArm,
      new THREE.SphereGeometry(0.14, 10, 10),
      accentMat,
      outlineMat,
      [0, -1.04, 0.28],
      1.06,
    )
  } else if (config.prop !== 'none') {
    addToonMesh(
      rightArm,
      new THREE.BoxGeometry(0.24, 0.34, 0.24),
      goldMat,
      outlineMat,
      [0, -0.85, 0.26],
      1.06,
    )
  }
  root.add(rightArm)

  const spacing = 2.15
  const offsetX = (spec.slotIndex - (spec.slotCount - 1) / 2) * spacing
  root.position.set(offsetX, 0, 0)

  return { id: spec.id, root, head, leftArm, rightArm }
}

/**
 * Single Shared WebGL Canvas rendering stylized toon-shaded 3D environments and Roblox-R6 actors.
 * Uses ref-driven pose/speaking updates so `WebGLRenderer` is NEVER torn down on dialogue changes.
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

  // Live animation state updated without tearing down WebGLRenderer!
  const liveActorStateRef = useRef<Record<string, { pose: CastPose; isSpeaking: boolean }>>({})
  liveActorStateRef.current = Object.fromEntries(
    actors.map((a) => [a.id, { pose: a.pose, isSpeaking: a.isSpeaking }]),
  )

  const stageKey = useMemo(
    () =>
      stageVisual
        ? `${stageVisual.preset}|${stageVisual.sky ?? ''}|${stageVisual.floor ?? ''}|${stageVisual.fog}|${stageVisual.camera}|${stageVisual.lighting}`
        : 'none',
    [stageVisual],
  )
  const actorShapeKey = useMemo(
    () =>
      actors
        .map(
          (a) =>
            `${a.id}:${a.slotIndex}/${a.slotCount}:${a.config.face}:${a.config.hat}:${a.config.prop}:${a.config.colors.head}:${a.config.colors.torso}:${a.config.colors.arms}:${a.config.colors.legs}`,
        )
        .join('|'),
    [actors],
  )

  const stageVisualRef = useRef(stageVisual)
  stageVisualRef.current = stageVisual
  const actorsRef = useRef(actors)
  actorsRef.current = actors

  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuild WebGL scene only when geometry/stage shape changes, never on pose/speaking ticks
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
    let activeDpr = Math.min(window.devicePixelRatio || 1, 1.5)
    renderer.setPixelRatio(activeDpr)
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = !transparent
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.replaceChildren(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80)
    const ramp = createToonRamp()
    const outlineMat = new THREE.MeshBasicMaterial({ color: 0x14110f, side: THREE.BackSide })
    const animatedProps: { mesh: THREE.Object3D; speed: number; baseY: number }[] = []

    const currentStage = stageVisualRef.current
    if (currentStage) {
      buildStageEnvironment(scene, currentStage, ramp, outlineMat, animatedProps)
      if (currentStage.camera === 'dramatic-low') camera.position.set(0, 1.35, 5.4)
      else if (currentStage.camera === 'over-shoulder') camera.position.set(2.4, 2.5, 4.9)
      else camera.position.set(0, 2.6, 6.4)
    } else {
      // Bright studio 3-point lighting for transparent Blocky-3D actors over Illustrated Environment Plates
      scene.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.15))
      const key = new THREE.DirectionalLight(0xfffbeb, 1.35)
      key.position.set(4, 7, 6)
      scene.add(key)
      const rim = new THREE.PointLight(0x38bdf8, 1.8, 16)
      rim.position.set(-4, 4, -2)
      scene.add(rim)
      camera.position.set(0, 2.0, 5.1)
    }
    camera.lookAt(0, 1.65, 0)

    const rigs = actorsRef.current.map((spec) => {
      const rig = buildBlockyR6(spec, ramp, outlineMat)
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

    let visible = true
    const visObs =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            visible = entry?.isIntersecting ?? true
          })
        : null
    visObs?.observe(container)

    let rafId = 0
    let lastDraw = 0
    let ewmaRenderMs = 4
    let slowStreak = 0
    let drsApplied = false
    const start = performance.now()

    const renderFrame = (now: number) => {
      if (!reducedMotion) rafId = requestAnimationFrame(renderFrame)
      if (!visible || document.visibilityState === 'hidden') return

      const liveMap = liveActorStateRef.current
      const anySpeaking = rigs.some((r) => liveMap[r.id]?.isSpeaking)
      const isOrbiting = currentStage?.camera === 'orbit-slow'
      // Adaptive FPS throttle: 60fps while speaking/orbiting, ~20fps calm idle (~65% less GPU burn!)
      const minInterval = anySpeaking || isOrbiting ? 16 : 48
      if (now - lastDraw < minInterval) return
      lastDraw = now

      const t0 = performance.now()
      const t = (now - start) / 1000
      if (isOrbiting && !reducedMotion) {
        camera.position.x = Math.sin(t * 0.25) * 2.2
        camera.lookAt(0, 1.65, 0)
      }
      for (const item of animatedProps) {
        if (!reducedMotion) {
          item.mesh.position.y = item.baseY + Math.sin(t * item.speed) * 0.16
        }
      }
      let level = 0
      try {
        level = rmsRef.current?.() ?? 0
      } catch {
        level = 0
      }
      const open = computeMouthOpenness(level)
      for (const rig of rigs) {
        const live = liveMap[rig.id]
        const isSpeaking = live?.isSpeaking ?? false
        const pose = live?.pose ?? 'neutral'
        const talk = isSpeaking ? Math.max(0.25, open) : 0
        rig.root.position.y = reducedMotion ? 0 : Math.abs(Math.sin(t * 6)) * talk * 0.14
        rig.head.rotation.y = reducedMotion ? 0 : Math.sin(t * 1.8) * 0.12
        if (pose === 'shocked-rage') {
          rig.leftArm.rotation.x = -2.4
          rig.rightArm.rotation.x = -2.4
        } else if (pose === 'roast-laugh') {
          rig.leftArm.rotation.x = -0.3
          rig.rightArm.rotation.x = -1.1 - talk * 0.4
        } else if (pose === 'facepalm-done') {
          rig.leftArm.rotation.x = -1.9
          rig.rightArm.rotation.x = 0.1
        } else {
          rig.leftArm.rotation.x = Math.sin(t * 3) * 0.15 - talk * 0.5
          rig.rightArm.rotation.x = -Math.sin(t * 3) * 0.15 - talk * 0.5
        }
      }
      renderer.render(scene, camera)

      // Dynamic Resolution Scaling (DRS): automatically step down DPR/shadows on slow GPUs!
      const dt = performance.now() - t0
      ewmaRenderMs = ewmaRenderMs * 0.85 + dt * 0.15
      if (!drsApplied && ewmaRenderMs > 14) {
        slowStreak += 1
        if (slowStreak >= 10) {
          drsApplied = true
          activeDpr = 1
          renderer.setPixelRatio(1)
          renderer.shadowMap.enabled = false
          onResize()
        }
      } else {
        slowStreak = 0
      }
    }

    renderFrame(start)

    return () => {
      cancelAnimationFrame(rafId)
      resizeObs?.disconnect()
      visObs?.disconnect()
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose()
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          for (const mat of mats) mat.dispose()
        }
      })
      ramp.dispose()
      outlineMat.dispose()
      renderer.dispose()
    }
  }, [stageKey, actorShapeKey, transparent, reducedMotion])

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
