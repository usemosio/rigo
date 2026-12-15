// Close three-quarter view of one lane of the motion lab.
import { shot, framing } from '@usemosio/rigo'
import lab from './motion-lab.ts'
export default shot({ ...lab, name: 'motion-lab-b', size: [1080, 1080], camera: framing({ role: 'b', size: 'full', azimuth: 40, elevation: 4, avoid: false }) })
