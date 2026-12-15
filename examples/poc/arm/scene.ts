// PoC: current figure arms (left) vs one continuous skinned body (right), same recipe, same rig, same poses.
// Five static arm poses, one per frame. Stills only.
import { shot, character, scoreFromTuples, defineVerb, defineExtension, fixedCamera, type Performance, type V3, type Recipe } from '@usemosio/rigo'
import { POC_ID } from './skinned.three.ts'

const tone = '#c9b29b'
export const neutral = character({
  id: 'neutral', proportions: { height: 1.7, headRatio: 0.15, build: 0.35, torsoDepth: 0.62 },
  skin: tone, top: { kind: 'shirt', sleeves: 'none', color: tone }, bottom: { kind: 'pants', color: tone }, shoes: tone,
  hair: { style: 'none' }, face: { eyes: { style: 'dot', size: 0.1 }, mouth: { style: 'none' }, brows: { style: 'none' }, cheeks: { blush: false } },
  outline: false,
})
const poc: Recipe = { ...neutral, id: POC_ID, actor: 'poc', style: { ...neutral.style, color: tone } }

// Arm poses in chest space, relative to each shoulder (s = +1 left, −1 right).
const POSES: ((s: number, R: number) => { t: V3; pole: V3 } | null)[] = [
  () => null,                                                                  // 0 rest
  (s, R) => ({ t: [s * 0.97 * R, 0, 0], pole: [0, -0.2, -1] }),                // 1 abducted 90°
  (s, R) => ({ t: [s * 0.05, 0.42 * R, 0.42 * R], pole: [s * 0.25, -1, 0] }),  // 2 forward, elbow 90°
  (s, R) => ({ t: [s * 0.25 * R, 0.88 * R, 0.08 * R], pole: [s, 0, -0.3] }),   // 3 overhead
  (s, R) => ({ t: [-s * 0.26, -0.06, 0.16], pole: [s * 0.6, -1, -0.4] }),      // 4 elbow flexed hard, hand to the far shoulder
]
export const armPose = defineVerb({
  id: 'poc.armPose@1', verb: 'armPose', envelope: { in: 0, out: 0 },
  arms: c => {
    const f = Math.round(c.t * 24), out: Record<string, unknown> = {}
    for (const side of ['L', 'R'] as const) {
      const sh = c.shoulder[side], P = POSES[f]?.(side === 'L' ? 1 : -1, c.reach)
      if (!sh || !P) continue
      out[side] = { target: [sh[0] + P.t[0], sh[1] + P.t[1], sh[2] + P.t[2]], pole: P.pole, open: 0.6 }
    }
    return out
  },
})
const perf: Performance = {
  id: 'arm-poc', roles: ['current', 'improved'],
  build: role => ({ score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: 5 }, [['armPose', 0, 5, {}], ['hold', 0, 5, {}]]), world: {}, props: [], start: { p: [role === 'current' ? -0.85 : 0.85, 0, 0], yaw: 0 } }),
}
export const base = (name: string, pos: V3) => shot({
  name, fps: 24, frames: 5, size: [1600, 1000], seed: 1, cast: { current: neutral, improved: poc },
  performance: perf, camera: fixedCamera({ pos, look: [0, 1.12, 0], fov: 34 }),
  stage: { kind: 'studio', background: '#e6e8ec' }, extensions: [defineExtension({ id: 'poc', verbs: [armPose] })], adapters: ['./skinned.three.ts'],
})
export default base('arm-poc-front', [0, 1.2, 3.9])
