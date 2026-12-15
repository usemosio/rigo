// Page entry: mounts a shot on #c and exposes a tiny seek API for preview, stills and export.
// Also bridges to a HyperFrames host if present (window.__hfThreeTime + "hf-seek"); that path is untested here.
import type { Shot } from '../shot.ts'
import { mount, type Mounted, type FrameInfo } from './runtime.ts'
import { orbitCamera } from '../shot.ts'

declare global {
  interface Window {
    __mc?: { ready: boolean; error?: string; frames: number; fps: number; size: readonly [number, number]; seek(frame: number): FrameInfo; orbit(az: number | null, el?: number): void; mounted: Mounted; cycle?(n: number): unknown; diagnostics(): unknown }
    __hfThreeTime?: number
  }
}

export function boot(s: Shot, o: { size?: readonly [number, number] } = {}): void {
  const canvas = document.getElementById('c') as HTMLCanvasElement
  const params = new URLSearchParams(location.search)
  const size = (params.get('size')?.split('x').map(Number) as [number, number] | undefined) ?? o.size ?? s.size
  try {
    let m = mount(canvas, s, { size })
    window.__mc = {
      ready: true, frames: s.frames, fps: s.fps / s.fpsDen, size, mounted: m,
      seek: f => m.seek(f),
      orbit: (az, el) => m.setCameraOverride(az === null ? null : orbitCamera({ azimuth: az, elevation: el ?? 8 })),
      diagnostics: () => Object.fromEntries(Object.entries(m.plans).map(([r, p]) => [r, p.diagnostics])),
      cycle: (n: number) => { const counts = []; for (let i = 0; i < n; i++) { m.dispose(); m = mount(canvas, s, { size }); m.seek(0); counts.push(m.resources()) } window.__mc!.mounted = m; return counts },
    }
    // HyperFrames bridge: time is published by the host; we only seek.
    window.addEventListener('hf-seek', () => { const t = window.__hfThreeTime ?? 0; const f = Math.min(s.frames - 1, Math.max(0, Math.round((t * s.fps) / s.fpsDen))); m.seek(f) })
    m.seek(Number(params.get('frame') ?? 0))
    if (params.get('ui')) installUi(m, s)
  } catch (e) {
    window.__mc = { ready: false, error: (e as Error).stack ?? String(e), frames: 0, fps: 0, size, seek: () => { throw e }, orbit: () => {}, mounted: null as unknown as Mounted, diagnostics: () => ({}) }
    document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;color:#900;background:#fffd;padding:20px;white-space:pre-wrap">${(e as Error).message}</pre>`)
  }
}

function installUi(m: Mounted, s: Shot) {
  const bar = document.createElement('div')
  bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;display:flex;gap:8px;align-items:center;padding:8px 12px;background:#fff8ee;font:13px system-ui;box-shadow:0 -2px 8px #0002'
  bar.innerHTML = `<button id=pp>▶</button><input id=sl type=range min=0 max=${s.frames - 1} value=0 style="flex:1"><span id=fr>0</span>
    <select id=cam><option value="">shot camera</option>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<option value=${a}>orbit ${a}°</option>`).join('')}</select><span id=dg style="color:#a33"></span>`
  document.body.append(bar)
  const sl = bar.querySelector('#sl') as HTMLInputElement, fr = bar.querySelector('#fr')!, pp = bar.querySelector('#pp') as HTMLButtonElement, dg = bar.querySelector('#dg')!
  let playing = false, startWall = 0, startFrame = 0
  const show = (f: number) => { const info = m.seek(f); sl.value = String(f); fr.textContent = String(f); dg.textContent = info.diagnostics.map(d => d.code).join(' ') }
  sl.oninput = () => { playing = false; pp.textContent = '▶'; show(Number(sl.value)) }
  ;(bar.querySelector('#cam') as HTMLSelectElement).onchange = e => { const v = (e.target as HTMLSelectElement).value; m.setCameraOverride(v === '' ? null : orbitCamera({ azimuth: Number(v) })); show(Number(sl.value)) }
  pp.onclick = () => { playing = !playing; pp.textContent = playing ? 'Ⅱ' : '▶'; startWall = performance.now(); startFrame = Number(sl.value); if (playing) requestAnimationFrame(tick) }
  // The animation callback only asks "what time is it"; the frame is computed, never integrated.
  const tick = (now: number) => { if (!playing) return; const f = Math.floor(startFrame + ((now - startWall) / 1000) * (s.fps / s.fpsDen)) % s.frames; show(f); requestAnimationFrame(tick) }
}
