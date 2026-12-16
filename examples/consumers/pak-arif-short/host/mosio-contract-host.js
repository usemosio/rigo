// Minimal stand-in for the Mosio scene host, for local preview and rendering only. It implements the two calls
// a Mosio scene uses (Mosio composition guide): window.__mosio.timeline(tl) registers the paused GSAP timeline,
// window.__mosio.onSeek(cb) receives t (seconds). It is NOT Mosio: when a real host defines window.__mosio first,
// this file does nothing. The host owns time; seek(t) is how a frame is chosen (preview controls or renderer).
(function () {
  if (window.__mosio) return
  const listeners = []
  let tl = null, now = 0
  const host = {
    emulated: true,
    timeline(t) { tl = t; t.pause(); t.time(now, false) },
    onSeek(cb) { listeners.push(cb); cb(now); return () => { const i = listeners.indexOf(cb); if (i >= 0) listeners.splice(i, 1) } },
    seek(t) { now = t; if (tl) tl.time(t, false); for (const cb of listeners) cb(t) },
    get time() { return now },
  }
  window.__mosio = host
  if (!new URLSearchParams(location.search).has('ui')) return
  // Preview controls (host side): scrub, play at 1× / ½× / ¼×, orbit the character.
  addEventListener('DOMContentLoaded', () => {
    const dur = Number(document.body.dataset.duration || 10)
    const bar = document.createElement('div')
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9;display:flex;gap:12px;align-items:center;padding:18px 28px;background:#fff8eef0;font:28px system-ui'
    bar.innerHTML = `<button id=hp style="font-size:28px">▶</button><input id=hs type=range min=0 max=${dur} step=0.0333 value=0 style="flex:1"><span id=ht>0.00</span><button id=hr style="font-size:28px">1×</button><label>orbit <input id=ho type=range min=-180 max=180 value=0></label><button id=h360 style="font-size:28px">360°</button>`
    document.body.append(bar)
    const $ = id => document.getElementById(id)
    let playing = false, t0 = 0, s0 = 0, rate = 1
    const show = t => { host.seek(t); $('hs').value = t; $('ht').textContent = t.toFixed(2) }
    $('hs').oninput = () => { playing = false; $('hp').textContent = '▶'; show(+$('hs').value) }
    $('hr').onclick = () => { rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1; $('hr').textContent = rate + '×'; s0 = host.time; t0 = performance.now() }
    $('hp').onclick = () => { playing = !playing; $('hp').textContent = playing ? 'Ⅱ' : '▶'; s0 = host.time >= dur ? 0 : host.time; t0 = performance.now(); if (playing) requestAnimationFrame(tick) }
    const orbit = deg => window.__rigo.ready.then(p => { p.setView(deg ? { orbit: deg * Math.PI / 180 } : null); show(host.time) })
    $('ho').oninput = () => orbit(+$('ho').value)
    $('h360').onclick = () => { let k = 0; const step = () => { orbit((k / 90) * 360); if (++k <= 90) requestAnimationFrame(step); else orbit(0) }; step() }
    const tick = now => { if (!playing) return; const t = s0 + ((now - t0) / 1000) * rate; if (t >= dur) { show(dur - 1 / 30); playing = false; $('hp').textContent = '▶'; return } show(t); requestAnimationFrame(tick) }
  })
})()
