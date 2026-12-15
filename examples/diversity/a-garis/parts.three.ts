// A · render side: a marker-drawn head (canvas billboard that follows the head's yaw and the face channels) and a
// whiteboard set. Public extension points only: definePart, figureAdapterWith, defineSet.
import { definePart, figureAdapterWith } from '@usemosio/rigo/figure'
import { defineSet } from '@usemosio/rigo/render'

export const markerHead = definePart('marker-head', c => {
  const T = c.three, r = c.head.rx, ink = String(c.params.ink ?? '#1d1f24'), accent = String(c.params.accent ?? '#e63946')
  const cv = document.createElement('canvas'); cv.width = cv.height = 512
  const g = cv.getContext('2d')!
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace
  const R = 150, CX = 256, CY = 300 // head circle in canvas pixels
  const size = (512 / R) * r
  const plane = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))
  plane.renderOrder = 2
  c.anchors.head.add(plane)
  const hw = new T.Quaternion(), cq = new T.Quaternion(), fwd = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(), toCam = new T.Vector3(), hp = new T.Vector3()
  return {
    hidesFace: true, hidesEars: true,
    update(pose, ctx) {
      // Billboard: the plane faces the camera; the face is drawn where the head points.
      c.anchors.head.getWorldQuaternion(hw); c.anchors.head.getWorldPosition(hp)
      ctx.camera.getWorldQuaternion(cq)
      plane.quaternion.copy(hw.clone().invert().multiply(cq))
      plane.position.set(0, ((CY - 256) / R) * -r, 0).applyQuaternion(plane.quaternion)
      fwd.set(0, 0, 1).applyQuaternion(hw); right.set(1, 0, 0).applyQuaternion(cq); up.set(0, 1, 0).applyQuaternion(cq)
      toCam.copy(ctx.camera.position).sub(hp).normalize()
      const facing = fwd.dot(toCam), side = fwd.dot(right), tilt = fwd.dot(up)
      const f = pose.face
      g.clearRect(0, 0, 512, 512)
      g.lineCap = g.lineJoin = 'round'; g.strokeStyle = ink; g.fillStyle = ink
      // Head circle (slightly imperfect, like a marker).
      g.lineWidth = 9; g.beginPath(); g.ellipse(CX, CY, R, R * 0.98, 0.05, 0, Math.PI * 2); g.stroke()
      if (facing > -0.2) {
        const sx = side * 95, k = 0.45 + 0.55 * Math.max(0, facing), py = -tilt * 70
        const open = 1 - Math.max(f['lid.L'] ?? 0, f['lid.R'] ?? 0), sq = f.squint ?? 0
        for (const s of [-1, 1]) {
          const ex = CX + sx + s * 52 * k, ey = CY - 25 + py
          const px = ex + 9 * (f['eye.x'] ?? 0), pyy = ey - 7 * (f['eye.y'] ?? 0)
          g.lineWidth = 8
          if (open < 0.35 || sq > 0.6) { g.beginPath(); g.arc(ex, ey + 4, 16, Math.PI * 1.1, Math.PI * 1.9); g.stroke() }
          else { g.beginPath(); g.ellipse(px, pyy, 11 * (f.pupil ?? 1), 13 * open * (f.pupil ?? 1), 0, 0, Math.PI * 2); g.fill() }
          // Brows: raise and angle.
          const raise = s < 0 ? (f['brow.R'] ?? 0) : (f['brow.L'] ?? 0), ang = f.browAngle ?? 0
          const by = ey - 42 - 22 * raise
          g.lineWidth = 7; g.beginPath(); g.moveTo(ex - 20, by + s * 6 * ang); g.lineTo(ex + 20, by - s * 6 * ang); g.stroke()
        }
        // Mouth: a smile curve, an open oval, a smirk to one side.
        const sm = f.smile ?? 0, mo = f['mouth.open'] ?? 0, smirk = f['mouth.side'] ?? 0
        const mx = CX + sx, my = CY + 55 + py, w = 48 * k
        g.lineWidth = 8
        if (mo > 0.12) { g.beginPath(); g.ellipse(mx, my + 6, w * (0.55 + 0.3 * Math.max(0, sm)), 8 + 34 * mo, 0, 0, Math.PI * 2); g.stroke() }
        else { g.beginPath(); g.moveTo(mx - w, my - 8 * sm + 10 * smirk); g.quadraticCurveTo(mx + 18 * smirk, my + 34 * sm, mx + w, my - 8 * sm - 14 * smirk); g.stroke() }
        if ((f.tear ?? 0) > 0.05) { g.fillStyle = '#3a86ff'; g.beginPath(); g.ellipse(CX + sx + 60 * k, CY + 10 + 30 * (f.tear ?? 0), 7, 11, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = ink }
      }
      // Custom channel: a doodled light bulb with rays above the head.
      const idea = f.idea ?? 0
      if (idea > 0.02) {
        g.globalAlpha = Math.min(1, idea * 1.4); g.strokeStyle = accent; g.lineWidth = 7
        const bx = CX + 120, by = 70
        g.beginPath(); g.arc(bx, by, 26, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(bx + 10, by + 42); g.lineTo(bx - 10, by + 42); g.closePath(); g.stroke()
        for (let i = 0; i < 5; i++) { const a = -Math.PI * (0.15 + 0.175 * i); g.beginPath(); g.moveTo(bx + Math.cos(a) * 38, by + Math.sin(a) * 38); g.lineTo(bx + Math.cos(a) * 54, by + Math.sin(a) * 54); g.stroke() }
        g.globalAlpha = 1; g.strokeStyle = ink
      }
      tex.needsUpdate = true
    },
  }
})

