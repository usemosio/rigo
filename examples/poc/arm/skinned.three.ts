// PoC (isolated; not part of the framework): one continuous skinned body sculpted around the rig's joints.
//
// Techniques (independent implementations; studied in procedural-arm-rig [no licence — nothing copied],
// threejs-procedural-animals [MIT] and three-procedural-locomotion [MIT]):
//   * body = signed distance field of bone-tagged primitives combined with a polynomial smooth union, sculpted
//     around the SAME joints the evaluator poses, so the shoulder joint is inside the body by construction;
//   * a clavicle/trapezius bridge and a deltoid volume join the arm to the chest (no plugged-in tube, no cap ball);
//   * built in an A-pose bind (arms 40° out) so the smooth union never webs the arm to the torso;
//   * meshed with surface nets (body coarse, hands fine), skinned to THREE.SkinnedMesh / Skeleton / Bone;
//   * skin weights: proximity to each bone's primitives, a wide chest↔arm blend over the shoulder, an elbow blend
//     that is narrow on the inner crease and wide on the outside, a half-angle elbow helper bone, forearm twist
//     spread over two twist bones, then Laplacian smoothing;
//   * a five-finger hand whose size follows stature (hand ≈ 0.105 × height), not the head.
import type * as THREE from 'three'
import { defineAdapter } from '@usemosio/rigo/render'
import { compose, type Anchor, type V3, type Rig } from '@usemosio/rigo'

export const POC_ID = 'poc.skinned@1'

type Prim = { kind: 'ell' | 'cone' | 'box'; bone: string; k: number; a: V3; b?: V3; r?: V3 | [number, number]; m?: number[] /* box: local frame 3x3 rows */; c?: V3; half?: V3; round?: number }

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const addv = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1))
const rotq = (q: readonly number[], v: V3): V3 => {
  const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]
}
const smin = (a: number, b: number, k: number) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

function primDist(p: Prim, x: V3): number {
  if (p.kind === 'ell') {
    const r = p.r as V3, q = sub(x, p.a), k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]), k1 = Math.hypot(q[0] / (r[0] * r[0]), q[1] / (r[1] * r[1]), q[2] / (r[2] * r[2]))
    return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(r[0], r[1], r[2])
  }
  if (p.kind === 'cone') {
    const [ra, rb] = p.r as [number, number], ab = sub(p.b!, p.a), t = Math.max(0, Math.min(1, dot(sub(x, p.a), ab) / dot(ab, ab)))
    return len(sub(x, addv(p.a, mul(ab, t)))) - (ra + (rb - ra) * t)
  }
  // rounded box in a local frame (rows of m are the local axes in world)
  const d = sub(x, p.c!), m = p.m!, lx = d[0] * m[0] + d[1] * m[1] + d[2] * m[2], ly = d[0] * m[3] + d[1] * m[4] + d[2] * m[5], lz = d[0] * m[6] + d[1] * m[7] + d[2] * m[8]
  const h = p.half!, r = p.round ?? 0, qx = Math.abs(lx) - h[0] + r, qy = Math.abs(ly) - h[1] + r, qz = Math.abs(lz) - h[2] + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r
}
const sdf = (prims: Prim[], x: V3) => { let d = 1e9; for (const p of prims) d = smin(d, primDist(p, x), p.k); return d }

