// Character check: front / side / back / three-quarter close-up cuts of Mbok Sari (one still per angle).
import { shot, performance, orbitCamera, framing, sequence } from '@usemosio/rigo'
import { sari } from './sari.ts'

export default shot({
  name: 'sari-turnaround', fps: 24, frames: 5, size: [1080, 1920], seed: 1, cast: { lead: sari },
  performance: performance('lead', [['idle', 0, 5, {}]], { frames: 5 }),
  camera: sequence([
    { from: 0, camera: orbitCamera({ role: 'lead', azimuth: 0 }) },
    { from: 1, camera: orbitCamera({ role: 'lead', azimuth: 90 }) },
    { from: 2, camera: orbitCamera({ role: 'lead', azimuth: 180 }) },
    { from: 3, camera: orbitCamera({ role: 'lead', azimuth: -45 }) },
    { from: 4, camera: framing({ role: 'lead', size: 'closeup', azimuth: 20 }) },
  ]),
  stage: { kind: 'studio', background: '#eef2f5' },
  adapters: ['./bakul.ts'],
})
