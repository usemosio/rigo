// Stickman: pale round head, heavy charcoal strokes, orange scarf. Its own long limbs (1 PoC unit = 0.4 m).
import type { Recipe } from '../../core/types.ts'

export type StickmanOptions = { scarf?: string; ink?: string; hat?: Record<string, unknown> | null }

export function stickman(o: StickmanOptions = {}): Recipe {
  return {
    id: 'mosio.stickman@1', actor: 'stickman', timingOffset: 0,
    capabilities: ['locomotion.biped', 'arm.left', 'arm.right', 'grip.left', 'grip.right', 'face.eyes', 'face.brows', 'face.mouth', 'gaze'],
    proportions: {
      height: 1.64, pelvisHeight: 0.588, hipWidth: 0.02, hipDrop: 0.005, ankleHeight: 0.036, thighRatio: 0.51, stanceWidth: 0.1, footLength: 0.17,
      spine: 0.2, chest: 0.2, neck: 0.136, headPivot: 0.04, headCenter: 0.172, headRadius: 0.3,
      shoulderWidth: 0.025, shoulderHeight: 0, upperArm: 0.256, forearm: 0.228, gripDistance: 0.045, armSpread: 0.3, torsoDepth: 0.03,
    },
    style: { scarf: o.scarf ?? '#f45827', ink: o.ink ?? '#201d26', hat: o.hat ?? null },
  }
}