/** Surface nets: one vertex per crossed cell (projected onto the surface), one quad per crossed edge. */
function surfaceNets(prims: Prim[], lo: V3, hi: V3, h: number) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1
  const val = new Float32Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[i + nx * (j + ny * k)] = sdf(prims, [lo[0] + i * h, lo[1] + j * h, lo[2] + k * h])
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), pos: number[] = [], idx: number[] = []
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], cv = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0
    for (let c = 0; c < 8; c++) { const v = val[(i + (c & 1)) + nx * ((j + ((c >> 1) & 1)) + ny * (k + ((c >> 2) & 1)))]; cv[c] = v; if (v < 0) mask |= 1 << c }
    if (mask === 0 || mask === 255) continue
    let sx = 0, sy = 0, sz = 0, n = 0
    for (const [a, b] of E) { const va = cv[a], vb = cv[b]; if ((va < 0) === (vb < 0)) continue; const t = va / (va - vb); sx += (a & 1) + t * ((b & 1) - (a & 1)); sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1)); sz += ((a >> 2) & 1) + t * (((b >> 2) & 1) - ((a >> 2) & 1)); n++ }
    let p: V3 = [lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h]
    // two Newton steps onto the zero set (smooth, accurate surface)
    for (let it = 0; it < 2; it++) { const e = h * 0.25, d0 = sdf(prims, p), g: V3 = [sdf(prims, [p[0] + e, p[1], p[2]]) - d0, sdf(prims, [p[0], p[1] + e, p[2]]) - d0, sdf(prims, [p[0], p[1], p[2] + e]) - d0], gl = len(g) / e || 1; p = sub(p, mul(norm(g), d0 / Math.max(gl, 0.5))) }
    cell[i + (nx - 1) * (j + (ny - 1) * k)] = pos.length / 3; pos.push(...p)
  }
  const C = (i: number, j: number, k: number) => cell[i + (nx - 1) * (j + (ny - 1) * k)]
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d) }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = val[i + nx * (j + ny * k)] < 0
    if (a !== (val[i + 1 + nx * (j + ny * k)] < 0)) quad(C(i, j - 1, k - 1), C(i, j, k - 1), C(i, j, k), C(i, j - 1, k), !a)
    if (a !== (val[i + nx * (j + 1 + ny * k)] < 0)) quad(C(i - 1, j, k - 1), C(i - 1, j, k), C(i, j, k), C(i, j, k - 1), !a)
    if (a !== (val[i + nx * (j + ny * (k + 1))] < 0)) quad(C(i - 1, j - 1, k), C(i, j - 1, k), C(i, j, k), C(i - 1, j, k), !a)
  }
  return { pos, idx }
}

const qZ = (a: number): [number, number, number, number] => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]

