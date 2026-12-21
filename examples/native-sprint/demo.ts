import * as T from 'three'
import {createCast} from '@usemosio/rigo/three'
import {runners,direct} from './story.ts'
const world=new T.Scene()
const W=1200,H=720,px=219,ground=561
const cam=new T.OrthographicCamera(0,W/px,ground/px,(ground-H)/px,.1,30)
cam.position.z=7
const renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:false})
renderer.setSize(W,H)
const casts=runners.map(hero=>{const a=createCast(direct(hero));world.add(a.object);return a})
const out=document.querySelector('canvas')!
out.width=W;out.height=H
const c=out.getContext('2d')!
const colors=['#ffbf56','#8edac9','#ada7f6']
const names=['ADI','LUNA','RIO'],roles=['Pelari  /  1,50 m','Ilmuwan  /  1,28 m','Detektif  /  1,78 m']
function label(txt:string,x:number,y:number,size:number,weight:number,color='#211e27'){
 c.font=weight+' '+size+'px Arial,sans-serif';c.fillStyle=color;c.fillText(txt,x,y)
}
export function renderAt(time:number,samples=1){
 c.globalAlpha=1;c.fillStyle='#191824';c.fillRect(0,0,W,H)
 label('RIGO',30,48,32,900,'#fffaf2');label('Cartoon Sprint',149,48,29,500,'#fffaf2')
 label('01 PRESET    /    03 KARAKTER',903,46,17,700,'#fffaf2')
 for(let k=0;k<samples;k++){
  const t=2.1+time+((k+.5)/samples-.5)*.768/30
  casts.forEach((cast,i)=>{
   const a=cast.evaluate(t).actors.runner,[x,,z]=a.world.pelvis.p
   const X=400*i
   cast.object.position.set((X+200)/px-x,0,-z)
   c.save();c.beginPath();c.rect(X+2,76,396,530);c.clip()
   c.fillStyle=colors[i];c.fillRect(X,76,400,530)
   c.fillStyle='#ffffff38';c.beginPath();c.arc(X+200,372,174,0,Math.PI*2);c.fill()
   c.fillStyle='#20172b';c.fillRect(X,ground,400,3)
   for(let j=0;j<8;j++)c.fillRect(X+j*68-(x*px%68+68)%68,ground+3,2,12)
   c.fillStyle='#1f172529';c.beginPath();c.ellipse(X+200,ground,77,9,0,0,Math.PI*2);c.fill()
   c.restore()
   if(k===0){label(names[i],X+26,652,31,900,colors[i]);label(roles[i],X+26,688,21,500,'#fffaf2')}
  })
  renderer.render(world,cam)
  if(k===0){mix.clearRect(0,0,W,H);mix.globalCompositeOperation='lighter';mix.globalAlpha=1/samples}
  mix.drawImage(renderer.domElement,0,0)
 }
 c.drawImage(layer,0,0)
}
const layer=document.createElement('canvas');layer.width=W;layer.height=H
const mix=layer.getContext('2d')!
Object.assign(window,{renderAt})
renderAt(0)
