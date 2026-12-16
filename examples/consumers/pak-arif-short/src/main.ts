// Browser entry: draws the scene into the composition's canvas and follows the host timeline.
import { createPlayer, connectMosio } from '@usemosio/rigo/player'
import teh from './scene.ts'

const canvas = document.getElementById('rigo') as HTMLCanvasElement
const ready = createPlayer(canvas, teh, { width: canvas.width, height: canvas.height, background: 'transparent' }).then(player => {
  connectMosio(player) // window.__mosio.onSeek(t => player.seek(t))
  return player
})
// Exposed for check.mjs (independent instances and cleanup), not needed by a composition.
Object.assign(window, { __rigo: { ready }, __rigoApi: { createPlayer }, __rigoScene: teh })