export default defineAdapter(POC_ID, (recipe, rig: Rig, T: typeof THREE) => {
  const d = rig.dims, H = rig.height
  // ---- bind pose: the rig's rest pose with the arms rotated 40° out (A-pose) ----
  const rest: Record<string, Anchor> = {}
  for (const j of rig.joints) rest[j.id] = compose(j.parent ? rest[j.parent] : { p: [0, 0, 0], q: [0, 0, 0, 1] }, j.rest)
  const bind: Record<string, Anchor> = { ...rest }
  const APOSE = (40 * Math.PI) / 180
  for (const s of ['L', 'R'] as const) {
    const sg = s === 'L' ? 1 : -1, q = qZ(sg * APOSE), sh = rest[`shoulder.${s}`].p
    const el = addv(sh, rotq(q, [0, -d.upperArm, 0])), wr = addv(el, rotq(q, [0, -d.forearm, 0]))
    bind[`shoulder.${s}`] = { p: sh, q }; bind[`elbow.${s}`] = { p: el, q }; bind[`wrist.${s}`] = { p: wr, q }
  }
  // ---- body plan: proportions in body units (stature), not head units ----
  const tr = d.torsoDepth ?? 0.15
  const rUA = 0.031 * H, rFA = 0.026 * H, rWrist = 0.017 * H, handLen = 0.105 * H
  const up: V3 = [0, 1, 0]
  const P = (id: string) => bind[id].p
  const neckBase = addv(P('neck'), [0, -0.015 * H, 0])
  const body: Prim[] = [
    { kind: 'ell', bone: 'pelvis', k: 0.02 * H, a: addv(P('pelvis'), [0, 0.01 * H, 0]), r: [tr * 0.98, 0.08 * H, tr * 0.66] },
    { kind: 'ell', bone: 'spine', k: 0.04 * H, a: addv(P('spine'), [0, -d.spine * 0.15, 0]), r: [tr * 0.84, d.spine * 1.25 + 0.03 * H, tr * 0.6] },
    { kind: 'ell', bone: 'chest', k: 0.035 * H, a: addv(P('chest'), [0, d.chest * 0.38, 0]), r: [Math.max(tr * 1.0, d.shoulderWidth * 0.8), d.chest * 0.74, tr * 0.64] },
    { kind: 'cone', bone: 'neck', k: 0.012 * H, a: neckBase, b: addv(P('head'), [0, 0.01 * H, 0]), r: [0.03 * H, 0.026 * H] },
    { kind: 'ell', bone: 'head', k: 0.008 * H, a: addv(P('head'), [0, d.headCenter, 0]), r: [d.headRadius * 0.82, d.headRadius, d.headRadius * 0.92] },
  ]
  const hands: Record<string, Prim[]> = {}
  for (const s of ['L', 'R'] as const) {
    const sg = s === 'L' ? 1 : -1, sh = P(`shoulder.${s}`), el = P(`elbow.${s}`), wr = P(`wrist.${s}`), q = bind[`shoulder.${s}`].q
    const armDir = norm(sub(el, sh))
    body.push(
      // clavicle + trapezius: the bridge from the base of the neck to the shoulder (belongs to the chest)
      { kind: 'cone', bone: 'chest', k: 0.025 * H, a: addv(neckBase, [sg * 0.03 * H, -0.01 * H, -0.005 * H]), b: addv(sh, [-sg * 0.005 * H, 0.01 * H, 0]), r: [0.021 * H, rUA * 0.92] },
      // deltoid: a volume over the joint, slightly outside and above it
      { kind: 'ell', bone: `shoulder.${s}`, k: 0.03 * H, a: addv(addv(sh, mul(armDir, 0.035 * H)), [sg * 0.006 * H, 0.006 * H, 0]), r: [rUA * 1.25, rUA * 1.55, rUA * 1.22] },
      { kind: 'cone', bone: `shoulder.${s}`, k: 0.02 * H, a: sh, b: el, r: [rUA, rUA * 0.82] },
      { kind: 'cone', bone: `elbow.${s}`, k: 0.012 * H, a: el, b: addv(wr, mul(armDir, -0.012 * H)), r: [rFA, rWrist] },
    )
    // hand in its bind frame: fingers along the arm, thumb toward +Z (front), palm facing the body
    const fwd = rotq(q, [0, -1, 0]), front = rotq(q, [0, 0, 1]), out = rotq(q, [sg, 0, 0])
    const m = [front[0], front[1], front[2], fwd[0], fwd[1], fwd[2], out[0], out[1], out[2]]
    const palmLen = 0.5 * handLen, palmW = 0.44 * handLen, palmT = 0.13 * handLen
    const at = (f: number, w: number, o = 0): V3 => addv(addv(addv(wr, mul(fwd, f)), mul(front, w)), mul(out, o))
    const hp: Prim[] = [
      { kind: 'cone', bone: `elbow.${s}`, k: 0.01 * H, a: addv(wr, mul(fwd, -0.06 * H)), b: wr, r: [rWrist * 1.15, rWrist * 1.01] },
      { kind: 'box', bone: `wrist.${s}`, k: 0.016 * H, a: wr, c: at(palmLen * 0.55, 0), m, half: [palmW / 2, palmLen / 2, palmT / 2], round: palmT * 0.45 },
    ]
    const fingers = [{ w: 0.36, l: 0.46, r: 0.06 }, { w: 0.12, l: 0.5, r: 0.062 }, { w: -0.12, l: 0.47, r: 0.058 }, { w: -0.36, l: 0.38, r: 0.052 }]
    for (const f of fingers) {
      const base = at(palmLen * 1.0, f.w * palmW), dir = norm(addv(fwd, mul(front, f.w * 0.12)))
      const mid = addv(base, mul(dir, f.l * handLen * 0.55)), tip = addv(mid, addv(mul(dir, f.l * handLen * 0.42), mul(out, -0.04 * handLen)))
      hp.push({ kind: 'cone', bone: `wrist.${s}`, k: 0.004 * H, a: base, b: mid, r: [f.r * handLen * 0.8, f.r * handLen * 0.72] }, { kind: 'cone', bone: `wrist.${s}`, k: 0.003 * H, a: mid, b: tip, r: [f.r * handLen * 0.72, f.r * handLen * 0.6] })
    }
    const tb = at(palmLen * 0.25, palmW * 0.48, -palmT * 0.2), td = norm(addv(mul(fwd, 0.7), mul(front, 0.55))), tm = addv(tb, mul(td, 0.22 * handLen)), tt = addv(tm, mul(norm(addv(td, mul(fwd, 0.4))), 0.2 * handLen))
    hp.push({ kind: 'cone', bone: `wrist.${s}`, k: 0.012 * H, a: tb, b: tm, r: [0.085 * handLen, 0.065 * handLen] }, { kind: 'cone', bone: `wrist.${s}`, k: 0.004 * H, a: tm, b: tt, r: [0.065 * handLen, 0.055 * handLen] })
    hands[s] = hp
  }
  // legs (coarse; this PoC is about arms)
  for (const s of ['L', 'R'] as const) {
    if (!bind[`hip.${s}`]) continue
    body.push({ kind: 'cone', bone: `hip.${s}`, k: 0.02 * H, a: P(`hip.${s}`), b: P(`knee.${s}`), r: [0.058 * H, 0.04 * H] }, { kind: 'cone', bone: `knee.${s}`, k: 0.015 * H, a: P(`knee.${s}`), b: P(`ankle.${s}`), r: [0.038 * H, 0.025 * H] }, { kind: 'ell', bone: `ankle.${s}`, k: 0.01 * H, a: addv(P(`ankle.${s}`), [0, -d.ankleHeight * 0.4, d.footLength * 0.3]), r: [0.03 * H, 0.02 * H, d.footLength * 0.62] })
  }
  // ---- mesh: body (coarse) and hands (fine) ----
  const lo: V3 = [-0.55 * H, 0, -0.25 * H], hi: V3 = [0.55 * H, H * 1.02, 0.25 * H]
  const parts = [surfaceNets(body.map(p => (p.kind === 'cone' && p.bone.startsWith('elbow') ? { ...p, b: addv(p.b!, mul(norm(sub(p.a, p.b!)), 0.012 * H)) } : p)), lo, hi, 0.0075 * H)]
  for (const s of ['L', 'R'] as const) { const w = P(`wrist.${s}`), e = 0.16 * H; parts.push(surfaceNets(hands[s], sub(w, [e, e, e]), addv(w, [e, e * 0.4, e]), 0.0022 * H)) }
  // ---- bones: flat hierarchy, transforms set from the evaluator's world joints each frame ----
  const names = ['pelvis', 'spine', 'chest', 'neck', 'head']
  for (const s of ['L', 'R']) names.push(`shoulder.${s}`, `elbowHalf.${s}`, `elbow.${s}`, `twist1.${s}`, `twist2.${s}`, `wrist.${s}`, `hip.${s}`, `knee.${s}`, `ankle.${s}`)
  const bones = names.map(n => { const b = new T.Bone(); b.name = n; return b })
  const B = Object.fromEntries(names.map((n, i) => [n, i])) as Record<string, number>
  const bindOf = (n: string): Anchor => {
    const s = n.slice(-1)
    if (n.startsWith('elbowHalf')) return bind[`elbow.${s}`]
    if (n.startsWith('twist1')) return { p: addv(bind[`elbow.${s}`].p, rotq(bind[`elbow.${s}`].q, [0, -d.forearm / 3, 0])), q: bind[`elbow.${s}`].q }
    if (n.startsWith('twist2')) return { p: addv(bind[`elbow.${s}`].p, rotq(bind[`elbow.${s}`].q, [0, (-2 * d.forearm) / 3, 0])), q: bind[`elbow.${s}`].q }
    return bind[n] ?? { p: [0, 0, 0], q: [0, 0, 0, 1] }
  }
  // ---- skin weights ----
  const pos: number[] = [], idx: number[] = [], wts: number[][] = []
  const groupBones = (s: string) => [`shoulder.${s}`, `elbowHalf.${s}`, `elbow.${s}`, `twist1.${s}`, `twist2.${s}`, `wrist.${s}`]
  for (const [pi, part] of parts.entries()) {
    const base = pos.length / 3
    const prims = pi === 0 ? body : hands[pi === 1 ? 'L' : 'R']
    for (let v = 0; v < part.pos.length / 3; v++) {
      const x: V3 = [part.pos[3 * v], part.pos[3 * v + 1], part.pos[3 * v + 2]]
      pos.push(...x)
      // proximity per bone (min distance to that bone's primitives)
      const near: Record<string, number> = {}
      for (const p of prims) { const dd = primDist(p, x); if (near[p.bone] === undefined || dd < near[p.bone]) near[p.bone] = dd }
      const w = new Array(names.length).fill(0)
      const sig = 0.018 * H
      let dmin = Infinity; for (const k in near) dmin = Math.min(dmin, near[k])
      for (const k in near) { const bi = B[k]; if (bi === undefined) continue; w[bi] += Math.exp(-(near[k] - dmin) / sig) }
      // arm chain: parametric along the arm (shoulder blend, elbow crease, distributed twist, wrist)
      for (const s of ['L', 'R'] as const) {
        const armW = groupBones(s).reduce((a, n) => a + w[B[n]], 0)
        if (armW <= 1e-6) continue
        const sh = P(`shoulder.${s}`), el = P(`elbow.${s}`), wr = P(`wrist.${s}`)
        const ua = sub(el, sh), fa = sub(wr, el), Lu = len(ua), Lf = len(fa)
        const su = dot(sub(x, sh), ua) / Lu, sf = dot(sub(x, el), fa) / Lf
        const sArm = su < Lu ? su : Lu + sf // arc length along the arm from the shoulder joint
        // elbow: narrow on the inner crease (front, after bending forward), wide on the outside
        const radial = norm(sub(sub(x, el), mul(norm(ua), dot(sub(x, el), norm(ua)))))
        const inner = (1 + dot(radial, rotq(bind[`elbow.${s}`].q, [0, 0, 1]))) / 2
        const bw = (0.012 + 0.07 * (1 - inner)) * H * 0.6
        const eu = 1 - smooth(Lu - bw, Lu, sArm), ef = smooth(Lu, Lu + bw, sArm)
        const fs = (sArm - Lu) / Lf // 0..1 along the forearm
        const t1 = smooth(0.1, 0.45, fs), t2 = smooth(0.45, 0.8, fs), wh = smooth(0.92, 1.05, fs)
        const foreShare = ef * (1 - wh)
        const chain: Record<string, number> = {
          [`shoulder.${s}`]: eu, [`elbowHalf.${s}`]: Math.max(0, 1 - eu - ef), [`elbow.${s}`]: foreShare * (1 - t1),
          [`twist1.${s}`]: foreShare * t1 * (1 - t2), [`twist2.${s}`]: foreShare * t1 * t2, [`wrist.${s}`]: ef * wh,
        }
        // The chest↔arm split stays the proximity blend (widened by the Laplacian pass below); the chain only
        // distributes the arm's own share along the arm.
        for (const n of groupBones(s)) w[B[n]] = armW * chain[n]
      }
      wts.push(w)
    }
    for (const i of part.idx) idx.push(base + i)
  }
  // Laplacian smoothing of the weights (body mesh only), a few iterations
  const nV = pos.length / 3, nbr: Set<number>[] = Array.from({ length: nV }, () => new Set())
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]]; nbr[a].add(b).add(c); nbr[b].add(a).add(c); nbr[c].add(a).add(b) }
  const bodyCount = parts[0].pos.length / 3
  for (let it = 0; it < 8; it++) {
    const next = wts.map(r => r.slice())
    for (let v = 0; v < bodyCount; v++) { if (!nbr[v].size) continue; for (let b = 0; b < names.length; b++) { let sum = 0; for (const n of nbr[v]) sum += wts[n][b]; next[v][b] = 0.5 * wts[v][b] + 0.5 * (sum / nbr[v].size) } }
    for (let v = 0; v < bodyCount; v++) wts[v] = next[v]
  }
  const si: number[] = [], sw: number[] = []
  for (const r of wts) {
    const top = r.map((w, i) => [i, w] as [number, number]).sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, e) => a + e[1], 0) || 1
    for (let k = 0; k < 4; k++) { si.push(top[k][0]); sw.push(top[k][1] / s) }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4))
  geo.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4))
  geo.setIndex(idx); geo.computeVertexNormals()
  const style = recipe.style as { color?: string }
  const mesh = new T.SkinnedMesh(geo, new T.MeshStandardMaterial({ color: style.color ?? '#d9a37f', roughness: 0.7 }))
  mesh.frustumCulled = false
  const root = new T.Group(); root.add(mesh)
  for (const b of bones) mesh.add(b)
  const setBone = (b: InstanceType<typeof T.Bone>, a: Anchor) => { b.position.set(a.p[0], a.p[1], a.p[2]); b.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3]); b.scale.set(1, 1, 1) }
  names.forEach((n, i) => setBone(bones[i], bindOf(n)))
  mesh.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones), mesh.matrixWorld)
  const qa = new T.Quaternion(), qb = new T.Quaternion()
  return {
    id: `${POC_ID}#${recipe.actor}`, object: root,
    apply(pose, ctx) {
      const w = ctx.world
      for (const n of names) {
        const s = n.slice(-1)
        if (n.startsWith('elbowHalf')) { qa.set(...(w[`shoulder.${s}`].q as [number, number, number, number])); qb.set(...(w[`elbow.${s}`].q as [number, number, number, number])); qa.slerp(qb, 0.5); bones[B[n]].position.set(...(w[`elbow.${s}`].p as [number, number, number])); bones[B[n]].quaternion.copy(qa); continue }
        if (n.startsWith('twist')) {
          // swing–twist: the hand's roll about the forearm axis, spread over the forearm
          const fq = w[`elbow.${s}`].q, hq = w[`wrist.${s}`].q, frac = n.startsWith('twist1') ? 1 / 3 : 2 / 3
          qa.set(...(fq as [number, number, number, number])); qb.set(...(hq as [number, number, number, number]))
          const rel = qa.clone().invert().multiply(qb), tw = 2 * Math.atan2(rel.y, rel.w)
          const q = qa.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), tw * frac))
          const p = addv(w[`elbow.${s}`].p as V3, rotq(fq, [0, -d.forearm * frac, 0]))
          bones[B[n]].position.set(...p); bones[B[n]].quaternion.copy(q); continue
        }
        if (w[n]) setBone(bones[B[n]], w[n])
      }
    },
    landmarks: () => ({}),
    dispose() { geo.dispose() },
  }
})
