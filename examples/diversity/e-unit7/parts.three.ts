// E · render side: an octagonal faceted head with a dark visor; LED eyes and mouth bar react to the face channels
// (lids, gaze, smile, open) and to custom channels (scan, error).
import { definePart, figureAdapterWith } from '@usemosio/rigo/figure'

export const visorHead = definePart('visor-head', c => {
  const T = c.three, r = c.head.rx
  const shell = new T.Mesh(new T.CylinderGeometry(r * 0.95, r * 1.05, r * 1.7, 8), c.material({ color: String(c.params.shell ?? '#e8ebef'), roughness: 0.5 }))
  shell.rotation.y = Math.PI / 8; c.anchors.head.add(shell)
  const cap = new T.Mesh(new T.ConeGeometry(r * 0.95, r * 0.45, 8), c.material({ color: String(c.params.shell ?? '#e8ebef') })); cap.position.y = r * 1.07; cap.rotation.y = Math.PI / 8; c.anchors.head.add(cap)
  const visor = new T.Mesh(new T.BoxGeometry(r * 1.55, r * 0.75, r * 0.2), new T.MeshBasicMaterial({ color: String(c.params.visor ?? '#101820') })); visor.position.set(0, r * 0.1, r * 0.92); c.anchors.head.add(visor)
  const led = new T.MeshBasicMaterial({ color: String(c.params.led ?? '#5ef2ff') }), red = new T.MeshBasicMaterial({ color: '#ff4d4d' })
  const eyes = [-1, 1].map(s => { const e = new T.Mesh(new T.BoxGeometry(r * 0.32, r * 0.22, r * 0.05), led); e.position.set(s * r * 0.36, r * 0.16, r * 1.03); c.anchors.head.add(e); return e })
  const mouth = new T.Mesh(new T.BoxGeometry(r * 0.6, r * 0.06, r * 0.05), led); mouth.position.set(0, -r * 0.12, r * 1.03); c.anchors.head.add(mouth)
  const beam = new T.Mesh(new T.BoxGeometry(r * 1.4, r * 0.035, r * 0.05), led); beam.position.set(0, r * 0.16, r * 1.04); c.anchors.head.add(beam)
  // Neck: a faceted column from under the head down into the torso (the figure draws no neck for a part-made head).
  const dd = c.rig.dims, neckLen = dd.headCenter + dd.headPivot + dd.neck * 0.9
  const neck = new T.Mesh(new T.CylinderGeometry(r * 0.32, r * 0.42, neckLen, 6), c.material({ color: '#3b3f46', roughness: 0.4, metalness: 0.4 })); neck.position.y = -neckLen / 2 - r * 0.4; c.anchors.head.add(neck)
  const ant = new T.Mesh(new T.CylinderGeometry(r * 0.03, r * 0.03, r * 0.6, 5), c.material({ color: '#3b3f46' })); ant.position.set(r * 0.5, r * 1.35, 0); c.anchors.head.add(ant)
  const tip = new T.Mesh(new T.OctahedronGeometry(r * 0.09), led); tip.position.set(r * 0.5, r * 1.68, 0); c.anchors.head.add(tip)
  return {
    hidesFace: true, hidesEars: true, hidesHairTop: true,
    update(pose, ctx) {
      const f = pose.face, err = f.error ?? 0, sc = f.scan ?? 0
      eyes.forEach((e, i) => {
        const lid = i === 0 ? f['lid.R'] ?? 0 : f['lid.L'] ?? 0
        e.scale.set(f.pupil ?? 1, Math.max(0.12, (1 - lid) * (1 - 0.6 * (f.squint ?? 0))), 1)
        e.position.x = (i === 0 ? -1 : 1) * r * 0.36 + r * 0.18 * (f['eye.x'] ?? 0)
        e.position.y = r * (0.16 + 0.08 * (f['brow.L'] ?? 0)) + r * 0.08 * (f['eye.y'] ?? 0)
        e.material = err > 0.5 ? red : led
      })
      const sm = f.smile ?? 0, mo = f['mouth.open'] ?? 0
      mouth.scale.set(1 + 0.6 * Math.max(0, sm), 1 + 5 * mo, 1); mouth.rotation.z = 0
      mouth.position.y = -r * (0.12 + 0.05 * sm)
      beam.visible = sc > 0.3; beam.position.x = r * 0.35 * Math.sin(ctx.t * 9)
      tip.material = err > 0.5 ? red : led; tip.visible = Math.floor(ctx.t * 2) % 2 === 0 || sc > 0.3
    },
  }
})
export default figureAdapterWith([visorHead])
