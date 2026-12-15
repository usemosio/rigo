// B · render side: flat tote bag on a strap, hoop earrings, and an editorial backdrop of flat colour shapes.
import { definePart, figureAdapterWith } from '@usemosio/rigo/figure'
import { defineSet } from '@usemosio/rigo/render'

export const tote = definePart('tote', c => {
  const T = c.three, tr = c.figure.torso.radius, depth = tr * c.figure.torso.depth
  const bag = new T.Group(); c.anchors.chest.add(bag)
  const body = new T.Mesh(new T.BoxGeometry(tr * 1.1, tr * 1.25, 0.03), c.material({ color: String(c.params.color ?? '#f2b134') }))
  bag.add(body); bag.position.set(-tr * 1.15, -c.rig.dims.spine * 0.9, depth * 0.2)
  const strapM = c.material({ color: String(c.params.strap ?? '#203a5a') })
  const strap = new T.Mesh(new T.BoxGeometry(0.018, 1, 0.012), strapM); c.anchors.chest.add(strap)
  const pocket = new T.Mesh(new T.BoxGeometry(tr * 0.7, tr * 0.35, 0.034), strapM); pocket.position.y = -tr * 0.2; bag.add(pocket)
  const top = new T.Vector3(-c.rig.dims.shoulderWidth * 0.95, c.rig.dims.shoulderHeight + 0.01, 0)
  return {
    update(_p, ctx) {
      bag.rotation.z = 0.04 * Math.sin(ctx.t * 1.7)
      const a = top, b = bag.position.clone().add(new T.Vector3(0, tr * 0.6, 0))
      strap.position.copy(a).lerp(b, 0.5); strap.scale.y = a.distanceTo(b)
      strap.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    },
  }
})
export const hoops = definePart('hoops', c => {
  const T = c.three, m = c.material({ color: String(c.params.color ?? '#f2b134') })
  for (const s of [-1, 1]) { const h = new T.Mesh(new T.TorusGeometry(c.head.rx * 0.22, c.head.rx * 0.035, 6, 24), m); h.position.set(s * c.head.rx * 0.98, -c.head.ry * 0.42, 0); h.rotation.y = Math.PI / 2; c.anchors.head.add(h) }
})
export const editorial = defineSet('editorial', c => {
  const T = c.three, g = new T.Group(), flat = (col: string) => new T.MeshBasicMaterial({ color: col })
  const floor = new T.Mesh(new T.PlaneGeometry(16, 10), flat('#e9dcc6')); floor.rotation.x = -Math.PI / 2; g.add(floor)
  const wall = new T.Mesh(new T.PlaneGeometry(16, 7), flat('#f4e9d8')); wall.position.set(0, 3.5, -2.4); g.add(wall)
  const sun = new T.Mesh(new T.CircleGeometry(1.1, 48), flat('#ef6f53')); sun.position.set(1.4, 1.9, -2.35); g.add(sun)
  const block = new T.Mesh(new T.PlaneGeometry(1.6, 2.6), flat('#203a5a')); block.position.set(-1.9, 1.3, -2.33); g.add(block)
  const stripe = new T.Mesh(new T.PlaneGeometry(6, 0.18), flat('#f2b134')); stripe.position.set(0, 0.55, -2.32); g.add(stripe)
  return { object: g }
})
export default figureAdapterWith([tote, hoops])
