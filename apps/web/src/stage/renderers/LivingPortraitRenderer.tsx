import type { ActorVisual, CastPose } from '@ep/contracts'
import { useReducedMotion } from 'motion/react'
import { type MutableRefObject, useEffect, useRef, useState } from 'react'
import { computeMouthOpenness } from '../CastRig.tsx'
import { subscribeStageFrame } from '../stageClock.ts'

type LivingPortraitConfig = Extract<ActorVisual, { kind: 'living-portrait' }>

interface LivingPortraitRendererProps {
  src: string
  alt: string
  pose: CastPose
  config: LivingPortraitConfig
  isSpeaking?: boolean
  getVoiceRmsLevel?: (() => number) | undefined
  className?: string
}

interface LivePortraitState {
  config: LivingPortraitConfig
  isSpeaking: boolean
  pose: CastPose
  getVoiceRmsLevel?: (() => number) | undefined
}

const VERT_SRC = `
attribute vec2 aPos;
attribute vec2 aUv;
varying vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const FRAG_SRC = `
precision mediump float;
uniform sampler2D uTex;
uniform float uTime;
uniform float uBlink;
uniform float uMouth;
uniform float uEyeY;
uniform float uMouthY;
uniform float uMouthW;
uniform float uBreath;
varying vec2 vUv;

