import { sdfFn, sdfWorld, qNorm } from '../../src/index.ts'
let worst = 0
const shapes: any[] = [{ kind: 'sphere', radius: 0.05 }, { kind: 'cylinder', radius: 0.026, height: 0.126 }, { kind: 'box', size: [0.084, 0.12, 0.074] }]
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5
for (let i = 0; i < 2000; i++) {
  const sh = shapes[i % 3], pose = { p: [rnd(), rnd(), rnd()] as any, q: qNorm([rnd(), rnd(), rnd(), rnd()]) as any }
  const p: any = [pose.p[0] + rnd() * 0.3, pose.p[1] + rnd() * 0.3, pose.p[2] + rnd() * 0.3]
  worst = Math.max(worst, Math.abs(sdfFn(sh, pose)(p) - sdfWorld(sh, pose, p)))
}
console.log('max |sdfFn - sdfWorld|', worst)
