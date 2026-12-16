// Page entry used by the rigo CLI (preview, still, render, verify) for scene files: mounts the scene on #c and
// exposes the same seek contract as shot pages (window.__mc). The preview controls (?ui=1) are the only code
// that uses requestAnimationFrame, and only to choose which time to show; rendering never depends on it.
import { createPlayer, type Player } from './index.ts'
import type { Scene } from '../scene/index.ts'

const W = window as unknown as { __mc?: Record<string, unknown> }

export async function bootScene(s: Scene, o: { size?: readonly [number, number] } = {}): Promise<void> {
  const canvas = document.getElementById('c') as HTMLCanvasElement
  const params = new URLSearchParams(location.search)
  const size = (params.get('size')?.split('x').map(Number) as [number, number] | undefined) ?? o.size ?? s.size
  try {
    const p = await createPlayer(canvas, s, { width: size[0], height: size[1], background: params.get('background') ?? undefined })
    const seek = (f: number) => {
      if (!Number.isInteger(f) || f < 0 || f >= p.frames) throw new Error(`seek: frame ${f} outside [0, ${p.frames})`)
      const r = p.renderFrame(f)
      const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null
      if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) // wait for the GPU
      return { frame: f, t: r.t, diagnostics: [], landmarks: {}, sockets: {}, timing: { sampleMs: 0, applyMs: 0, renderMs: 0 }, drawCalls: r.drawCalls, triangles: r.triangles, renderer: r.renderer }
    }
    W.__mc = {
      ready: true, kind: 'scene', frames: p.frames, fps: p.fps, size, player: p, seek,
      orbit: (az: number | null) => p.setView(az === null ? null : { orbit: (az * Math.PI) / 180 }),
      diagnostics: () => ({ lead: p.evaluation.diagnostics.map(d => ({ code: d.code, frame: d.frame, severity: d.severity, suggestion: d.suggestion })) }),
    }
    seek(Math.min(p.frames - 1, Number(params.get('frame') ?? 0)))
    if (params.get('ui')) controls(p)
  } catch (e) {
    W.__mc = { ready: false, error: (e as Error).stack ?? String(e), frames: 0, fps: 0, size, seek: () => { throw e }, diagnostics: () => ({}) }
    document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;color:#900;background:#fffd;padding:20px;white-space:pre-wrap">${(e as Error).message}</pre>`)
  }
}

function controls(p: Player) {
  const bar = document.createElement('div')
  bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;display:flex;gap:8px;align-items:center;padding:8px 12px;background:#fff8ee;font:13px system-ui;box-shadow:0 -2px 8px #0002'
  bar.innerHTML = `<button id=pp>▶</button><input id=sl type=range min=0 max=${p.frames - 1} value=0 style="flex:1"><span id=tm>0.00 s</span><label>orbit <input id=az type=range min=-180 max=180 value=0 style="width:120px"></label><button id=sp>1×</button>`
  document.body.append(bar)
  const $ = (id: string) => bar.querySelector('#' + id) as HTMLInputElement
  let playing = false, t0 = 0, f0 = 0, rate = 1
  const show = (f: number) => { p.renderFrame(f); $('sl').value = String(Math.floor(f)); bar.querySelector('#tm')!.textContent = (f / p.fps).toFixed(2) + ' s' }
  $('sl').oninput = () => { playing = false; $('pp').textContent = '▶'; show(+$('sl').value) }
  $('az').oninput = () => { p.setView(+$('az').value ? { orbit: (+$('az').value * Math.PI) / 180 } : null); show(+$('sl').value) }
  $('sp').onclick = () => { rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1; $('sp').textContent = rate + '×'; f0 = +$('sl').value; t0 = performance.now() }
  $('pp').onclick = () => { playing = !playing; $('pp').textContent = playing ? 'Ⅱ' : '▶'; f0 = +$('sl').value; t0 = performance.now(); if (playing) requestAnimationFrame(tick) }
  const tick = (now: number) => { if (!playing) return; const f = (f0 + ((now - t0) / 1000) * p.fps * rate) % p.frames; show(f); requestAnimationFrame(tick) }
}
