// Outline hull geometry: closed hulls at seams (coincident vertices extrude together), miter, weights, dynamic tubes,
// the union mesher for blocky hair/caps/mittens, and the outline material's program key.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { roundedBox, outlineNormals, outlineMaterial, addOutline, TaperedTube } from '../src/model/index.ts'
import { roundedBoxUnion } from '../src/model/sdf.ts'

/** Max distance between extruded copies of the same position (0 = the hull cannot crack there). */
function maxSeamGap(g: THREE.BufferGeometry, width = 0.01): number {
  const p = g.attributes.position as THREE.BufferAttribute, o = g.attributes.outlineNormal as THREE.BufferAttribute
  const groups = new Map<string, number[]>()
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(i) }
  let gap = 0
  for (const ids of groups.values()) for (const i of ids) for (const j of ids) {
    const d = Math.hypot((o.getX(i) - o.getX(j)) * width, (o.getY(i) - o.getY(j)) * width, (o.getZ(i) - o.getZ(j)) * width)
    if (d > gap) gap = d
  }
  return gap
}

test('outline normals close the seams of boxes, cylinders and lathes (shading normals keep their creases)', () => {
  for (const g of [roundedBox(0.3, 0.2, 0.25, 0.04), new THREE.BoxGeometry(1, 1, 1), new THREE.CylinderGeometry(0.1, 0.08, 1, 10), new THREE.LatheGeometry([new THREE.Vector2(0.1, 0), new THREE.Vector2(0.12, 0.5)], 12)]) {
    // Before: extruding along the shading normal tears the hull open at the seams.
    const naive = g.clone(); naive.setAttribute('outlineNormal', naive.attributes.normal.clone())
    outlineNormals(g)
    assert.equal(maxSeamGap(g), 0)
    if (g.type === 'BoxGeometry' || g.type === 'CylinderGeometry') assert.ok(maxSeamGap(naive) > 0.005, `${g.type} had seams to close`)
    // Shading normals are untouched.
    assert.ok(g.attributes.normal.array !== g.attributes.outlineNormal.array)
  }
})

test('outline normals miter hard corners so each face keeps the full line width', () => {
  const g = new THREE.BoxGeometry(1, 1, 1); outlineNormals(g)
  const o = g.attributes.outlineNormal as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < o.count; i++) {
    const along = o.getX(i) * n.getX(i) + o.getY(i) * n.getY(i) + o.getZ(i) * n.getZ(i)
    assert.ok(along > 0.999 && along < 1.001, `vertex ${i} pushes its face out by ${along} widths`)
  }
})

test('outline weight thins the line where a part is buried', () => {
  const g = new THREE.CylinderGeometry(0.1, 0.1, 1, 8, 1, true)
  const w = new Float32Array(g.attributes.position.count); for (let i = 0; i < w.length; i++) w[i] = g.attributes.position.getY(i) > 0 ? 1 : 0
  g.userData.rigoOutlineWeight = w; outlineNormals(g)
  const o = g.attributes.outlineNormal as THREE.BufferAttribute
  for (let i = 0; i < o.count; i++) { const len = Math.hypot(o.getX(i), o.getY(i), o.getZ(i)); assert.ok(w[i] ? len > 0.99 : len === 0) }
})

test('a deforming tube refreshes its outline normals and keeps its UV seam closed', () => {
  const t = new TaperedTube(12, 8, () => 0.04)
  const mesh = new THREE.Mesh(t.geometry); addOutline(mesh, outlineMaterial('#000', 0.01))
  t.update([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.3, 0.1), new THREE.Vector3(0.2, 0.5, 0.1)])
  assert.equal(maxSeamGap(t.geometry), 0)
  const a = Array.from(t.geometry.attributes.outlineNormal.array)
  t.update([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.3, 0.1, 0), new THREE.Vector3(0.5, 0.2, 0)])
  assert.notDeepEqual(Array.from(t.geometry.attributes.outlineNormal.array), a)
  assert.equal(maxSeamGap(t.geometry), 0)
})

test('union of rounded boxes is one closed, outward-facing surface (no internal faces, deterministic)', () => {
  const boxes = [{ size: [0.25, 0.05, 0.24], at: [0, 0.1, 0] }, { size: [0.25, 0.11, 0.03], at: [0, 0.05, -0.11] }, { size: [0.1, 0.1, 0.1], at: [0.05, 0.13, 0.05], rotZ: 0.4 }] as const
  const g = roundedBoxUnion(boxes), ix = g.index!.array, p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute
  const edges = new Map<string, number>()
  for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const u = ix[i + k], v = ix[i + (k + 1) % 3]; const key = u < v ? `${u},${v}` : `${v},${u}`; edges.set(key, (edges.get(key) ?? 0) + 1) }
  assert.ok([...edges.values()].every(c => c === 2), 'every edge is shared by exactly two triangles')
  let wrong = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]); if (b.sub(a).cross(c.sub(a)).dot(new THREE.Vector3().fromBufferAttribute(n, ix[i])) <= 0) wrong++ }
  assert.ok(wrong / (ix.length / 3) < 0.002, `${wrong} triangles face inward`)
  // A point inside the overlap of two boxes is not on any face: no vertex lies inside another box.
  for (let i = 0; i < p.count; i++) assert.ok(!(Math.abs(p.getX(i)) < 0.1 && Math.abs(p.getY(i) - 0.1) < 0.015 && Math.abs(p.getZ(i)) < 0.1))
  assert.deepEqual(Array.from(roundedBoxUnion(boxes).attributes.position.array), Array.from(p.array))
})

test('outline material: one program per width/bias, extrusion in view space, a material instance per outlined mesh', () => {
  const m = outlineMaterial('#111', 0.012)
  const sh = { vertexShader: '#include <begin_vertex>\n#include <project_vertex>\n', fragmentShader: '', uniforms: {} as Record<string, unknown> }
  m.onBeforeCompile(sh as never, undefined as never)
  assert.match(sh.vertexShader, /attribute vec3 outlineNormal/)
  assert.match(sh.vertexShader, /normalMatrix \* outlineNormal/)
  assert.match(sh.vertexShader, /#include <begin_vertex>/, 'the vertex itself is not moved in object space')
  assert.ok('rigoOutlineScale' in sh.uniforms)
  assert.equal(m.customProgramCacheKey(), outlineMaterial('#222', 0.012).customProgramCacheKey())
  const a = new THREE.Mesh(new THREE.BoxGeometry()), b = new THREE.Mesh(new THREE.BoxGeometry())
  const oa = addOutline(a, m), ob = addOutline(b, m)
  assert.notEqual(oa.material, ob.material)
  assert.ok(a.geometry.attributes.outlineNormal && oa.renderOrder === -1)
})
