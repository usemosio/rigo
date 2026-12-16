// Draws Joni into #rigo with the scene's shared 3D camera, under Mosio's frame-ready barrier.
import { mountMosio } from '@usemosio/rigo/player'
import joni from './joni.scene.ts'
import { cameraAt } from '../shared/camera.js'
const canvas = document.getElementById('rigo') as HTMLCanvasElement
mountMosio(canvas, joni, { width: canvas.width, height: canvas.height, background: 'transparent', camera: cameraAt })
