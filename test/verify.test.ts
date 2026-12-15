// M5.3 · verification must catch broken artifacts and accept intentional holds. Synthetic media via ffmpeg (no browser).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { verifyMedia } from '../src/cli/verify.ts'
import { hasBinary, FFMPEG } from '../src/cli/media.ts'

const skip = !hasBinary(FFMPEG) && 'ffmpeg not installed'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rigo-verify-'))
const ff = (args: string[]) => { const r = spawnSync(FFMPEG, ['-v', 'error', '-y', ...args]); if (r.status !== 0) throw new Error(String(r.stderr)) }
const enc = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', '24']
// 48 frames, 64x64, 24 fps. Motion everywhere except an intentional hold at frames 20..29.
const motion = Array.from({ length: 48 }, (_, i) => (i >= 20 && i < 30 ? 0 : 1))
const exp = { frames: 48, fps: 24, width: 64, height: 64, motion, inspect: [] as number[] }
const make = (name: string, src: string, extra: string[] = []) => { const f = path.join(dir, name); ff(['-f', 'lavfi', '-i', src, ...extra, ...enc, f]); return f }

test('a good video with an intentional hold passes', { skip }, () => {
  // Frames 0..19 moving, 20..29 = frame 20 repeated (a hold), 30..47 moving.
  const seq = path.join(dir, 'seq'); fs.mkdirSync(seq, { recursive: true })
  ff(['-f', 'lavfi', '-i', 'testsrc2=size=64x64:rate=24:duration=2', path.join(seq, 'f%03d.png')])
  for (let i = 21; i <= 30; i++) fs.copyFileSync(path.join(seq, 'f021.png'), path.join(seq, `f${String(i).padStart(3, '0')}.png`))
  const good = path.join(dir, 'good2.mp4'); ff(['-framerate', '24', '-i', path.join(seq, 'f%03d.png'), ...enc, good])
  const r = verifyMedia(good, exp)
  assert.equal(r.ok, true, JSON.stringify(r.problems))
})

const expectFail = (name: string, file: string, code: string, e = exp, o = {}) => test(`${name} → ${code}`, { skip }, () => {
  const r = verifyMedia(file, e, o)
  assert.equal(r.ok, false, `${name} should fail`)
  assert.ok(r.problems.some(p => p.code === code), `expected ${code}, got ${r.problems.map(p => p.code).join(',')}`)
})

if (!skip) {
  expectFail('missing file', path.join(dir, 'nope.mp4'), 'MISSING')
  fs.writeFileSync(path.join(dir, 'empty.mp4'), '')
  expectFail('empty file', path.join(dir, 'empty.mp4'), 'EMPTY')
  fs.writeFileSync(path.join(dir, 'junk.mp4'), Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 7919) % 256)))
  expectFail('random bytes', path.join(dir, 'junk.mp4'), 'CORRUPT')
  const ok = make('moving.mp4', 'testsrc2=size=64x64:rate=24:duration=2')
  const truncated = path.join(dir, 'truncated.mp4'); fs.writeFileSync(truncated, fs.readFileSync(ok).subarray(0, Math.floor(fs.statSync(ok).size / 3)))
  expectFail('truncated file', truncated, 'CORRUPT')
  expectFail('wrong resolution', make('res.mp4', 'testsrc2=size=96x64:rate=24:duration=2'), 'RESOLUTION')
  expectFail('too few frames', make('short.mp4', 'testsrc2=size=64x64:rate=24:duration=1.5'), 'FRAME_COUNT')
  expectFail('wrong duration', make('long.mp4', 'testsrc2=size=64x64:rate=24:duration=3'), 'DURATION')
  expectFail('blank video', make('blank.mp4', 'color=c=black:size=64x64:rate=24:duration=2'), 'BLANK')
  // A frozen capture: one image repeated for the whole clip while motion was expected.
  const still = path.join(dir, 'still.png'); ff(['-f', 'lavfi', '-i', 'testsrc2=size=64x64', '-frames:v', '1', still])
  const frozen = path.join(dir, 'frozen.mp4'); ff(['-loop', '1', '-framerate', '24', '-i', still, '-frames:v', '48', ...enc, frozen])
  expectFail('frozen capture', frozen, 'FROZEN')
  // The same frozen file is valid when the evaluator says nothing moves (a deliberate hold shot).
  test('frozen footage passes when the shot is a deliberate hold', () => {
    const r = verifyMedia(frozen, { ...exp, motion: motion.map(() => 0) })
    assert.equal(r.ok, true, JSON.stringify(r.problems))
  })
  // Pixel-space expectations (written by rigo render): ≥ 3 px of on-screen motion means the frame must change.
  expectFail('frozen capture (pixel-space expectation)', frozen, 'FROZEN', { ...exp, motionUnit: 'px', motion: motion.map(m => m * 40) } as never)
  test('sub-pixel or off-screen motion does not demand a changed frame (pixel-space expectation)', () => {
    const r = verifyMedia(frozen, { ...exp, motionUnit: 'px', motion: motion.map(m => m * 1.5) } as never)
    assert.equal(r.ok, true, JSON.stringify(r.problems))
  })
  expectFail('missing reference frames (full mode)', ok, 'REFERENCE_MISSING', { ...exp, inspect: [0, 24], refs: 'no-such-dir' } as never, { requireReferences: true })
  test('reference frames that do not match are rejected (full mode)', () => {
    const refs = path.join(dir, 'refs'); fs.mkdirSync(refs, { recursive: true })
    ff(['-f', 'lavfi', '-i', 'color=c=red:size=64x64', '-frames:v', '1', path.join(refs, 'raw-f000.png')])
    const r = verifyMedia(ok, { ...exp, inspect: [0], refs: 'refs' } as never, { requireReferences: true })
    assert.ok(r.problems.some(p => p.code === 'REFERENCE_MISMATCH'), r.problems.map(p => p.code).join(','))
  })
}
