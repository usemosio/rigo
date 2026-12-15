// A small dimensional shop: floor, back wall with shelf, a foreground post, side tables under props,
// and the cup prop with its handle. Pure scenery; poses never read from here.
import * as THREE from 'three'
import type { PropDef } from '../core/index.ts'
import type { StageSpec } from '../shot.ts'
import type { SetDef, PropModelDef } from './adapter.ts'
import { BUILTIN_SETS, propModelFor } from './sets.ts'
import { canvasTexture, mat } from './util.ts'

export type Stage = { group: THREE.Group; props: Record<string, THREE.Object3D>; update?(t: number, frame: number): void; dispose(): void }

function cupMesh(): THREE.Group {
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.04, 0], [0.043, 0.006], [0.047, 0.1], [0.044, 0.1], [0.04, 0.012], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 48), mat(0xf7f1e6, { roughness: 0.35 }))
  g.add(body)
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0475, 0.0465, 0.018, 48, 1, true), mat(0x2f8f83, { roughness: 0.5 })); band.position.y = 0.07; g.add(band)
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.043, 32), mat(0x5a3418, { roughness: 0.2 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.088; g.add(coffee)
  // Handle loop in the XY plane on the −X side (toward the actor's right hand).
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0065, 12, 32, Math.PI * 1.25), mat(0xf7f1e6, { roughness: 0.35 }))
  handle.rotation.z = Math.PI * 0.375; handle.position.set(-0.064, 0.05, 0); g.add(handle)
  return g
}

export function buildStage(spec: StageSpec, props: Record<string, PropDef>, extras: { sets?: readonly SetDef[]; propModels?: readonly PropModelDef[] } = {}): Stage {
  const updaters: ((t: number, frame: number) => void)[] = []
  const setDefs = [...(extras.sets ?? []), ...BUILTIN_SETS]
  const buildSet = (name: string, params: Record<string, unknown> = {}) => { const d = setDefs.find(x => x.name === name); if (!d) throw new Error(`Unknown set or set piece "${name}". Built-in: ${BUILTIN_SETS.map(x => x.name).join(', ')}. Add one with defineSet().`); const inst = d.build({ three: THREE, params, stage: spec }); if (inst.update) updaters.push(inst.update); return inst.object }
  const group = new THREE.Group(); group.name = 'stage'
  const disposables: { dispose(): void }[] = []
  const floorTex = canvasTexture(1024, 1024, g => {
    const grd = g.createRadialGradient(512, 512, 40, 512, 512, 560); grd.addColorStop(0, '#f6dcbc'); grd.addColorStop(1, '#e2b994')
    g.fillStyle = grd; g.fillRect(0, 0, 1024, 1024)
    g.strokeStyle = 'rgba(150,95,60,0.14)'; g.lineWidth = 3
    for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 1024); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(1024, i * 64); g.stroke() }
  })
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(2, 2)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 }))
  floor.rotation.x = -Math.PI / 2; if (spec.kind !== 'set') group.add(floor)
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), mat(spec.background ?? 0xf3d9b6, { roughness: 1 })); wall.position.set(0, 3, -2.2); if (spec.kind !== 'set') group.add(wall)
  const skirting = new THREE.Mesh(new THREE.BoxGeometry(14, 0.12, 0.03), mat(0xb9805a)); skirting.position.set(0, 0.06, -2.18); if (spec.kind !== 'set') group.add(skirting)
  if (spec.kind === 'set' && spec.set) group.add(buildSet(spec.set, spec.params))
  for (const pc of spec.pieces ?? []) { const o = buildSet(pc.kind, pc.params); if (pc.at) o.position.set(pc.at[0], pc.at[1], pc.at[2]); o.rotation.y = pc.yaw ?? 0; o.scale.setScalar(pc.scale ?? 1); group.add(o) }
  if (spec.kind === 'shop' && spec.shelf !== false) {
    const wood = mat(0x9b6440, { roughness: 0.8 })
    for (const [x, w] of [[-1.6, 1.3], [1.5, 1.1]] as const) {
      const unit = new THREE.Group(); unit.position.set(x, 0, -2.0)
      for (const y of [0.55, 1.05, 1.55]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.32), wood); b.position.y = y; unit.add(b) }
      for (const sx of [-w / 2, w / 2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.8, 0.32), wood); p.position.set(sx, 0.9, 0); unit.add(p) }
      const jarColors = [0xe7a33e, 0x4f9b8f, 0xd2553f, 0xf1e1b0]
      for (let i = 0; i < 6; i++) { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 20), mat(jarColors[i % 4], { roughness: 0.4 })); j.position.set(-w / 2 + 0.15 + i * (w - 0.3) / 5, 0.66 + (i % 2) * 0.5, 0); unit.add(j) }
      group.add(unit)
    }
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.95, 0.6), mat(0xc8885b, { roughness: 0.8 })); counter.position.set(2.3, 0.475, -1.2); group.add(counter)
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.66), mat(0x7a4a2e)); top.position.set(2.3, 0.97, -1.2); group.add(top)
  }
  if (spec.post) {
    // Foreground post between camera and the walk: tests occlusion and parallax.
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 3.2, 24), mat(0x7a4a2e, { roughness: 0.7 }))
    post.position.set(spec.post[0], 1.6, spec.post[2]); group.add(post)
    const stripe = canvasTexture(64, 512, g => { g.fillStyle = '#7a4a2e'; g.fillRect(0, 0, 64, 512); g.fillStyle = '#a8683f'; for (let i = 0; i < 16; i++) g.fillRect(0, i * 32, 64, 10) })
    ;(post.material as THREE.MeshStandardMaterial).map = stripe
  }
  const propObjs: Record<string, THREE.Object3D> = {}
  for (const [key, p] of Object.entries(props)) {
    const model = propModelFor(p, extras.propModels ?? [])
    if (!model) throw new Error(`Unknown prop model "${p.model}" for prop "${p.id}". Add one with definePropModel().`)
    const cup = model.build(p, THREE); group.add(cup); propObjs[key] = cup
    const base = p.rest.p
    if ((spec.tableUnder ?? []).includes(p.id) && base[1] > 0.05) {
      // Small pedestal table so the cup rests on something and the feet stay visible.
      const t = new THREE.Group(); t.position.set(base[0] + 0.03, 0, base[2])
      const topM = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 40), mat(0x7a4a2e)); topM.position.y = base[1] - 0.015; t.add(topM)
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, base[1] - 0.03, 12), mat(0x5a3420)); leg.position.y = (base[1] - 0.03) / 2; t.add(leg)
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.02, 32), mat(0x5a3420)); foot.position.y = 0.01; t.add(foot)
      group.add(t)
    }
  }
  group.add(new THREE.HemisphereLight(0xfff4ed, 0xffdec9, 1.8))
  const key = new THREE.DirectionalLight(0xffedd0, 2.05); key.position.set(4, 6, 4); group.add(key)
  const rim = new THREE.DirectionalLight(0xffdda4, 2.2); rim.position.set(-4, 4, -4); group.add(rim)
  return {
    group, props: propObjs, update: (t, f) => { for (const u of updaters) u(t, f) },
    dispose: () => { group.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mm = m.material as THREE.Material | undefined; if (mm) { for (const v of Object.values(mm)) if (v instanceof THREE.Texture) v.dispose(); mm.dispose() } }); disposables.forEach(x => x.dispose()); group.removeFromParent() },
  }
}
