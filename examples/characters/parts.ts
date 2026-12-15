// Level 3 · a custom part (trusted TS): a flower brooch pinned to the side of a hijab or hair.
// It positions itself from the head measurements, so it follows any head size.
import { definePart, figureAdapterWith } from '../../src/figure/three.ts'

export const flowerPin = definePart('flower-pin', c => {
  const T = c.three, side = c.params.side === 'right' ? -1 : 1
  const g = new T.Group(); c.anchors.head.add(g)
  // Just outside a hijab shell (1.13 × head) so it sits on the cloth; works on bare heads too.
  g.position.set(side * c.head.rx * 1.1, c.head.ry * 0.3, c.head.rz * 0.42)
  g.lookAt(g.position.clone().multiplyScalar(3))
  const petal = c.material({ color: String(c.params.color ?? '#f7a1c4'), roughness: 0.6 })
  const k = c.head.rx * 0.12
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    const m = new T.Mesh(new T.SphereGeometry(1, 16, 10).scale(k * 0.55, k * 0.9, k * 0.25), petal)
    m.position.set(Math.cos(a) * k * 0.8, Math.sin(a) * k * 0.8, 0); m.rotation.z = a - Math.PI / 2; g.add(m); c.outline(m)
  }
  const center = new T.Mesh(new T.SphereGeometry(k * 0.45, 16, 12), c.material({ color: '#ffd166' })); center.position.z = k * 0.15; g.add(center)
  return { update: (_pose, ctx) => { g.rotation.z = 0.05 * Math.sin(ctx.t * 1.3) } }
})

/** Figure adapter that also knows the custom part. Listed in shot({ adapters: ['./parts.ts'] }). */
export const figureWithFlower = figureAdapterWith([flowerPin])
