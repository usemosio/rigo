// Pak Arif: oversized round head, ribbed grey cap, round glasses, divided white moustache,
// red check shirt with cream buttons, blue sarong. Measurements from the legacy PoC (1 PoC unit = 0.4 m).
import type { Recipe } from '../../core/types.ts'

export type GrandpaOptions = { shirt?: 'red-plaid' | 'green-plaid' | 'blue-plaid'; sarong?: 'blue-check' | 'maroon-check'; hat?: Record<string, unknown> | null; raincoat?: boolean }

export function grandpa(o: GrandpaOptions = {}): Recipe {
  return {
    id: 'mosio.grandpa@1', actor: 'grandpa', timingOffset: 0.04,
    capabilities: ['locomotion.biped', 'arm.left', 'arm.right', 'grip.left', 'grip.right', 'face.eyes', 'face.brows', 'face.mouth', 'gaze'],
    proportions: {
      height: 1.66, pelvisHeight: 0.36, hipWidth: 0.085, hipDrop: 0.03, ankleHeight: 0.04, thighRatio: 0.5, stanceWidth: 0.1, footLength: 0.18,
      spine: 0.07, chest: 0.11, neck: 0.22, headPivot: 0.05, headCenter: 0.398, headRadius: 0.43,
      shoulderWidth: 0.187, shoulderHeight: 0.195, upperArm: 0.156, forearm: 0.146, gripDistance: 0.05, armSpread: 0.33, torsoDepth: 0.24,
    },
    style: { shirt: o.shirt ?? 'red-plaid', sarong: o.sarong ?? 'blue-check', hat: o.hat ?? null, raincoat: o.raincoat ?? false },
  }
}
