import * as T from 'three'
import {createCast} from '@usemosio/rigo/three'
import {direct,runners,lines,plan} from './story.ts'
const W=1200,H=720,px=226,ground=570
const camera=new T.OrthographicCamera(-200/px,200/px,ground/px,(ground-H)/px,.1,30)
camera.position.z=7
const gl=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:true})
gl.setSize(400,H)
const stages=runners.map(hero=>{
 const cast=createCast(direct(hero)),world=new T.Scene()
 world.add(cast.object)
 const light=new T.DirectionalLight(0xfff4df,2.2);light.position.set(4,6,3);world.add(light,new T.AmbientLight(0xffffff,1.7))
 return {cast,world}
})
const out=document.querySelector('canvas')!
out.width=W;out.height=H
const c=out.getContext('2d')!
const ink='#191825',colors=['#ffc35a','#8edfd1','#b8b4ff']
function label(s:string,x:number,y:number,size:number,color=ink,bold=700){
 c.fillStyle=color;c.font=bold+' '+size+'px Arial,sans-serif';c.fillText(s,x,y)
}
const beats=lines.map(l=>l.start)
export function renderAt(time:number){
 const t=Math.min(time,14.999), k=Math.max(0,plan.filter(p=>p.at<=t).length-1)
 c.fillStyle=ink;c.fillRect(0,0,W,H)
 label('RIGO',26,48,30,'white',900);label('AUTO GESTURE',129,47,17,'#b9b6cd')
 c.textAlign='center';label(lines[k].text,600,49,30,'white');c.textAlign='left'
 label('0'+(k+1)+'   /   '+plan[k].pose.toUpperCase(),952,48,21,'#cfff70')
 stages.forEach(({cast,world},i)=>{
  const frame=cast.evaluate(t)
  const x=frame.actors.hero.world.pelvis.p[0]
  const pan=0
  camera.position.x=pan
  const screen=(v:number)=>200+(v-pan)*px
  c.save();c.translate(400*i,0);c.beginPath();c.rect(2,76,396,528);c.clip()
  c.fillStyle=colors[i];c.fillRect(0,76,400,528)
  c.fillStyle='#ffffff36';c.beginPath();c.arc(200,355,179,0,Math.PI*2);c.fill()
  c.fillStyle=ink;c.fillRect(0,ground,400,3)
  for(let j=-18;j<12;j++)c.fillRect(screen(j*.32),ground,2,10)
  c.fillStyle='#15172a27';c.beginPath();c.ellipse(screen(x),ground,77,10,0,0,Math.PI*2);c.fill()
  gl.render(world,camera);c.drawImage(gl.domElement,0,0);c.restore()
  label(['ADI','LUNA','RIO'][i],400*i+24,654,26,colors[i])
  label(['Pelari   /   1,50 m','Ilmuwan   /   1,28 m','Detektif   /   1,78 m'][i],400*i+24,685,19,'white',400)
 })
 c.fillStyle='#cfff70';c.fillRect(0,710,W*t/15,10)
 for(const b of beats){c.fillStyle=ink;c.fillRect(b*80,710,3,10)}
}
Object.assign(window,{renderAt})
renderAt(0)
