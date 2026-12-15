// Key test (evaluator half): with the grandpa modules made unloadable, stickman still walks, waves and reacts in a fresh process.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

test('fresh process with grandpa blocked: stickman walks, waves and reacts', () => {
  const r = spawnSync(process.execPath, ['--import', fileURLToPath(new URL('./support/block-grandpa.mjs', import.meta.url)), fileURLToPath(new URL('./support/stickman-alone.ts', import.meta.url))], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const o = JSON.parse(r.stdout.trim().split('\n').pop()!)
  assert.equal(o.grandpaLoaded, false, 'the block must actually prevent loading grandpa')
  assert.ok(o.waveRaised > 0.1, 'right hand raised for the wave')
  assert.ok(o.walked > 0.3, 'root travelled during the walk')
  assert.ok(o.reactBrow > 0.5 && o.reactMouth > 0.3, 'surprise reads on the face')
})
