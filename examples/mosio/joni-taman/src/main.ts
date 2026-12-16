// Draws Joni into #rigo, under Mosio's frame-ready barrier, following window.__mosio.onSeek.
import { mountMosio } from '@usemosio/rigo/player'
import joni from './joni.scene.ts'
const canvas = document.getElementById('rigo') as HTMLCanvasElement
mountMosio(canvas, joni, { width: canvas.width, height: canvas.height, background: 'transparent' })
