import * as T from 'three'
import {createCast} from '@usemosio/rigo/three'
import {direct,cast,lines} from './story.ts'
const blind=location.search.includes('blind')
const W=1440,H=900,p=172
const camera=new T.OrthographicCamera(0,W/p,0,-H/p,.1,30)
camera.position.z=7
const gl=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:true})
gl.setSize(W,H);gl.autoClear=false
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
 return {actor,g,x,y}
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
 const phase=t<2.5?'EKSPRESI':t<5.85?'JALAN':t<7?'REAKSI':t<10.7?'LARI':t<12.7?'ANGKAT':'TAHAN'
 c.textAlign='center';text(phase,720,46,24,'#dbef85');c.textAlign='left'
 const smooth=(a:number,b:number)=>{const u=Math.min(1,Math.max(0,(t-a)/(b-a)));return u*u*(3-2*u)}
 const close=1-smooth(1.95,2.65)
 gl.setScissorTest(false);gl.clear();gl.setScissorTest(true)
 for(const a of actors)a.g.visible=false
 const grips:number[][]=[]
 actors.forEach(({actor,g,x,y},i)=>{
  const a=actor.evaluate(t).actors.hero
  const px=a.world.pelvis.p[0],h=a.sockets['head.center'][1]
  const z=1+1.21*close+.08*smooth(12.55,13.3)
  const center=271-54*smooth(2.6,3.7)+39*smooth(4.6,5.7)-47*smooth(6.85,7.8)+15*smooth(10.1,11.15)

  const offset=px*smooth(2.62,3.5)*(1-smooth(10.4,11.1))+7.35*smooth(10.4,11.1)
  const floor=344+(159+h*p*z-344)*close
  if(t>=11.96){
   const wrist=a.world['wrist.R'].p,elbow=a.world['elbow.R'].p
   const dx=wrist[0]-elbow[0],dy=wrist[1]-elbow[1]
   const k=.021/Math.hypot(dx,dy,wrist[2]-elbow[2])
   grips.push([x+center+(wrist[0]+k*dx-offset)*p*z,y+floor-(wrist[1]+k*dy)*p*z])
  }
  g.visible=true;g.scale.setScalar(z)
  g.position.set((x+center)/p-offset*z,-(y+floor)/p,0)
  gl.setScissor(x+2,H-y-378,476,376);gl.render(world,camera);g.visible=false
  c.fillStyle=blind?'#f6dfb1':colors[i];c.fillRect(x+2,y+2,476,376)
  c.fillStyle='#ffffff35';c.beginPath();c.arc(x+271,y+198,154,0,Math.PI*2);c.fill()
  if(close<.04){
   c.fillStyle='#1d1c3026';c.fillRect(x+2,y+344,476,2)
   for(let j=0;j<20;j++)c.fillRect(x+6+((j*24-offset*p%24+24)%480),y+346,2,6)
   c.beginPath();c.ellipse(x+center+(px-offset)*p*z,y+345,62,8,0,0,Math.PI*2);c.fill()
  }
  text('0'+(i+1),x+24,y+43,21)
  if(!blind){text(cast[i].id,x+24,y+83,32);text(labels[i],x+24,y+111,19)}
 })
 c.drawImage(gl.domElement,0,0)
 // Composite the near hand over the parcel when the flat card is behind the 3D prop.
 for(const [x,y] of grips){
  c.fillStyle='#191725';c.beginPath();c.arc(x,y,6.2,0,Math.PI*2);c.fill()
 }
 const line=lines.find(l=>t>=l.start-.2&&t<l.end+.38)
 c.textAlign='center';text(line?.text??'',720,875,31,'white');c.textAlign='left'
 c.fillStyle='#dbef85';c.fillRect(0,H-6,W*t/15,6)
}
Object.assign(window,{renderAt})
renderAt(0)
