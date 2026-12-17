import { mountLumo } from '../../examples/three/custom-character.ts'
const canvas = document.createElement('canvas'); canvas.width = 960; canvas.height = 540; document.body.append(canvas)
const app = mountLumo(canvas)
;(window as unknown as { shot(t: number): string }).shot = (t: number) => { app.renderAt(t); return canvas.toDataURL('image/png') }
