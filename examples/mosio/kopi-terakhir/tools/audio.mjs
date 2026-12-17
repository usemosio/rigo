// Makes the short's audio from code (no recordings, no third-party samples): a cartoon "babble" voice per character
// timed on the same phones that drive the mouths (phonesFromText), sound effects, and a soft plucked tune.
// Output: assets/audio/{voice,sfx,music}.wav (48 kHz mono, 16-bit). Usage: node tools/audio.mjs
import fs from 'node:fs'
import { phonesFromText } from '@usemosio/rigo/scene'
import { LINES, DURATION } from '../src/story.ts'

const SR = 48000, N = Math.ceil(DURATION * SR)
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
const buf = () => new Float32Array(N)
const add = (b, t, f) => { const i0 = Math.max(0, Math.round(t * SR)); for (let i = i0; i < N; i++) { const v = f((i - i0) / SR); if (v === null) break; b[i] += v } }

// ---- voice: per phone, a vowel-like voiced blip (harmonics shaped by rough formants) or a consonant burst.
const VOICE = { rina: { f0: 255, bright: 1.25 }, joni: { f0: 165, bright: 1.0 }, darmo: { f0: 112, bright: 0.85 } }
const FORMANT = { a: [800, 1200], e: [500, 1900], i: [320, 2300], o: [500, 900], u: [350, 800], m: [250, 1000], n: [280, 1500], l: [380, 1400], r: [420, 1300] }
const voice = buf()
for (const line of LINES) {
  const v = VOICE[line.who], phones = phonesFromText(line.text, line.start, line.end), q = /\?$/.test(line.text), ex = /!$/.test(line.text)
  for (const [a, b, p] of phones) {
    const d = Math.max(0.04, b - a), u0 = (a - line.start) / (line.end - line.start)
    const f0 = v.f0 * (1 + 0.08 * Math.sin(u0 * 5.1 + line.start) + (q ? 0.25 * u0 * u0 : 0) + (ex ? 0.12 * (1 - u0) : 0))
    const fm = FORMANT[p]
    if (fm) add(voice, a, t => {
      if (t > d + 0.03) return null
      const env = Math.min(1, t / 0.012) * Math.min(1, (d + 0.03 - t) / 0.03)
      let s = 0
      for (let h = 1; h <= 14; h++) { const fh = f0 * h; const w = Math.exp(-(((fh - fm[0]) / 260) ** 2)) + 0.6 * Math.exp(-(((fh - fm[1] * v.bright) / 380) ** 2)) + 0.08; s += w * Math.sin(2 * Math.PI * fh * t + h) / h ** 0.3 }
      return 0.05 * env * s * (p === 'm' || p === 'n' ? 0.6 : 1)
    })
    else add(voice, a, t => { if (t > 0.05) return null; return 0.05 * (rnd() * 2 - 1) * Math.exp(-t / 0.015) * (p === 's' || p === 'f' ? 1.2 : 0.6) })
  }
}

// ---- sound effects
const sfx = buf()
const bell = (t0) => { for (const [f, k] of [[1318.5, 0], [987.8, 0.18]]) add(sfx, t0 + k, t => t > 1.6 ? null : 0.22 * Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.45) * Math.min(1, t / 0.004)) }
const clink = (t0, f = 2350) => add(sfx, t0, t => t > 0.5 ? null : 0.12 * (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2.7 * t)) * Math.exp(-t / 0.08) + (t < 0.01 ? 0.1 * (rnd() * 2 - 1) : 0))
const thud = (t0) => add(sfx, t0, t => t > 0.12 ? null : 0.18 * Math.sin(2 * Math.PI * 140 * t) * Math.exp(-t / 0.03))
const step = (t0) => add(sfx, t0, t => t > 0.08 ? null : 0.05 * (rnd() * 2 - 1) * Math.exp(-t / 0.02))
bell(0.35)
for (let t = 0.7; t < 4.2; t += 0.52) step(t)            // Rina walking in
for (let t = 1.0; t < 9.6; t += 0.55) step(t + 0.27)     // the courier at the back
clink(6.95); clink(13.05, 2100); thud(13.08); clink(15.45); clink(22.0, 2600); clink(25.1, 2100); thud(25.12)
add(sfx, 24.2, t => t > 1.4 ? null : 0.16 * Math.sin(2 * Math.PI * 1567.98 * t) * Math.exp(-t / 0.5))  // end sting

// ---- music: plucked strings (Karplus–Strong), I–vi–IV–V in C at 100 bpm, quiet; ducks under the voice.
const music = buf(), beat = 60 / 100
const pluck = (t0, f, g) => { const n = Math.round(SR / f), ring = new Float32Array(n); for (let i = 0; i < n; i++) ring[i] = rnd() * 2 - 1; let k = 0; add(music, t0, t => { if (t > 2.2) return null; const a = ring[k % n], b = ring[(k + 1) % n]; ring[k % n] = 0.497 * (a + b); k++; return g * a * Math.min(1, t / 0.002) }) }
const hz = m => 440 * 2 ** ((m - 69) / 12)
const CH = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]
for (let bar = 0; bar * 4 * beat < DURATION - 1; bar++) {
  const c = CH[bar % 4], t = bar * 4 * beat
  pluck(t, hz(c[0] - 12), 0.12)
  for (let k = 0; k < 8; k++) pluck(t + k * beat / 2, hz(c[[0, 1, 2, 1][k % 4]] + 12 * (k % 4 === 2 ? 1 : 0)), 0.05)
}
const speaking = t => LINES.some(l => t > l.start - 0.15 && t < l.end + 0.2)
for (let i = 0; i < N; i++) { const t = i / SR; music[i] *= (speaking(t) ? 0.45 : 1) * Math.min(1, t / 0.8) * Math.min(1, (DURATION - t) / 1.2) }

// ---- write
const wav = (path, b) => {
  let peak = 0; for (const x of b) peak = Math.max(peak, Math.abs(x)); const g = peak > 0.95 ? 0.95 / peak : 1
  const out = Buffer.alloc(44 + N * 2)
  out.write('RIFF', 0); out.writeUInt32LE(36 + N * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22)
  out.writeUInt32LE(SR, 24); out.writeUInt32LE(SR * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(N * 2, 40)
  for (let i = 0; i < N; i++) out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(b[i] * g * 32767))), 44 + i * 2)
  fs.mkdirSync('assets/audio', { recursive: true }); fs.writeFileSync(path, out); console.log('wrote', path, (out.length / 1e6).toFixed(1), 'MB')
}
wav('assets/audio/voice.wav', voice); wav('assets/audio/sfx.wav', sfx); wav('assets/audio/music.wav', music)
