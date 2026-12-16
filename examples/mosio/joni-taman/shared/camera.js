// The one camera of this scene, shared by the 3D layer (mosio-three) and the Rigo layer (Joni): a pure function of
// scene seconds, in world metres (y up). Both layers draw with it, so Joni stands in the park with the same
// perspective and moves with the same camera.
export const FOV = 32
export function cameraAt(t) {
  const u = Math.min(1, Math.max(0, t / 9)), e = u * u * (3 - 2 * u)
  return {
    position: [-1.3 + 1.45 * e, 1.65 - 0.25 * e, 8.6 - 2.8 * e],
    target: [-0.7 + 0.85 * e, 1.0, 0.9 * e],
    fov: FOV,
  }
}
