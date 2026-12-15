// C · render side: a three-strand comb-over that bounces, and suspenders over the belly.
import { definePart, figureAdapterWith } from '@usemosio/rigo/figure'

export const combover = definePart('combover', c => {
  const T = c.three, r = c.head.rx, m = c.material({ color: String(c.params.color ?? '#3a2a20') })
  const strands: InstanceType<typeof T.Group>[] = []
  for (let i = 0; i < 3; i++) {
    const g = new T.Group(); g.position.set(-r * 0.2 + i * r * 0.18, c.head.ry * 0.97, -r * 0.05); c.anchors.head.add(g)
    const pts = [new T.Vector3(0, 0, 0), new T.Vector3(r * 0.25, r * 0.12, r * 0.05), new T.Vector3(r * 0.55, r * 0.02, r * 0.1)]
    const mesh = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 12, r * 0.025, 6), m); g.add(mesh); c.outline(mesh)
    strands.push(g)
  }
  return { hidesHairTop: true, update(_p, ctx) { strands.forEach((g, i) => { g.rotation.z = 0.12 * Math.sin(ctx.t * 6 + i) }) } }
})
export const suspenders = definePart('suspenders', c => {
  const T = c.three, tr = c.figure.torso.radius, depth = tr * c.figure.torso.depth, m = c.material({ color: String(c.params.color ?? '#c0392b') })
  const d = c.rig.dims
  for (const s of [-1, 1]) {
    const pts = [new T.Vector3(s * tr * 0.35, d.chest * 0.95, depth * 0.6), new T.Vector3(s * tr * 0.42, 0, depth * 1.02), new T.Vector3(s * tr * 0.38, -d.spine * 0.9, depth * 1.0)]
    const strap = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 16, tr * 0.06, 6), m); c.anchors.chest.add(strap); c.outline(strap)
    const back = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p.x, p.y, -p.z))), 16, tr * 0.06, 6), m); c.anchors.chest.add(back)
  }
})
export default figureAdapterWith([combover, suspenders])
