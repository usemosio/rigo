// Extension test: a fourth actor added WITHOUT editing src/core or the three frozen adapters.
// A short-legged radio mascot: flexible antenna, eyes on a screen, no neck, no hands.
// Everything here goes through public extension points: registerVerb, registerAdapter, recipes as data.
import * as THREE from 'three'
import { registerVerb, handQuat, sideSign, type Recipe, type Pose, type Rig, type V3, add, scale, norm, sub, smoother, ramp, back, TAU } from '../../src/core/index.ts'
import { registerAdapter, type ApplyContext } from '../../src/render/adapter.ts'
import { disposeDeep, flat, mat, radialShadow, setAnchor } from '../../src/render/util.ts'

/** Recipe: no arm capabilities, so arm verbs need an explicit fallback. */
export function radio(o: { body?: string; screen?: string } = {}): Recipe {
  return {
    id: 'ext.radio@1', actor: 'radio', timingOffset: 0.03,
    capabilities: ['locomotion.biped', 'face.eyes', 'face.mouth', 'gaze', 'antenna'],
    proportions: {
      height: 1.12, pelvisHeight: 0.26, hipWidth: 0.11, hipDrop: 0.02, ankleHeight: 0.03, thighRatio: 0.5, stanceWidth: 0.12, footLength: 0.13,
      spine: 0.05, chest: 0.1, neck: 0.005, headPivot: 0.005, headCenter: 0.3, headRadius: 0.32,
      shoulderWidth: 0.2, shoulderHeight: 0.2, upperArm: 0.2, forearm: 0.2, gripDistance: 0.05, armSpread: 0.3, torsoDepth: 0.2,
    },
    style: { body: o.body ?? '#d9573b', screen: o.screen ?? '#203a38' },
  }
}

// Fallback for "wave" on an actor without hands: the antenna does the waving, the body sways.
registerVerb({
  id: 'ext.antennaWave@1', verb: 'antennaWave', requires: () => ['antenna'], envelope: { in: 0.15, out: 0.35 },
  face: c => ({ 'antenna.wave': 1, smile: 0.4, cheek: 0.3 }),
  body: c => ({ chestRoll: 0.06 * Math.sin(TAU * 1.0 * c.local), headPitch: -0.04 }),
  gaze: c => (typeof c.opts.gaze === 'string' ? c.opts.gaze : null),
})

// New gesture: hesitate, then point. Raise halfway, hover with a small tremble, pull back, then commit with overshoot.
registerVerb({
  id: 'ext.hesitatePoint@1', verb: 'hesitatePoint', requires: o => [`arm.${o.hand === 'left' ? 'left' : 'right'}`], fallbacks: ['antennaWave'],
  envelope: { in: 0.2, out: 0.35 }, priority: 26,
  arms: c => {
    const side = c.side, s = sideSign(side), sh = c.shoulder[side], rest = c.rest[side]
    if (!sh || !rest) return {}
    const w = c.target(String(c.opts.target ?? 'camera'))
    const dir = w ? norm(sub(c.toChest(w), sh)) : norm([s * 0.3, 0.2, 1])
    const commitAt = 0.45 * c.dur
    const half = add(sh, scale(norm(add(scale(dir, 0.6), [s * 0.2, -0.5, 0.2])), 0.62 * c.reach))
    const tremble = 0.012 * Math.sin(TAU * 7 * c.local) * (1 - ramp(c.local, commitAt - 0.1, commitAt))
    const pullBack = smoother((c.local - commitAt + 0.35) / 0.2) * (1 - smoother((c.local - commitAt) / 0.1))
    const hesitant = add(add(scale(rest.target, 1 - smoother(c.local / 0.35)), scale(half, smoother(c.local / 0.35))), [tremble, -0.04 * pullBack, -0.05 * pullBack])
    const commit = back((c.local - commitAt) / 0.3, 1.8)
    const pointT = add(sh, scale(dir, 0.92 * c.reach))
    const target: V3 = c.local < commitAt ? hesitant : add(scale(hesitant, 1 - commit), scale(pointT, commit))
    const point = smoother((c.local - commitAt) / 0.15)
    return { [side]: { target, pole: [s * 0.6, -1, -0.4], hand: handQuat(c.local < commitAt ? [s * 0.2, -0.3, 1] : dir, [-s, 0, 0], side), open: 0.5 * (1 - point) + 0.1 * point, point } }
  },
  face: c => { const commitAt = 0.45 * c.dur; const h = 1 - smoother((c.local - commitAt) / 0.2); return { browAngle: -0.45 * h, 'brow.L': 0.2 * h, 'brow.R': 0.35 * h, smile: -0.2 * h + 0.5 * (1 - h), 'mouth.open': 0.12 * h } },
  body: c => { const commitAt = 0.45 * c.dur; const h = 1 - smoother((c.local - commitAt) / 0.2); return { chestPitch: -0.03 * h + 0.05 * (1 - h), headRoll: 0.08 * h } },
  gaze: c => String(c.opts.target ?? 'camera'),
})

