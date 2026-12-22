import * as T from 'three'
import {createCast} from '@usemosio/rigo/three'
import {direct,cast,lines} from './story.ts'
const blind=location.search.includes('blind')
const W=1440,H=900,p=172
const camera=new T.OrthographicCamera(0,W/p,0,-H/p,.1,30)
camera.position.z=7
const gl=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:true})
gl.setSize(W,H)
const world=new T.Scene()
world.add(new T.AmbientLight(0xffffff,1.7))
const sun=new T.DirectionalLight(0xfff4df,2.2);sun.position.set(4,6,3);world.add(sun)
const colors=['#ffc46f','#f7bcd3','#98e2ca','#bab6ff','#a6dafa','#e2e987']
const labels=['Percaya diri','Pemalu','Energik','Malas','Serius','Ceroboh']
const actors=cast.map((a,i)=>{
 const actor=createCast(direct(a,blind)),g=new T.Group()
 g.add(actor.object);world.add(g)
 const x=(i%3)*480,y=70+Math.floor(i/3)*380
 g.position.set((x+271)/p,-(y+344)/p,0)
 return {actor,x,y}
})
const out=document.querySelector('canvas')!
out.width=W;out.height=H
const c=out.getContext('2d')!,ink='#1d1c30'
function text(s:string,x:number,y:number,size:number,color=ink){
 c.font='bold '+size+'px Arial';c.fillStyle=color;c.fillText(s,x,y)
}
function renderAt(t:number){
 c.fillStyle=ink;c.fillRect(0,0,W,H)
 text('RIGO',26,47,33,'white');text('06   /   '+(blind?'UJI GERAK':'KARAKTER'),140,45,19,'#dbef85')
 text('SATU NASKAH     •     SATU SUARA',1030,45,20,'white')
 actors.forEach(({actor,x,y},i)=>{
  actor.evaluate(t)
  c.fillStyle=blind?'#f6dfb1':colors[i];c.fillRect(x+2,y+2,476,376)
  c.fillStyle='#ffffff35';c.beginPath();c.arc(x+271,y+198,154,0,Math.PI*2);c.fill()
  c.fillStyle='#20203225';c.beginPath();c.ellipse(x+271,y+345,62,8,0,0,Math.PI*2);c.fill()
  text('0'+(i+1),x+24,y+43,21)
  if(!blind){text(cast[i].id,x+24,y+83,32);text(labels[i],x+24,y+111,19)}
 })
 gl.render(world,camera);c.drawImage(gl.domElement,0,0)
 const line=lines.find(l=>t>=l.start-.2&&t<l.end+.38)
 c.textAlign='center';text(line?.text??'',720,875,31,'white');c.textAlign='left'
 c.fillStyle='#dbef85';c.fillRect(0,H-6,W*t/15,6)
}
Object.assign(window,{renderAt})
renderAt(0)