/** A classroom whiteboard: light floor, a framed board with faint marker sketches and a tray. */
export const whiteboard = defineSet('whiteboard', c => {
  const T = c.three, grp = new T.Group()
  const floor = new T.Mesh(new T.PlaneGeometry(14, 10), new T.MeshBasicMaterial({ color: '#ecebe6' })); floor.rotation.x = -Math.PI / 2; grp.add(floor)
  const wall = new T.Mesh(new T.PlaneGeometry(14, 6), new T.MeshBasicMaterial({ color: '#d9dde3' })); wall.position.set(0, 3, -2.2); grp.add(wall)
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512
  const g = cv.getContext('2d')!; g.fillStyle = '#fcfcfa'; g.fillRect(0, 0, 1024, 512)
  g.lineCap = 'round'; g.lineWidth = 6; g.globalAlpha = 0.28
  g.strokeStyle = '#1f6feb'; g.beginPath(); g.moveTo(90, 120); g.bezierCurveTo(240, 40, 330, 210, 470, 110); g.stroke()
  g.beginPath(); g.moveTo(460, 95); g.lineTo(475, 112); g.lineTo(452, 120); g.stroke()
  g.strokeStyle = '#d62828'; g.font = 'bold 64px sans-serif'; g.globalAlpha = 0.25; g.fillStyle = '#d62828'; g.fillText('IDE  →  AKSI', 560, 140)
  g.strokeStyle = '#1d1f24'; g.globalAlpha = 0.18; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(120, 300 + i * 46); g.lineTo(120 + 260 + 90 * Math.sin(i * 2.1), 300 + i * 46); g.stroke() }
  g.beginPath(); g.arc(760, 360, 70, 0, Math.PI * 2); g.stroke()
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace
  const board = new T.Mesh(new T.PlaneGeometry(4.4, 2.2), new T.MeshBasicMaterial({ map: tex })); board.position.set(0, 1.55, -2.15); grp.add(board)
  const frameM = new T.MeshBasicMaterial({ color: '#a7adb5' })
  for (const [w, h, x, y] of [[4.5, 0.06, 0, 2.66], [4.5, 0.06, 0, 0.44], [0.06, 2.26, -2.23, 1.55], [0.06, 2.26, 2.23, 1.55]] as const) { const b = new T.Mesh(new T.BoxGeometry(w, h, 0.04), frameM); b.position.set(x, y, -2.13); grp.add(b) }
  const tray = new T.Mesh(new T.BoxGeometry(1.6, 0.04, 0.12), frameM); tray.position.set(0.9, 0.42, -2.06); grp.add(tray)
  for (const [x, col] of [[0.55, '#1f6feb'], [0.75, '#d62828'], [0.95, '#1d1f24']] as const) { const m = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.13, 10), new T.MeshBasicMaterial({ color: col })); m.rotation.z = Math.PI / 2; m.position.set(x, 0.455, -2.05); grp.add(m) }
  return { object: grp }
})

export default figureAdapterWith([markerHead])
