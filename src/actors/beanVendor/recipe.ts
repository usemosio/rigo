// Bean vendor: an original illustrated street-food seller. Pear-shaped body with a painted apron,
// thick brown line, big graphic expressions. Drawn on a Canvas card anchored at the soles.
import type { Recipe } from '../../core/types.ts'

export type BeanVendorOptions = { apron?: string; shirt?: string; skin?: string; hat?: Record<string, unknown> | null }

export function beanVendor(o: BeanVendorOptions = {}): Recipe {
  return {
    id: 'mosio.beanVendor@1', actor: 'beanVendor', timingOffset: 0.02,
    capabilities: ['locomotion.biped', 'arm.left', 'arm.right', 'grip.left', 'grip.right', 'face.eyes', 'face.brows', 'face.mouth', 'gaze'],
    proportions: {
      height: 1.45, pelvisHeight: 0.5, hipWidth: 0.07, hipDrop: 0.03, ankleHeight: 0.03, thighRatio: 0.5, stanceWidth: 0.09, footLength: 0.14,
      spine: 0.15, chest: 0.15, neck: 0.1, headPivot: 0.04, headCenter: 0.26, headRadius: 0.25,
      shoulderWidth: 0.17, shoulderHeight: 0.12, upperArm: 0.22, forearm: 0.2, gripDistance: 0.05, armSpread: 0.3, torsoDepth: 0.17,
    },
    style: { apron: o.apron ?? '#f3ead2', shirt: o.shirt ?? '#2f8f83', skin: o.skin ?? '#e9b27c', hat: o.hat === undefined ? { kind: 'kopiah', color: '#2b2730' } : o.hat },
  }
}