void main() {
  vec2 uv = vUv;

  float headMask = smoothstep(0.92, 0.25, uv.y);
  float breathY = sin(uTime * 1.9) * 0.0045 * uBreath * headMask;
  float tiltX = sin(uTime * 1.15) * 0.004 * uBreath * headMask * (0.65 - uv.y);
  uv.y += breathY;
  uv.x += tiltX;

  if (uBlink > 0.001) {
    float ex = abs(uv.x - 0.5);
    float eyeBandX = smoothstep(0.24, 0.14, ex) * smoothstep(0.03, 0.07, ex);
    float dyEye = uv.y - uEyeY;
    float eyeInfluence = exp(-pow(dyEye / 0.032, 2.0)) * eyeBandX;
    uv.y -= dyEye * eyeInfluence * uBlink * 0.82;
  }

  if (uMouth > 0.001) {
    float dx = (uv.x - 0.5) / max(0.04, uMouthW);
    float dy = (uv.y - uMouthY) / 0.048;
    float radial = exp(-(dx * dx + dy * dy));
    float lowerMask = smoothstep(-0.2, 0.8, dy);
    uv.y -= uMouth * 0.028 * radial * (0.35 + 0.65 * lowerMask);
    uv.x -= (uv.x - 0.5) * uMouth * 0.04 * radial;
  }

  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    discard;
  }
  vec4 col = texture2D(uTex, uv);
  if (uMouth > 0.08 && col.a > 0.1) {
    float mdx = (vUv.x - 0.5) / max(0.03, uMouthW * 0.62);
    float mdy = (vUv.y - (uMouthY + 0.008)) / max(0.008, 0.018 * uMouth);
    float inner = smoothstep(1.0, 0.35, mdx * mdx + mdy * mdy);
    col.rgb *= (1.0 - inner * 0.42 * min(1.0, uMouth));
  }
  gl_FragColor = col;
}
`

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, src)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function mountLivingPortraitGl(
  canvas: HTMLCanvasElement,
  src: string,
  liveRef: MutableRefObject<LivePortraitState>,
  onFallback: () => void,
): () => void {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: false,
    antialias: true,
    powerPreference: 'default',
  })
  if (!gl) {
    onFallback()
    return () => {}
  }

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC)
  const program = gl.createProgram()
  if (!vs || !fs || !program) {
    onFallback()
    return () => {}
  }
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    onFallback()
    return () => {}
  }
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGLRenderingContext.useProgram is a WebGL API, not a React hook
  gl.useProgram(program)

  const quad = new Float32Array([
    -1, -1, 0, 1, 1, -1, 1, 1, -1, 1, 0, 0, -1, 1, 0, 0, 1, -1, 1, 1, 1, 1, 1, 0,
  ])
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW)

  const aPos = gl.getAttribLocation(program, 'aPos')
  const aUv = gl.getAttribLocation(program, 'aUv')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0)
  gl.enableVertexAttribArray(aUv)
  gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8)

  const uTime = gl.getUniformLocation(program, 'uTime')
  const uBlink = gl.getUniformLocation(program, 'uBlink')
  const uMouth = gl.getUniformLocation(program, 'uMouth')
  const uEyeY = gl.getUniformLocation(program, 'uEyeY')
  const uMouthY = gl.getUniformLocation(program, 'uMouthY')
  const uMouthW = gl.getUniformLocation(program, 'uMouthW')
  const uBreath = gl.getUniformLocation(program, 'uBreath')

  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

  let disposed = false
  let texReady = false
  let unsub: (() => void) | null = null
  let smoothMouth = 0
  let nextBlinkSec = 2.6 + Math.random() * 2.2

  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    if (disposed) return
    try {
      const w = Math.min(768, img.naturalWidth || 512)
      const h = Math.min(768, img.naturalHeight || 512)
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
      texReady = true
    } catch {
      onFallback()
      return
    }

    unsub = subscribeStageFrame(
      (nowMs) => {
        if (disposed || !texReady) return
        const { config: c, isSpeaking: speaking, getVoiceRmsLevel: readRms } = liveRef.current
        const t = nowMs / 1000

        let blink = 0
        if (c.blinkRate > 0) {
          const dtBlink = t - nextBlinkSec
          if (dtBlink >= 0 && dtBlink <= 0.16) {
            blink = Math.sin((dtBlink / 0.16) * Math.PI)
          } else if (dtBlink > 0.16) {
            const avgGap = Math.max(1.5, 60 / c.blinkRate)
            nextBlinkSec = t + avgGap * (0.65 + Math.random() * 0.7)
          }
        }

        let targetMouth = 0
        if (speaking) {
          let rms = 0
          try {
            rms = readRms?.() ?? 0
          } catch {
            rms = 0
          }
          const gated = computeMouthOpenness(rms)
          const syllable = 0.42 + 0.35 * Math.abs(Math.sin(t * 14.5)) + 0.23 * Math.sin(t * 23.0)
          targetMouth = Math.min(1.4, (gated > 0.02 ? gated : syllable * 0.75) * c.lipSyncGain)
        }
        smoothMouth += (targetMouth - smoothMouth) * 0.32

        gl.clearColor(0, 0, 0, 0)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.uniform1f(uTime, t)
        gl.uniform1f(uBlink, blink)
        gl.uniform1f(uMouth, smoothMouth)
        gl.uniform1f(uEyeY, c.eyeY)
        gl.uniform1f(uMouthY, c.mouthY)
        gl.uniform1f(uMouthW, c.mouthWidth)
        gl.uniform1f(uBreath, c.breathAmp)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
      },
      { targetFps: 60 },
    )
  }
  img.onerror = () => {
    if (!disposed) onFallback()
  }
  img.src = src

  return () => {
    disposed = true
    unsub?.()
    gl.deleteTexture(tex)
    gl.deleteBuffer(buf)
    gl.deleteProgram(program)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
  }
}

/**
 * Tier-1 Living Photorealistic Portrait Renderer.
 * Drives natural blinking, 2.5D head breathing, and multi-language acoustic lip-sync at 60fps via shared StageClock.
 */
export function LivingPortraitRenderer({
  src,
  alt,
  pose,
  config,
  isSpeaking = false,
  getVoiceRmsLevel,
  className = '',
}: LivingPortraitRendererProps) {
  const reducedMotion = useReducedMotion()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const fallback = failedSrc === src

  const liveRef = useRef<LivePortraitState>({
    config,
    isSpeaking,
    pose,
    getVoiceRmsLevel,
  })
  liveRef.current = { config, isSpeaking, pose, getVoiceRmsLevel }

  useEffect(() => {
    if (reducedMotion || fallback) return
    const canvas = canvasRef.current
    if (!canvas) return
    return mountLivingPortraitGl(canvas, src, liveRef, () => setFailedSrc(src))
  }, [src, reducedMotion, fallback])

  if (reducedMotion || fallback) {
    return (
      <img
        src={src}
        alt={alt}
        draggable={false}
        className={`h-full w-full origin-bottom animate-breathe object-contain object-bottom motion-reduce:animate-none ${className}`}
      />
    )
  }

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={alt}
      className={`h-full w-full object-contain object-bottom drop-shadow-lg ${className}`}
    />
  )
}
