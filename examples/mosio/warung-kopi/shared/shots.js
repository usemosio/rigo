// The cut list: one camera, a pure function of scene seconds. `at(id, socket)` gives a point on a character (Rigo
// socket, in world metres) so close-ups follow the performance. Change framing here without touching the story.
export const SHOTS = [
  // [start, name, camera(at) → { position, target, fov }]
  [0.0, 'wide', (at, t) => { const u = Math.min(1, t / 5.6); return { position: [0.3 - 0.1 * u, 2.35 - 0.2 * u, 8.4 - 0.9 * u], target: [-0.2, 1.0, 0], fov: 38 } }],
  [5.6, 'two-shot', () => ({ position: [-1.9, 1.55, 3.3], target: [0.1, 1.12, -0.15], fov: 30 })],
  [7.0, 'hand insert', at => { const h = at('arif', 'grip.L'); return { position: [h[0] - 0.55, h[1] + 0.12, h[2] + 0.95], target: h, fov: 22 } }],
  [8.6, 'close-up: Arif', at => { const h = at('arif', 'head.center'); return { position: [h[0] - 1.45, h[1] + 0.28, h[2] - 0.5], target: [h[0], h[1] - 0.16, h[2]], fov: 30 } }],
  // Over Arif's shoulder: Ujang faces the camera and points at it.
  [11.0, 'close-up: Ujang (over the shoulder)', at => { const u = at('ujang', 'head.center'), a = at('arif', 'head.center'), dx = a[0] - u[0], dz = a[2] - u[2], d = Math.hypot(dx, dz); return { position: [a[0] + dx / d * 0.9 - dz / d * 0.5, a[1] + 0.3, a[2] + dz / d * 0.9 + dx / d * 0.5], target: [u[0], u[1] - 0.3, u[2]], fov: 34 } }],
  [14.2, 'medium: Arif and Ujang', () => ({ position: [1.15, 1.55, 3.7], target: [1.1, 1.02, 0.75], fov: 34 })],
  [17.6, 'wide: payoff', (at, t) => { const u = Math.min(1, (t - 17.6) / 2.4); return { position: [0.25, 2.2 + 0.25 * u, 7.2 + 1.2 * u], target: [0.25, 1.0, 0.2], fov: 38 } }],
]
export function cameraAt(t, at) {
  let i = 0; while (i < SHOTS.length - 1 && SHOTS[i + 1][0] <= t) i++
  return SHOTS[i][2](at, t)
}
