// The Rigo layer of the Mosio scene: Bu Sri on a transparent canvas, under Mosio's frame-ready barrier.
import { mountMosio } from '@usemosio/rigo/player'
import busri from '../scene.ts'
const canvas = document.getElementById('rigo') as HTMLCanvasElement
mountMosio(canvas, busri, { width: canvas.width, height: canvas.height, background: 'transparent' })
