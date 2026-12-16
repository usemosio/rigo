// Builds the benchmark's voice track and phoneme timing from the bundled Pak Arif dialogue (no new synthesis):
// each clip of speech.wav is placed at its new time; phonemes inside a clip move by the same offset.
// Usage: node examples/handling/pak-arif-benchmark/make-audio.ts
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const scene = JSON.parse(fs.readFileSync(path.join(here, 'scene.json'), 'utf8'))
const { source, phones: phonesFile, clips } = scene.audio as { source: string; phones: string; clips: { from: number; to: number; at: number }[] }
const dur = scene.frames / scene.fps
const parts = clips.map((c, i) => `[0:a]atrim=${c.from}:${c.to},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=${(c.to - c.from - 0.03).toFixed(3)}:d=0.03,adelay=${Math.round(c.at * 1000)}[c${i}]`)
const mix = `${clips.map((_, i) => `[c${i}]`).join('')}amix=inputs=${clips.length}:normalize=0:duration=longest,apad=whole_dur=${dur}[out]`
const out = path.join(here, 'assets/benchmark.wav')
const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(here, source), '-filter_complex', [...parts, mix].join(';'), '-map', '[out]', '-ar', '22050', '-ac', '1', '-c:a', 'pcm_s16le', out], { stdio: 'inherit' })
if (r.status !== 0) process.exit(1)
const phones = JSON.parse(fs.readFileSync(path.join(here, phonesFile), 'utf8')) as [number, number, string][]
const moved: [number, number, string][] = []
for (const c of clips) for (const [a, b, p] of phones) if (a >= c.from - 1e-6 && b <= c.to + 1e-6) moved.push([+(a - c.from + c.at).toFixed(5), +(b - c.from + c.at).toFixed(5), p])
fs.writeFileSync(path.join(here, 'assets/benchmark-phones.json'), JSON.stringify(moved))
console.log('wrote', path.relative(process.cwd(), out), moved.length, 'phonemes')
