// ffmpeg / ffprobe helpers. Binaries come from PATH, or FFMPEG_PATH / FFPROBE_PATH.
import { spawn, spawnSync } from 'node:child_process'

export const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg'
export const FFPROBE = process.env.FFPROBE_PATH || 'ffprobe'
export const hasBinary = (bin: string) => { const r = spawnSync(bin, ['-version'], { encoding: 'utf8' }); return r.status === 0 ? (r.stdout.split('\n')[0] ?? 'ok') : null }
export function run(bin: string, args: string[]): { status: number; stdout: string; stderr: string } {
  const r = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 1 << 28 })
  if (r.error) throw new Error(`${bin} could not start (${(r.error as Error).message}). Install ffmpeg or set FFMPEG_PATH/FFPROBE_PATH.`)
  return { status: r.status ?? 1, stdout: r.stdout, stderr: r.stderr }
}
/** Spawn an x264 encoder reading PNG frames from stdin. */
/** Encoder settings (recorded in render provenance: changing them makes earlier renders stale). */
export const ENCODER = { codec: 'libx264', preset: 'medium', crf: 17, pixFmt: 'yuv420p' } as const
export function encoder(out: string, fps: number) {
  return spawn(FFMPEG, ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', '-c:v', ENCODER.codec, '-preset', ENCODER.preset, '-crf', String(ENCODER.crf), '-pix_fmt', ENCODER.pixFmt, '-movflags', '+faststart', '-r', String(fps), out], { stdio: ['pipe', 'inherit', 'inherit'] })
}
/** Decode every frame as small grayscale rawvideo. */
export function decodeGray(file: string, w = 96, h = 96): Uint8Array[] {
  const r = spawnSync(FFMPEG, ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 })
  if (r.status !== 0) throw new Error(`decode failed: ${String(r.stderr).slice(0, 300)}`)
  const buf = r.stdout as Buffer, n = w * h, out: Uint8Array[] = []
  for (let i = 0; i + n <= buf.length; i += n) out.push(new Uint8Array(buf.buffer, buf.byteOffset + i, n))
  return out
}
