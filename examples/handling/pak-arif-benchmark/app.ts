// Pak Arif · performance benchmark: the interactive page. Public package imports only.
import * as T from 'three'
import { character, evaluateShot, shot, performance, shopCamera, sdfWorld, EXPRESSIONS, NEUTRAL, type Anchor, type CharacterSpec, type ArmAction, type HandledObject, type Support } from '@usemosio/rigo'
import { createFigure } from '@usemosio/rigo/figure'
import { handlingPerformance } from '@usemosio/rigo/locomotion'
import { dressSet, furnish, keyCamera, speak, type CamKey } from '../pak-arif/direction.ts'
import scene from './scene.json' with { type: 'json' }
import phones from './assets/benchmark-phones.json' with { type: 'json' }

const FPS = scene.fps, FRAMES = scene.frames
const params = new URLSearchParams(location.search)
const spec = scene.character as unknown as CharacterSpec
const arif = character(spec), arifDefault = character({ ...spec, hands: 'cartoon' })
const objects = scene.objects as unknown as (HandledObject & { model?: string })[], table = scene.table as unknown as Support
const $ = (id: string) => document.getElementById(id) as HTMLElement
const main = document.querySelector('main')!, canvas = document.querySelector('canvas')!
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
const scene3 = new T.Scene(), camera = new T.OrthographicCamera(-1, 1, 1, -1, 2.6, 35)
dressSet(scene3)
const setProps = furnish(scene3, table, objects)
const rig = evaluateShot(shot({ fps: FPS, frames: FRAMES, size: [960, 650], seed: 23, cast: { lead: arif }, camera: shopCamera(), performance: performance('lead', [], { frames: FRAMES }) })).plans.lead.rig
const t0 = Date.now()
const perf = handlingPerformance(rig, { fps: FPS, frames: FRAMES, start: scene.start as [number, number], walkAt: scene.walkAt, objects, actions: scene.actions as unknown as ArmAction[], supports: [table], looks: scene.looks as never })
const bakeMs = Date.now() - t0
const actors = { articulated: createFigure(arif, rig), default: createFigure(arifDefault, rig) }
scene3.add(actors.articulated.object); scene3.add(actors.default.object)
let look: keyof typeof actors = params.get('renderer') === 'default' ? 'default' : 'articulated'
let yaw = 0, zoom = 1, mode = 0
const KEYS = scene.camera as unknown as CamKey[]
const VIEWS: Partial<CamKey>[] = [{}, { aim: 'pelvis', size: 2.3, angle: -0.31 }, { aim: 'head', size: 0.8, angle: 0.2 }, { aim: 'pelvis', size: 2.3, angle: -1.57 }, { aim: 'hand', size: 0.5, angle: 0.4 }]
const gate = (t: number, a: number, b: number, c: number, d: number) => T.MathUtils.smoothstep(t, a, b) - T.MathUtils.smoothstep(t, c, d)

function directFace(t: number, engine: Readonly<Record<string, number>>, m: any): Record<string, number> {
  const f: Record<string, number> = { ...NEUTRAL }
  for (const c of scene.face) { const w = gate(t, c.start - 0.25, c.start + 0.25, c.end - 0.25, c.end + 0.25) * c.amount; const e = (EXPRESSIONS as any)[c.expr]; for (const k in e) f[k] = (f[k] ?? 0) + e[k] * w }
  for (const at of scene.blinks) for (const s of ['L', 'R']) f['lid.' + s] += gate(t, at, at + 0.065, at + 0.088, at + 0.18)
  for (const [k, v] of Object.entries(engine)) f[k] = v
  // Drinking: eyes half closed and lips rounded onto the rim while sipping.
  if (m.sip > 0) { f['lid.L'] += 0.45 * m.sip; f['lid.R'] += 0.45 * m.sip; f['mouth.round'] = Math.max(f['mouth.round'], 0.55 * m.sip); f['mouth.open'] = Math.max(f['mouth.open'], 0.12 * m.sip); f.smile *= 1 - 0.7 * m.sip }
  f['brow.L'] += 0.3 * (m.lean ?? 0)
  speak(f, t, phones as [number, number, string][])
  return f
}

