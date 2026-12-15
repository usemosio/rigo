// Browser-safe: derive a shot variant (actor swap, size, camera, stage, style) identically in Node and in the page.
import * as S from '../shot.ts'
import { grandpa } from '../actors/grandpa/recipe.ts'
import { stickman } from '../actors/stickman/recipe.ts'
import { beanVendor } from '../actors/beanVendor/recipe.ts'

const BUILTIN = { grandpa, stickman, beanVendor } as const
export type Variant = { cast?: Record<string, string>; size?: readonly [number, number]; camera?: string; stage?: string; style?: Record<string, unknown> }

export function cameraFromSpec(spec: string | undefined, fallback: S.CameraFn): S.CameraFn {
  if (!spec) return fallback
  const n = (i: number, d: number) => { const v = spec.split(':')[i]; return v === undefined || v === '' ? d : Number(v) }
  if (spec === 'fixed') return S.fixedCamera()
  if (spec === 'shop') return S.shopCamera()
  if (spec === 'closeup') return S.shopCamera({ closeUps: [{ from: 150, to: 200 }] })
  if (spec.startsWith('orbit')) return S.orbitCamera({ azimuth: n(1, 0), elevation: n(2, 8), ...(spec.split(':')[3] ? { distance: n(3, 3), lookAt: n(4, 0.5) } : {}) })
  throw new Error(`Unknown camera "${spec}". Use shop | fixed | closeup | orbit:<azimuth>[:<elevation>[:<distance>:<lookAt>]]`)
}

export function makeVariant(base: S.Shot, v: Variant): S.Shot {
  const cast: Record<string, S.Shot['cast'][string]> = { ...base.cast }
  for (const [role, name] of Object.entries(v.cast ?? {})) {
    const f = BUILTIN[name as keyof typeof BUILTIN]
    if (!f) throw new Error(`Unknown built-in actor "${name}". Known: ${Object.keys(BUILTIN).join(', ')}`)
    cast[role] = f()
  }
  if (v.style) for (const k of Object.keys(cast)) cast[k] = { ...cast[k], style: { ...cast[k].style, ...v.style } }
  return S.shot({
    ...base, cast, size: v.size ?? base.size, camera: cameraFromSpec(v.camera, base.camera),
    stage: v.stage === 'studio' ? { kind: 'studio', post: null, shelf: false, tableUnder: ['cup'] } : base.stage,
  })
}
