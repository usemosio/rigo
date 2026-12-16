// Browser-side checks for the player lifecycle (bundled and run by tools/player-lifecycle.ts).
import { createPlayer, connectMosio, mountMosio, type MosioHost } from '../../src/player/index.ts'
import { scene } from '../../src/scene/index.ts'
import joni from '../../examples/scenes/joni.character.json' with { type: 'json' }

const sc = scene({ duration: 2, size: [320, 240], character: joni as never, actions: [{ gesture: 'wave', hand: 'R', start: 0.2, end: 1.8 }], stage: { background: 'transparent', floor: false } })
type Host = MosioHost & { seek(t: number): void; listeners: number; holds: number; done: number; fails: string[] }
function fakeHost(withUnsubscribe: boolean): Host {
  const cbs: ((t: number) => void)[] = []
  const h: Host = {
    listeners: 0, holds: 0, done: 0, fails: [],
    onSeek(cb) { cbs.push(cb); h.listeners = cbs.length; return withUnsubscribe ? () => { cbs.splice(cbs.indexOf(cb), 1); h.listeners = cbs.length } : undefined },
    delayFrame() { h.holds++; return { done: () => { h.done++ } } },
    fail(code) { h.fails.push(code) },
    seek(t) { for (const cb of [...cbs]) cb(t) },
  }
  return h
}
const canvas = () => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; document.body.append(c); return c }
const pixels = (c: HTMLCanvasElement) => c.toDataURL()

export async function run() {
  const out: Record<string, unknown> = {}
  console.log('step 1')
  // 1. Disposal removes host subscriptions (host with unsubscribe) or makes them inert (Mosio-style host).
  for (const unsub of [true, false]) {
    const host = fakeHost(unsub), c = canvas()
    const p = await mountMosio(c, sc, { host, background: 'transparent' })
    host.seek(1); const drawn = pixels(c)
    p.dispose(); p.dispose()
    let threw = false; try { host.seek(0.3) } catch { threw = true }
    out[unsub ? 'unsubscribeHost' : 'mosioStyleHost'] = { listenersAfterDispose: host.listeners, hostSeekAfterDisposeThrew: threw, holds: host.holds, done: host.done, drewBeforeDispose: drawn.length > 1000 }
  }
  console.log('step 2')
  // 2. Repeated mounting on one canvas: the previous player is disposed, only the latest answers the host.
  {
    const host = fakeHost(true), c = canvas(), players = []
    for (let i = 0; i < 6; i++) players.push(await mountMosio(c, sc, { host }))
    host.seek(1.2)
    out.remount = { listeners: host.listeners, disposedEarlier: players.slice(0, -1).every(p => p.disposed), latestAlive: !players.at(-1)!.disposed, drew: pixels(c).length > 1000 }
    players.at(-1)!.dispose()
  }
  console.log('step 3')
  // 3. Initialization failure: everything released, the host told, the barrier released, the canvas reusable.
  {
    const host = fakeHost(true), c = canvas()
    const broken = { ...(await import('../../src/scene/index.ts')).evaluateScene(sc) }
    ;(broken as { recipe: unknown }).recipe = { ...broken.recipe, style: {} } // no figure spec → createFigure throws
    let error = ''
    try { await mountMosio(c, broken as never, { host }) } catch (e) { error = String((e as Error).message).slice(0, 80) }
    const after = await createPlayer(c, sc)
    after.seek(1)
    out.initFailure = { error, fails: host.fails, holds: host.holds, done: host.done, listeners: host.listeners, canvasReusable: pixels(c).length > 1000 }
    after.dispose()
  }
  console.log('step 4')
  // 4. Independent instances, deterministic seeks, idempotent disposal, use after dispose throws.
  {
    const a = await createPlayer(canvas(), sc), b = await createPlayer(canvas(), sc, { background: '#123456' })
    a.seek(0.9); const pa = pixels(a.canvas); b.seek(1.5); a.seek(0.1); a.seek(0.9)
    const same = pixels(a.canvas) === pa
    const resources = a.resources()
    a.dispose(); a.dispose(); b.dispose()
    let useAfter = 'no error'; try { a.seek(0) } catch { useAfter = 'threw' }
    out.instances = { deterministic: same, geometries: resources.geometries, useAfterDispose: useAfter }
  }
  console.log('step 5')
  // 5. 30 create/dispose cycles: no leaked contexts (the browser warns after ~16 live contexts).
  {
    for (let i = 0; i < 30; i++) { const p = await createPlayer(canvas(), sc); p.seek(i % 2); p.dispose() }
    out.cycles = 30
  }
  // 5b. A canvas whose player was disposed (context released) refuses a new player with a clear error.
  {
    const c = canvas(), p = await createPlayer(c, sc); p.dispose()
    let error = ''; try { await createPlayer(c, sc) } catch (e) { error = String((e as Error).message) }
    out.reuseAfterDispose = { clearError: /new <canvas>/.test(error) }
  }
  console.log('step 6')
  // 6. connectMosio returns a stop function that also detaches.
  {
    const host = fakeHost(true), p = await createPlayer(canvas(), sc)
    const stop = connectMosio(p, { host }); stop(); stop()
    out.connectStop = { listeners: host.listeners }
    p.dispose()
  }
  return out
}
;(window as unknown as { __run: typeof run }).__run = run
