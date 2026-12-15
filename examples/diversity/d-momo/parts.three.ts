// D · render side: a clay sprout (stem + two leaves) that wobbles with a little delay after head motion.
import { definePart, figureAdapterWith } from '@usemosio/rigo/figure'
import { ellipsoid } from '@usemosio/rigo/model'

export const sprout = definePart('sprout', c => {
  const T = c.three, r = c.head.rx, m = c.material({ color: String(c.params.color ?? '#7cc47f') })
  const g = new T.Group(); c.anchors['head.top'].add(g); g.position.y = -r * 0.05
  const stem = new T.Mesh(new T.CylinderGeometry(r * 0.04, r * 0.05, r * 0.35, 8), m); stem.position.y = r * 0.17; g.add(stem)
  const leaves = [-1, 1].map(s => { const l = new T.Mesh(ellipsoid(r * 0.2, r * 0.07, r * 0.11, 16), m); l.position.set(s * r * 0.17, r * 0.36, 0); l.rotation.z = s * 0.5; g.add(l); return l })
  return { update(pose, ctx) { const sway = Math.sin(ctx.t * 5.5) * 0.12 + 0.25 * (pose.face['eye.x'] ?? 0) * 0.3; g.rotation.z = sway; leaves.forEach((l, i) => { l.rotation.x = 0.2 * Math.sin(ctx.t * 4 + i) }) } }
})
export default figureAdapterWith([sprout])