function createRadio(recipe: Recipe, rig: Rig) {
  const st = recipe.style as { body: string; screen: string }
  const d = rig.dims
  const root = new THREE.Group(); root.name = 'radio'
  const bodyG = new THREE.Group(); root.add(bodyG)
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.34, 4, 4, 4), mat(st.body, { roughness: 0.55 }))
  // Round the box corners a little by pushing vertices toward a superellipse.
  const pos = shell.geometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pos, i); const k = 1 - 0.06 * (Math.abs(v.x / 0.31) * Math.abs(v.y / 0.28)); pos.setXYZ(i, v.x * k, v.y * k, v.z) }
  shell.geometry.computeVertexNormals(); shell.position.y = d.headCenter - 0.02; bodyG.add(shell)
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 320
  const g = sc.getContext('2d')!; const screenTex = new THREE.CanvasTexture(sc); screenTex.colorSpace = THREE.SRGBColorSpace
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.275), new THREE.MeshBasicMaterial({ map: screenTex })); screen.position.set(-0.03, d.headCenter + 0.04, 0.178); bodyG.add(screen)
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.305, 0.01), flat('#2a1d18')); bezel.position.set(-0.03, d.headCenter + 0.04, 0.168); bodyG.add(bezel)
  for (let i = 0; i < 5; i++) { const grille = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.01), flat('#7a2a1a')); grille.position.set(-0.03, d.headCenter - 0.16 + i * 0.022, 0.172); bodyG.add(grille) }
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 24), mat('#f1d58a', { roughness: 0.4 })); knob.rotation.x = Math.PI / 2; knob.position.set(0.24, d.headCenter + 0.06, 0.18); bodyG.add(knob)
  // Flexible antenna: a chain of segments whose bend is analytic in time (no simulation state).
  const segs: THREE.Mesh[] = []
  for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 8), mat('#c9c9cf', { metalness: 0.6, roughness: 0.3 })); bodyG.add(m); segs.push(m) }
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), mat('#ffcf33', { emissive: '#553300' })); bodyG.add(tip)
  const legs: { side: 'L' | 'R'; thigh: THREE.Mesh; shin: THREE.Mesh; foot: THREE.Group }[] = []
  const leg = () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12), flat('#2a1d18')); root.add(m); return m }
  for (const side of ['L', 'R'] as const) { const foot = new THREE.Group(); const f = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), flat('#2a1d18')); f.scale.set(0.055, 0.035, 0.08); f.position.set(0, -d.ankleHeight + 0.035, 0.03); foot.add(f); root.add(foot); legs.push({ side, thigh: leg(), shin: leg(), foot }) }
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5), new THREE.MeshBasicMaterial({ map: radialShadow(), transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; root.add(shadow)
  const up = new THREE.Vector3(0, 1, 0)
  const setLink = (o: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, r: number) => { o.position.copy(a).lerp(b, 0.5); const dd = b.clone().sub(a); o.scale.set(r, dd.length(), r); o.quaternion.setFromUnitVectors(up, dd.normalize()) }
  const W = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2])
  const lm: Record<string, THREE.Vector3> = {}
  function drawScreen(f: Record<string, number>) {
    g.fillStyle = st.screen; g.fillRect(0, 0, 512, 320)
    g.fillStyle = '#7dffd8'; g.strokeStyle = '#7dffd8'; g.lineWidth = 14; g.lineCap = 'round'
    for (const s of [-1, 1]) {
      const x = 256 + s * 105 + 30 * (f['eye.x'] ?? 0), y = 140 - 22 * (f['eye.y'] ?? 0)
      const lid = s > 0 ? f['lid.L'] : f['lid.R'], h = 62 * (1 - lid) * (f.pupil ?? 1)
      if ((f.squint ?? 0) > 0.45 || h < 8) { g.beginPath(); g.arc(x, y + 16, 34, Math.PI * 1.15, Math.PI * 1.85); g.stroke() }
      else { g.beginPath(); g.ellipse(x, y, 30 * (0.6 + 0.4 * (f.pupil ?? 1)), h, 0, 0, Math.PI * 2); g.fill() }
      const ang = f.browAngle ?? 0, raise = s > 0 ? f['brow.L'] : f['brow.R']
      g.beginPath(); g.moveTo(x - 40, y - 82 - 20 * raise + s * 18 * ang); g.lineTo(x + 40, y - 82 - 20 * raise - s * 18 * ang); g.stroke()
    }
    const sm = f.smile ?? 0, op = f['mouth.open'] ?? 0
    g.beginPath(); g.moveTo(196, 258); g.quadraticCurveTo(256, 258 + 60 * sm + 50 * op, 316, 258); g.stroke()
    screenTex.needsUpdate = true
  }
  return {
    id: 'ext.radio.three@1', object: root,
    apply(pose: Pose, ctx: ApplyContext) {
      const w = ctx.world
      setAnchor(bodyG, w.head); bodyG.position.y -= d.headPivot + d.neck // no neck: the body is the head
      const wave = pose.face['antenna.wave'] ?? 0
      let p = new THREE.Vector3(0.2, d.headCenter + 0.26, 0), dir = new THREE.Vector3(0, 1, 0)
      for (let i = 0; i < segs.length; i++) {
        const k = (i + 1) / segs.length
        const bend = 0.05 * Math.sin(ctx.t * 2.1 + i * 0.4) + wave * 0.32 * Math.sin(TAU * 1.6 * ctx.t - i * 0.55) * k
        dir.applyAxisAngle(new THREE.Vector3(0, 0, 1), bend * 0.35).normalize()
        const q = p.clone().addScaledVector(dir, 0.045)
        setLink(segs[i], p, q, 1); p = q
      }
      tip.position.copy(p)
      for (const l of legs) { const H = W(w[`hip.${l.side}`].p), K = W(w[`knee.${l.side}`].p), A = W(w[`ankle.${l.side}`].p); setLink(l.thigh, H, K, 0.028); setLink(l.shin, K, A, 0.026); setAnchor(l.foot, w[`ankle.${l.side}`]); lm[`sole.${l.side}`] = W(ctx.sockets[`sole.${l.side}`]) }
      shadow.position.set(w.pelvis.p[0], 0.001, w.pelvis.p[2])
      drawScreen(pose.face)
    },
    landmarks: () => ({ ...lm }),
    dispose: () => { disposeDeep(root); root.removeFromParent() },
  }
}
registerAdapter('ext.radio@1', (r, rig) => createRadio(r, rig))
export const _v = { ramp }
