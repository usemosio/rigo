// The cut list: one camera, a pure function of scene seconds. `at(id, socket)` is a point on a character (Rigo socket,
// world metres) and `prop(id)` where an object is, so close-ups follow the performance. Framing lives here only.
// Rina and Pak Darmo face the counter (−z), so their faces are seen from behind the counter.
const look = (position, target, fov) => ({ position, target, fov })
const off = (p, d) => [p[0] + d[0], p[1] + d[1], p[2] + d[2]]
export const SHOTS = [
  // [start, name, camera(at, prop, t)]
  [0.0, 'wide: the shop', (at, prop, t) => { const u = Math.min(1, t / 4.4); return look([0.6 - 0.3 * u, 2.4 - 0.25 * u, 8.6 - 1.2 * u], [-0.3, 1.0, -0.2], 38) }],
  [4.4, 'two-shot: Rina orders', () => look([-1.75, 1.5, 2.9], [0.05, 1.1, -0.05], 32)],
  [6.8, 'profile: the coffee comes over the counter', () => look([-1.65, 1.36, 0.27], [0.05, 0.98, 0.02], 30)],
  [8.7, 'insert: hands at the handover', (at, prop) => { const h = prop('kopi'); return look(off(h, [0.55, 0.12, 0.3]), h, 24) }],
  [10.2, 'medium close-up: Pak Darmo, lower and wider', at => { const h = at('darmo', 'head.center'); return look(off(h, [-1.55, -0.2, 0.95]), off(h, [0.1, -0.25, 0]), 36) }],
  [12.0, 'close-up: Rina (three-quarter, from behind the counter)', at => { const h = at('rina', 'head.center'); return look(off(h, [0.95, 0.08, -0.95]), off(h, [0, -0.1, 0]), 28) }],
  [14.2, 'medium from behind the counter: Rina and Darmo', () => look([1.25, 1.5, -1.75], [0.35, 1.0, 0.5], 36)],
  [17.6, 'insert: the gift', (at, prop) => { const h = prop('kopi'); return look(off(h, [-0.08, 0.16, -0.7]), h, 26) }],
  [19.0, 'from behind the counter: Darmo drinks', at => { const h = at('darmo', 'head.center'); return look(off(h, [0.55, 0.08, -1.25]), off(h, [-0.1, -0.15, 0]), 32) }],
  [21.4, 'Joni and the tea', at => { const h = at('joni', 'head.center'); return look(off(h, [-0.6, 0.08, 1.3]), off(h, [0.05, -0.28, 0]), 32) }],
  [23.4, 'wide: payoff', (at, prop, t) => { const u = Math.min(1, (t - 23.4) / 2.6); return look([0.3, 2.1 + 0.3 * u, 6.4 + 1.6 * u], [0.25, 1.0, 0.1], 38) }],
]
export function cameraAt(t, at, prop) {
  let i = 0; while (i < SHOTS.length - 1 && SHOTS[i + 1][0] <= t) i++
  return SHOTS[i][2](at, prop, t)
}
