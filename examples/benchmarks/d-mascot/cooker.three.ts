// Benchmark D (render part) · the rice-cooker body as a custom figure part. Listed in shot({ adapters }).
import { definePart, figureAdapterWith } from '../../../src/figure/three.ts'
import { lathe, roundedBox, ellipsoid } from '../../../src/model/index.ts'

export const cookerPart = definePart('cooker', c => {
  const T = c.three, P = Math.PI
  // The body spans from the pelvis (where the stubby legs attach) to above the head centre.
  const d = c.rig.dims, toPelvis = d.headCenter + d.headPivot + d.neck + d.chest + d.spine
  const R = c.head.rx * 0.95, H = toPelvis + c.head.ry * 0.45
  const g = new T.Group(); c.anchors.head.add(g); g.position.y = -toPelvis + 0.005
  const bodyM = c.material({ color: String(c.params.body ?? '#fbfaf6'), roughness: 0.35 }), lidM = c.material({ color: String(c.params.lid ?? '#9fd8c7'), roughness: 0.4 }), accent = c.material({ color: String(c.params.accent ?? '#ff8a3d'), roughness: 0.5 })
  const body = new T.Mesh(lathe([[0, 0], [R * 0.88, 0], [R * 0.98, H * 0.06], [R, H * 0.5], [R * 0.97, H * 0.92], [R * 0.9, H], [0, H]], 64), bodyM); g.add(body); c.outline(body)
  const band = new T.Mesh(new T.CylinderGeometry(R * 1.005, R * 1.005, H * 0.08, 64, 1, true), accent); band.position.y = H * 0.93; g.add(band)
  // Lid hinged at the back: opens with "lid.flap" and with the mouth when speaking.
  const hinge = new T.Group(); hinge.position.set(0, H, -R * 0.85); g.add(hinge)
  const lid = new T.Mesh(new T.SphereGeometry(1, 48, 20, 0, P * 2, 0, P / 2).scale(R * 0.95, H * 0.32, R * 0.95), lidM); lid.position.set(0, 0, R * 0.85); hinge.add(lid); c.outline(lid)
  const knob = new T.Mesh(roundedBox(R * 0.5, H * 0.08, R * 0.16, 0.01), accent); knob.position.set(0, H * 0.3, R * 0.85); hinge.add(knob)
  const vent = new T.Mesh(new T.CylinderGeometry(R * 0.08, R * 0.08, 0.02, 16), c.material({ color: '#666' })); vent.position.set(R * 0.35, H * 0.28, R * 0.75); hinge.add(vent)
  // Front display panel = the face.
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320
  const x = cv.getContext('2d')!, tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace
  // Curved panel and display that follow the body radius (a flat plane would sink into the round body).
  const panel = new T.Mesh(new T.CylinderGeometry(R * 1.012, R * 1.012, H * 0.5, 48, 1, false, -0.62, 1.24), c.material({ color: '#e9e4d8' })); panel.position.y = H * 0.56; g.add(panel); c.outline(panel)
  const screen = new T.Mesh(new T.CylinderGeometry(R * 1.02, R * 1.02, H * 0.38, 48, 1, true, -0.52, 1.04), new T.MeshBasicMaterial({ map: tex })); screen.position.y = H * 0.57; g.add(screen)
  const btn = new T.Mesh(ellipsoid(R * 0.12, R * 0.06, 0.025), accent); btn.position.set(0, H * 0.2, R * 1.0); g.add(btn)
  // Power cord tail: sways with secondary motion (analytic in time).
  const cord = new T.Group(); cord.position.set(0, H * 0.1, -R * 0.95); g.add(cord)
  const segs = Array.from({ length: 9 }, () => { const m = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 1, 6), c.material({ color: '#333' })); cord.add(m); return m })
  const plug = new T.Mesh(roundedBox(0.05, 0.035, 0.04, 0.006), c.material({ color: '#222' })); cord.add(plug)
  const puffs = [0, 1, 2, 3].map(() => { const m = new T.Mesh(new T.SphereGeometry(1, 12, 8), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 })); g.add(m); return m })
  return {
    hidesFace: true,
    update(pose, ctx) {
      const f = pose.face, t = ctx.t
      hinge.rotation.x = -(0.65 * (f['lid.flap'] ?? 0) + 0.35 * (f['mouth.open'] ?? 0))
      // Display face.
      x.fillStyle = '#19323a'; x.fillRect(0, 0, 512, 320); x.fillStyle = '#9ff0d2'; x.strokeStyle = '#9ff0d2'; x.lineWidth = 16; x.lineCap = 'round'
      for (const s of [-1, 1]) {
        const ex = 256 + s * 105 + 30 * (f['eye.x'] ?? 0), ey = 130 - 22 * (f['eye.y'] ?? 0), lidv = s > 0 ? f['lid.L'] : f['lid.R']
        const eh = 58 * (1 - lidv) * (0.6 + 0.4 * (f.pupil ?? 1))
        if ((f.squint ?? 0) > 0.45 || eh < 8) { x.beginPath(); x.arc(ex, ey + 16, 34, P * 1.15, P * 1.85); x.stroke() } else { x.beginPath(); x.ellipse(ex, ey, 30, eh, 0, 0, P * 2); x.fill() }
      }
      const sm = f.smile ?? 0, op = f['mouth.open'] ?? 0
      if (op > 0.15) { x.beginPath(); x.ellipse(256, 250, 40, 8 + 36 * op, 0, 0, P * 2); x.fill() } else { x.beginPath(); x.moveTo(196, 246); x.quadraticCurveTo(256, 246 + 56 * sm, 316, 246); x.stroke() }
      if ((f.cheek ?? 0) > 0.2) { x.fillStyle = '#ff9f80'; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(256 + s * 170, 200, 26, 14, 0, 0, P * 2); x.fill() } }
      tex.needsUpdate = true
      // Cord.
      let p = new T.Vector3(), dir = new T.Vector3(0, -0.3, -1).normalize()
      for (let i = 0; i < segs.length; i++) {
        dir.applyAxisAngle(new T.Vector3(0, 1, 0), 0.12 * Math.sin(t * 2.4 - i * 0.6)).normalize(); dir.y = Math.max(-0.95, dir.y - 0.07); dir.normalize()
        const q = p.clone().addScaledVector(dir, 0.045); segs[i].position.copy(p).lerp(q, 0.5); segs[i].scale.set(1, 0.045, 1); segs[i].quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); p = q
      }
      plug.position.copy(p)
      // Steam when happy or flapping (deterministic puffs).
      const happy = Math.max(f.squint ?? 0, ((f.smile ?? 0) - 0.5) * 2, f['lid.flap'] ?? 0)
      puffs.forEach((m, i) => { const u = (t * 0.8 + i / 4) % 1; m.position.set(R * 0.35 + Math.sin(u * 6 + i) * 0.02, H * 1.25 + u * 0.35, R * 0.1); m.scale.setScalar(0.03 + 0.05 * u); (m.material as InstanceType<typeof T.MeshBasicMaterial>).opacity = happy > 0.3 ? 0.6 * (1 - u) * Math.min(1, happy) : 0 })
    },
  }
})
export const nasiAdapter = figureAdapterWith([cookerPart])
