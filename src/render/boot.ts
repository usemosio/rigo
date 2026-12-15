// Page entry: mounts a shot on #c and exposes a tiny seek API for preview, stills and export.
// Also bridges to a HyperFrames host if present (window.__hfThreeTime + "hf-seek"); that path is untested here.
import type { Shot } from '../shot.ts'
import { mount, type Mounted, type FrameInfo } from './runtime.ts'
import type { AdapterDef, SetDef, PropModelDef } from './adapter.ts'
import { orbitCamera, performance as perfScore, shot } from '../shot.ts'

declare global {
  interface Window {
    __mc?: { ready: boolean; error?: string; frames: number; fps: number; size: readonly [number, number]; seek(frame: number): FrameInfo; orbit(az: number | null, el?: number): void; mounted: Mounted; cycle?(n: number): unknown; diagnostics(): unknown }
    __hfThreeTime?: number
  }
}

export function boot(s: Shot, o: { size?: readonly [number, number]; adapters?: readonly AdapterDef[]; sets?: readonly SetDef[]; propModels?: readonly PropModelDef[] } = {}): void {
  const canvas = document.getElementById('c') as HTMLCanvasElement
  const params = new URLSearchParams(location.search)
  const size = (params.get('size')?.split('x').map(Number) as [number, number] | undefined) ?? o.size ?? s.size
  try {
    const adapters = o.adapters ?? [], extras = { sets: o.sets ?? [], propModels: o.propModels ?? [] }
    let m = mount(canvas, s, { size, adapters, ...extras })
    window.__mc = {
      ready: true, frames: s.frames, fps: s.fps / s.fpsDen, size, mounted: m,
      seek: f => m.seek(f),
      orbit: (az, el) => m.setCameraOverride(az === null ? null : orbitCamera({ azimuth: az, elevation: el ?? 8 })),
      diagnostics: () => Object.fromEntries(Object.entries(m.plans).map(([r, p]) => [r, p.diagnostics])),
      cycle: (n: number) => { const counts = []; for (let i = 0; i < n; i++) { m.dispose(); m = mount(canvas, s, { size, adapters, ...extras }); m.seek(0); counts.push(m.resources()) } window.__mc!.mounted = m; return counts },
    }
    // HyperFrames bridge: time is published by the host; we only seek.
    window.addEventListener('hf-seek', () => { const t = window.__hfThreeTime ?? 0; const f = Math.min(s.frames - 1, Math.max(0, Math.round((t * s.fps) / s.fpsDen))); m.seek(f) })
    m.seek(Number(params.get('frame') ?? 0))
    if (params.get('ui')) installUi(m, s, { adapters, ...extras })
  } catch (e) {
    window.__mc = { ready: false, error: (e as Error).stack ?? String(e), frames: 0, fps: 0, size, seek: () => { throw e }, orbit: () => {}, mounted: null as unknown as Mounted, diagnostics: () => ({}) }
    document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;color:#900;background:#fffd;padding:20px;white-space:pre-wrap">${(e as Error).message}</pre>`)
  }
}

function installUi(m0: Mounted, s0: Shot, mountOpts: { adapters: readonly AdapterDef[]; sets: readonly SetDef[]; propModels: readonly PropModelDef[] }) {
  // Preview controls. Demo plays the authored shot; Manual builds a looping score from the chosen action and
  // expression and re-mounts it. Controls always show what is displayed. Time is requested, never integrated.
  let m = m0, s = s0, mode: 'demo' | 'manual' = 'demo', action = 'idle', expr = 'happy'
  const canvas = document.getElementById('c') as HTMLCanvasElement
  const bar = document.createElement('div')
  bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 12px;background:#fff8ee;font:13px system-ui;box-shadow:0 -2px 8px #0002'
  const opts = (xs: string[]) => xs.map(x => `<option>${x}</option>`).join('')
  bar.innerHTML = `<select id=mode><option value=demo>Demo</option><option value=manual>Manual</option></select>
    <select id=act title=action>${opts(['idle', 'wave', 'march', 'talk', 'panic'])}</select>
    <select id=exp title=expression>${opts(['happy', 'surprise', 'sad', 'angry', 'laugh'])}</select>
    <button id=pp>▶</button><input id=sl type=range min=0 max=${s.frames - 1} value=0 style="flex:1;min-width:160px"><span id=fr>0</span>
    <label>orbit <input id=az type=range min=-1 max=359 value=-1 style="width:110px"></label><label>zoom <input id=zm type=range min=50 max=200 value=100 style="width:80px"></label>
    <button id=rs>reset</button><span id=dg style="color:#a33"></span>`
  document.body.append(bar)
  const $ = (id: string) => bar.querySelector('#' + id) as HTMLInputElement
  let playing = false, startWall = 0, startFrame = 0
  const applyCamera = () => { const az = Number($('az').value), z = Number($('zm').value) / 100; m.setCameraOverride(az < 0 && z === 1 ? null : orbitCamera({ azimuth: az < 0 ? 0 : az, distance: (m.plans[Object.keys(m.plans)[0]].rig.height * 1.35) / 2 / Math.tan((30 * Math.PI) / 360) / z })) }
  const show = (f: number) => { const info = m.seek(f); $('sl').value = String(f); (bar.querySelector('#fr') as HTMLElement).textContent = String(f); (bar.querySelector('#dg') as HTMLElement).textContent = info.diagnostics.map(d => d.code).join(' ') }
  const sync = () => { $('mode').value = mode; $('act').disabled = $('exp').disabled = mode === 'demo'; $('act').value = action; $('exp').value = expr; (bar.querySelector('#pp') as HTMLElement).textContent = playing ? 'Ⅱ' : '▶'; $('sl').max = String(s.frames - 1) }
  const remount = (next: Shot) => { m.dispose(); s = next; m = mount(canvas, s, mountOpts); window.__mc!.mounted = m; window.__mc!.seek = f => m.seek(f); applyCamera(); show(0) }
  const manualShot = () => shot({ ...s0, frames: 120, performance: perfScore(Object.keys(s0.cast)[0], [[action, 0, 120, { hand: 'right', gaze: 'camera' }], ...(expr === 'happy' ? [] : [['express', 0, 120, { emotion: expr }] as const])] as never, { frames: 120 }) })
  $('mode').onchange = () => { mode = $('mode').value as 'demo' | 'manual'; remount(mode === 'demo' ? s0 : manualShot()); sync() }
  $('act').onchange = () => { action = $('act').value; remount(manualShot()); sync() }
  $('exp').onchange = () => { expr = $('exp').value; remount(manualShot()); sync() }
  $('sl').oninput = () => { playing = false; sync(); show(Number($('sl').value)) }
  $('az').oninput = $('zm').oninput = () => { applyCamera(); show(Number($('sl').value)) }
  $('rs').onclick = () => { playing = false; mode = 'demo'; action = 'idle'; expr = 'happy'; $('az').value = '-1'; $('zm').value = '100'; remount(s0); sync() }
  ;(bar.querySelector('#pp') as HTMLElement).onclick = () => { playing = !playing; startWall = performance.now(); startFrame = Number($('sl').value); sync(); if (playing) requestAnimationFrame(tick) }
  const tick = (now: number) => { if (!playing) return; const f = Math.floor(startFrame + ((now - startWall) / 1000) * (s.fps / s.fpsDen)) % s.frames; show(f); requestAnimationFrame(tick) }
  sync()
}
