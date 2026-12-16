// Pak Arif · three objects: the interactive page. Public package imports only.
import * as T from 'three'
import { character, evaluateShot, shot, performance, shopCamera, sdfWorld, type Anchor } from '@usemosio/rigo'
import { createFigure } from '@usemosio/rigo/figure'
import { handlingPerformance } from '@usemosio/rigo/locomotion'
import { FPS, FRAMES, arif as baseArif, spec as sceneSpec, objects as baseObjects, actions as baseActions, table as baseTable } from './fixture.ts'
import { VIEWS, directFace, directHead, dressSet, frameCamera, furnish } from './direction.ts'

// Optional fixture variant (?variant=<json>) for the variation and unreachable checks.
const params = new URLSearchParams(location.search)
const variant = params.get('variant') ? JSON.parse(params.get('variant')!) : undefined
const objects = variant?.objects ?? baseObjects, actions = variant?.actions ?? baseActions, table = variant?.table ?? baseTable
// Character-input variants (the V5.1 matrix): deep-merge a patch into the scene's character spec.
const merge = (a: any, b: any): any => (b && typeof b === 'object' && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b)])].map(k => [k, k in b ? merge(a?.[k], b[k]) : a[k]])) : b === undefined ? a : b)
const arif = variant?.character ? character(merge(sceneSpec, variant.character)) : baseArif
const arifDefault = character({ ...merge(sceneSpec, variant?.character), hands: 'cartoon' })

const $ = (id: string) => document.getElementById(id) as HTMLElement
const main = document.querySelector('main')!, canvas = document.querySelector('canvas')!
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
const scene = new T.Scene(), camera = new T.OrthographicCamera(-1, 1, 1, -1, 2.6, 35)
dressSet(scene)
const setProps = furnish(scene, table, objects)

const rigPlan = evaluateShot(shot({ fps: FPS, frames: FRAMES, size: [960, 650], seed: 23, cast: { lead: arif }, camera: shopCamera(), performance: performance('lead', [], { frames: FRAMES }) })).plans.lead
const rig = rigPlan.rig
const t0 = Date.now()
const perf = handlingPerformance(rig, { fps: FPS, frames: FRAMES, start: [0, 0], objects, actions, supports: [table], stand: variant?.stand })
const bakeMs = Date.now() - t0
const actors = { articulated: createFigure(arif, rig), default: createFigure(arifDefault, rig) }
scene.add(actors.articulated.object); scene.add(actors.default.object)
let look: keyof typeof actors = params.get('renderer') === 'default' ? 'default' : 'articulated'
let yaw = 0, zoom = 1, mode = 0

// Fault injection for the audit's negative tests only (?fault=release|penetrate): disturbs the carried object.
const fault = params.get('fault')
function show(n: number, view = mode) {
  const t = n / FPS
  let s = perf.sample(n, w => { w.head = directHead(t, w.head) })
  if (fault && s.metrics.object && s.metrics.lift > 0.2) {
    const id = s.metrics.object, a = s.props[id], w = s.world['wrist.L']
    const toWrist = [w.p[0] - a.p[0], w.p[1] - a.p[1], w.p[2] - a.p[2]], L = Math.hypot(...toWrist)
    const d = fault === 'release' ? [0, -0.006, 0] : toWrist.map(x => (x / L) * 0.003)
    s = { ...s, props: { ...s.props, [id]: { p: [a.p[0] + d[0], a.p[1] + d[1], a.p[2] + d[2]] as [number, number, number], q: a.q } } }
  }
  const m = s.metrics
  const face = directFace(t, s.pose.face, m.lift, m.lean)
  setProps(s.props)
  const prop = m.object ? s.props[m.object]?.p : undefined
  frameCamera(camera, view, t, canvas.width / canvas.height, s.world.pelvis.p[2], s.world['wrist.L'].p, prop, m.contact, m.lift, yaw, zoom)
  for (const [k, a] of Object.entries(actors)) { a.object.visible = k === look; if (k === look) a.apply({ ...s.pose, face }, { camera, t, frame: n, world: s.world as Record<string, Anchor>, sockets: s.sockets as Record<string, [number, number, number]> } as never) }
  if ((window as any).inspectOnly) scene.updateMatrixWorld(true); else renderer.render(scene, camera)
  return s
}

const voice = document.querySelector('audio')!
let frame = 0, play = false
voice.onended = () => { play = false; frame = FRAMES - 1; sync() }
const bar = document.querySelector('input')!, button = $('play')
function draw() { bar.value = String(Math.floor(frame)); document.querySelector('span')!.textContent = (frame / FPS).toFixed(1) + ' / 16 s'; show(Math.floor(frame)) }
function resize() { renderer.setSize(main.clientWidth, main.clientHeight); draw() }
onresize = resize; resize()
function sync() { button.textContent = play ? 'Jeda' : 'Putar'; draw() }
button.onclick = async () => { if (play) { voice.pause(); play = false } else { if (frame >= FRAMES - 1) frame = 0; voice.currentTime = frame / FPS; await voice.play(); play = true } sync() }
bar.oninput = () => { voice.pause(); play = false; frame = +bar.value; sync() }
document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b, i) => b.onclick = () => { mode = i; yaw = 0; zoom = 1; document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b)); draw() })
canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId)
canvas.onpointermove = e => { if (canvas.hasPointerCapture(e.pointerId)) { yaw -= e.movementX * 0.012; draw() } }
canvas.onwheel = e => { e.preventDefault(); zoom = T.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.7, 2); draw() }
function tick() { if (play) { const n = Math.min(FRAMES - 1, Math.floor(voice.currentTime * FPS)); if (n !== frame) { frame = n; draw() } } requestAnimationFrame(tick) }
requestAnimationFrame(tick)
document.querySelectorAll<HTMLButtonElement>('[data-at]').forEach(b => b.onclick = () => { frame = Math.round(Number(b.dataset.at) * FPS); voice.currentTime = frame / FPS; draw() })
$('speed').onclick = () => { voice.playbackRate = voice.playbackRate === 1 ? 0.5 : 1; $('speed').classList.toggle('on', voice.playbackRate === 0.5) }
$('look').onclick = () => { look = look === 'articulated' ? 'default' : 'articulated'; $('look').classList.toggle('on', look === 'default'); draw() }

// Hooks for the export, audit and comparison tools.
Object.assign(window, {
  VIEWS, perf, scene, objects, table, bakeMs,
  renderFrame: (n: number, v = 0, which?: keyof typeof actors) => { voice.pause(); play = false; if (which) look = which; const s = show(n, v); return { metrics: s.metrics, props: s.props, wrist: { L: s.world['wrist.L'], R: s.world['wrist.R'] }, joints: Object.fromEntries(['shoulder.L', 'elbow.L', 'wrist.L', 'shoulder.R', 'elbow.R', 'wrist.R', 'head', 'pelvis', 'ankle.L', 'ankle.R'].map(k => [k, s.world[k]])), owners: s.owners } },
  steps: perf.steps,
  diagnostics: perf.diagnostics, stand: perf.stand, arrival: perf.track.arrival, plan: perf.plan.actions.map(a => ({ object: a.object, yaw: a.grasp.yaw, lean: a.lean, yawBody: a.yawBody, arcUp: a.arcUp, arcBack: a.arcBack, reachable: a.reachable, miss: a.predictedMiss })),
  sdfWorld,
  setRenderer: (which: keyof typeof actors) => { look = which },
  setOrbit: (y: number, z = 1) => { yaw = y; zoom = z },
})