function show(n: number, view = mode) {
  const t = n / FPS
  const s = perf.sample(n)
  const m = s.metrics
  setProps(s.props)
  const handSide = m.hand ?? (m.gesture.R ? 'R' : m.gesture.L ? 'L' : 'L')
  const focus = m.object ? s.props[m.object]?.p : s.world[`wrist.${handSide}`].p
  keyCamera(camera, KEYS, t, canvas.width / canvas.height, s.world, focus, table, yaw, zoom, view ? VIEWS[view] : undefined)
  const face = directFace(t, s.pose.face, m)
  for (const [k, a] of Object.entries(actors)) { a.object.visible = k === look; if (k === look) a.apply({ ...s.pose, face }, { camera, t, frame: n, world: s.world as Record<string, Anchor>, sockets: s.sockets as Record<string, [number, number, number]> } as never) }
  if ((window as any).inspectOnly) scene3.updateMatrixWorld(true); else renderer.render(scene3, camera)
  return s
}

const voice = document.querySelector('audio')!
let frame = 0, play = false
voice.onended = () => { play = false; frame = FRAMES - 1; sync() }
const bar = document.querySelector('input')!, button = $('play')
bar.max = String(FRAMES - 1)
function draw() { bar.value = String(Math.floor(frame)); document.querySelector('span')!.textContent = (frame / FPS).toFixed(1) + ' / ' + (FRAMES / FPS).toFixed(0) + ' s'; show(frame) }
function resize() { renderer.setSize(main.clientWidth, main.clientHeight); draw() }
onresize = resize; resize()
function sync() { button.textContent = play ? 'Jeda' : 'Putar'; draw() }
button.onclick = async () => { if (play) { voice.pause(); play = false } else { if (frame >= FRAMES - 1) frame = 0; voice.currentTime = frame / FPS; await voice.play(); play = true } sync() }
bar.oninput = () => { voice.pause(); play = false; frame = +bar.value; sync() }
document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b, i) => b.onclick = () => { mode = i; yaw = 0; zoom = 1; document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b)); draw() })
canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId)
canvas.onpointermove = e => { if (canvas.hasPointerCapture(e.pointerId)) { yaw -= e.movementX * 0.012; draw() } }
canvas.onwheel = e => { e.preventDefault(); zoom = T.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.6, 2.5); draw() }
function tick() { if (play) { const n = Math.min(FRAMES - 1, voice.currentTime * FPS); if (Math.floor(n) !== Math.floor(frame) || voice.playbackRate < 1) { frame = voice.playbackRate < 1 ? n : Math.floor(n); draw() } } requestAnimationFrame(tick) }
requestAnimationFrame(tick)
document.querySelectorAll<HTMLButtonElement>('[data-at]').forEach(b => b.onclick = () => { frame = Math.round(Number(b.dataset.at) * FPS); voice.currentTime = frame / FPS; draw() })
$('speed').onclick = () => { voice.playbackRate = voice.playbackRate === 1 ? 0.5 : voice.playbackRate === 0.5 ? 0.25 : 1; $('speed').textContent = voice.playbackRate === 1 ? '0.5×' : voice.playbackRate === 0.5 ? '0.25×' : '1×'; $('speed').classList.toggle('on', voice.playbackRate < 1) }
$('look').onclick = () => { look = look === 'articulated' ? 'default' : 'articulated'; $('look').classList.toggle('on', look === 'default'); draw() }
$('spin').onclick = () => { const start = yaw; let k = 0; const step = () => { yaw = start + (k / 90) * Math.PI * 2; draw(); if (++k <= 90) requestAnimationFrame(step) }; step() }

Object.assign(window, {
  perf, scene: scene3, objects, table, bakeMs, diagnostics: perf.diagnostics, stand: perf.stand, steps: perf.steps,
  plan: perf.plan.actions.map(a => ({ object: a.object, hand: a.hand, use: a.use, yaw: a.grasp.yaw, lean: a.lean, reachable: a.reachable })),
  renderFrame: (n: number, v = 0, which?: keyof typeof actors) => { voice.pause(); play = false; if (which) look = which; const s = show(n, v); return { metrics: s.metrics, props: s.props, wrist: { L: s.world['wrist.L'], R: s.world['wrist.R'] }, joints: Object.fromEntries(['shoulder.L', 'elbow.L', 'wrist.L', 'shoulder.R', 'elbow.R', 'wrist.R', 'head', 'pelvis', 'ankle.L', 'ankle.R'].map(k => [k, s.world[k]])), owners: s.owners } },
  setRenderer: (which: keyof typeof actors) => { look = which }, setOrbit: (y: number, z = 1) => { yaw = y; zoom = z }, sdfWorld,
})
