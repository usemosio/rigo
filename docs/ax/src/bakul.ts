// Custom part "bakul": the woven basket a jamu gendong seller carries on her back, held by a
// striped cloth (selendang) wrapped round her waist and knotted in front. Bottles of jamu stick out of it.
// Listed in the shot as adapters: ['./bakul.ts'].
import { definePart, figureAdapterWith } from '@usemosio/rigo/figure'
import { lathe, ellipsoid } from '@usemosio/rigo/model'

export const bakul = definePart('bakul', c => {
  const T = c.three, d = c.rig.dims
  const tr = c.figure.torso.radius, tz = tr * c.figure.torso.depth      // torso half-width / half-depth
  const R = tr * 0.62, H = d.chest * 1.3                                  // basket follows the body size
  const g = new T.Group(); c.anchors.chest.add(g)
  // Behind the back, bottom near the waist, tilted slightly so it leans on the back.
  g.position.set(0, -d.chest * 0.95, -(tz * 0.8 + R))
  g.rotation.x = 0.1
  const weave = c.material({ color: String(c.params.color ?? '#c99a58'), pattern: { kind: 'knit', colors: ['#a57a3e', '#e2c084'] } }, [3, 2])
  const basket = new T.Mesh(lathe([[0, 0], [R * 0.8, 0], [R * 0.95, H * 0.15], [R, H * 0.85], [R * 1.06, H], [R * 0.98, H], [R * 0.92, H * 0.2], [0, H * 0.05]], 40), weave)
  g.add(basket); c.outline(basket)
  const rim = new T.Mesh(new T.TorusGeometry(R * 1.04, R * 0.07, 10, 40), c.material({ color: '#8a5f2c' }))
  rim.rotation.x = Math.PI / 2; rim.position.y = H; g.add(rim)
  // Bottles of jamu (kunyit asam yellow, beras kencur cream, sirih green, temulawak orange).
  const glassColors = ['#e8a317', '#efe2b8', '#6f8f3a', '#c66b1a']
  const bottles: InstanceType<typeof T.Group>[] = []
  glassColors.forEach((col, i) => {
    const a = (i / glassColors.length) * Math.PI * 2 + 0.4
    const b = new T.Group(); b.position.set(Math.cos(a) * R * 0.5, H * 0.45, Math.sin(a) * R * 0.5)
    const bh = H * (0.8 + 0.1 * (i % 2))
    const body = new T.Mesh(lathe([[0, 0], [R * 0.24, 0], [R * 0.25, bh * 0.62], [R * 0.1, bh * 0.82], [R * 0.09, bh], [0, bh]], 20), c.material({ color: col, roughness: 0.25 }))
    b.add(body); c.outline(body)
    const cap = new T.Mesh(new T.CylinderGeometry(R * 0.11, R * 0.11, bh * 0.08, 12), c.material({ color: '#7a4b2a' }))
    cap.position.y = bh; b.add(cap)
    g.add(b); bottles.push(b)
  })
  // Selendang: a striped cloth wrapped round the body at the waist that holds the basket, knotted at the front.
  const clothM = c.material({ color: String(c.params.cloth ?? '#2f7d6d'), pattern: { kind: 'stripes', colors: ['#1f5a4e', '#e9d8a6'] } })
  const y = -d.chest * Number(c.params.sashY ?? 0.75), k = Number(c.params.sashScale ?? 1.12)
  const pts: InstanceType<typeof T.Vector3>[] = []
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const back = Math.max(0, -Math.cos(a))                     // bulge out around the basket behind
    pts.push(new T.Vector3(Math.sin(a) * tr * k, y + 0.02 * Math.sin(2 * a), Math.cos(a) * tz * k - back * (R * 1.5)))
  }
  const band = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 96, tr * 0.09, 8, true), clothM)
  c.anchors.chest.add(band); c.outline(band)
  const knotP = new T.Vector3(tr * 0.35, y, tz * k + tr * 0.03)
  const knot = new T.Mesh(ellipsoid(tr * 0.13, tr * 0.11, tr * 0.08), clothM)
  knot.position.copy(knotP); c.anchors.chest.add(knot); c.outline(knot)
  const tails = [0, 1].map(i => {
    const m = new T.Mesh(new T.BoxGeometry(tr * 0.12, tr * 0.5, tr * 0.03), clothM)
    m.geometry.translate(0, -tr * 0.25, 0)
    m.position.copy(knotP).add(new T.Vector3((i - 0.5) * tr * 0.1, 0, tr * 0.02)); m.rotation.z = (i - 0.5) * 0.5
    c.anchors.chest.add(m); c.outline(m); return m
  })
  return {
    update: (_pose, ctx) => {
      // Bottles clink and wobble a little (deterministic in ctx.t).
      bottles.forEach((b, i) => { b.rotation.z = 0.04 * Math.sin(ctx.t * 7 + i * 1.7); b.rotation.x = 0.03 * Math.sin(ctx.t * 5.3 + i) })
      tails.forEach((m, i) => { m.rotation.z = (i - 0.5) * 0.5 + 0.08 * Math.sin(ctx.t * 3 + i) })
    },
  }
})

export default figureAdapterWith([bakul])
