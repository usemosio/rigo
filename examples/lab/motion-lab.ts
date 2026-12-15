// M11 motion lab: three different characters perform the same score side by side (idle, walk with a turn, take a
// glass from a tall table, react, wave, point). Used for before/after comparisons of motion quality.
import { shot, scoreFromTuples, anchor, establishing, type Performance, type PropDef, type TrackTuple } from '@usemosio/rigo'
import { nenek } from '../characters/nenek.ts'
import { robot } from '../characters/robot.ts'
import { vendor } from '../characters/vendor.ts'

const s = (sec: number) => Math.round(sec * 24)
const FRAMES = s(9)
const LANES: Record<string, number> = { a: -1.6, b: 0, c: 1.6 }
const TABLE_H = 0.78
const tracks: TrackTuple[] = [
  ['walkTo', s(1.5), s(3.6), { target: 'mark' }],
  ['turnTo', s(3.6), s(4.2), { target: 'tableSpot' }],
  ['take', s(4.3), s(5.4), { prop: 'glass', hand: 'right' }],
  ['carry', s(5.4), FRAMES, { prop: 'glass', hand: 'right', at: 'chest' }],
  ['turn', s(5.4), s(6.0), { face: '+Z' }],
  ['react', s(6.0), s(7.0), { emotion: 'joy', weight: 0.9 }],
  ['wave', s(6.6), s(7.8), { hand: 'left', gaze: 'camera' }],
  ['pointAt', s(7.8), s(9.0), { hand: 'left', target: 'sky' }],
]
const perf: Performance = {
  id: 'motion-lab', roles: Object.keys(LANES),
  build: role => {
    const x = LANES[role]
    const glass: PropDef = { id: 'glass', model: 'glass', handle: [-0.035, 0.05, 0], rest: anchor([x + 0.38, TABLE_H, -0.55]) }
    return {
      score: scoreFromTuples({ fpsNum: 24, fpsDen: 1, durationFrames: FRAMES }, tracks),
      world: { mark: [x, 0, -0.35], tableSpot: [x + 0.38, 0.9, -0.55], sky: [x - 0.8, 2.2, -1] },
      props: [glass],
      start: { p: [x - 0.35, 0, 0.55], yaw: 0 },
    }
  },
}
export default shot({
  name: 'motion-lab', fps: 24, frames: FRAMES, size: [1920, 1080], seed: 5,
  cast: { a: nenek, b: robot, c: vendor },
  performance: perf,
  camera: establishing({ center: [0, 0.8, -0.2], distance: 5.2, height: 0.35, azimuth: 0 }),
  stage: { kind: 'studio', background: '#e9eef2', pieces: Object.values(LANES).map(x => ({ kind: 'sideTable', at: [x + 0.38, 0, -0.55] as [number, number, number], params: { height: TABLE_H } })) },
})
