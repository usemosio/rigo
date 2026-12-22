import {Vector3,Quaternion} from 'three'
import {evaluateWorld} from '@usemosio/rigo/scene'
import {drawSticktoon,sticktoonCostume} from '../../src/figure/sticktoon.ts'
import type {FigureSpec} from '../../src/author/figure.ts'
import {direct,cast,lines,sizes,names,angles} from './story.ts'
const canvas=document.querySelector('canvas')!
canvas.width=1440;canvas.height=900
const c=canvas.getContext('2d')!,ink='#19192e'
const colors=['#ffc46f','#f7bcd3','#98e2ca','#bab6ff','#a6dafa','#e2e987']
const select=(id:string)=>document.querySelector<HTMLSelectElement>('#'+id)!
const cache=new Map<number,ReturnType<typeof evaluateWorld>>()
const V=(a:readonly number[])=>new Vector3(...a)
function label(s:string,x:number,y:number,n:number,color=ink){
 c.fillStyle=color;c.font='bold '+n+'px Arial';c.fillText(s,x,y)
}
function renderAt(t:number){
 c.fillStyle=ink;c.fillRect(0,0,1440,900)
 label('RIGO',27,46,33,'white');label('06   /   PAKET TERAKHIR',144,44,19,'#d9f681')
 const phase=t<2.5?'EKSPRESI':t<5.85?'JALAN':t<7?'REAKSI':t<10.7?'LARI':t<12.7?'ANGKAT':'TAHAN'
 c.textAlign='center';label(phase,720,46,24,'#d9f681');c.textAlign='left'
 label('SATU NASKAH    /    EMPAT SUDUT',1032,45,20,'white')
 const ease=(a:number,b:number)=>{const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
 for(let i=0;i<6;i++){
  const j=select('size').selectedIndex-1<0?i%3:select('size').selectedIndex-1
  const k=select('angle').selectedIndex-1
  const shot=k>=0?k:t<2.6?0:t<5.7?2:t<7?1:t<8.38?3:t<10.68?2:[0,1,2,3,2,0][i]
  const key=i*3+j
  if(!cache.has(key))cache.set(key,evaluateWorld(direct(i,j)))
  const ev=cache.get(key)!,hero=ev.actors.hero,d=hero.rig.dims
  const frame=ev.sampleAt(t),a=frame.actors.hero,b=frame.props.parcel
  const fig=hero.recipe.style.figure as FigureSpec
  const pel=V(a.world.pelvis.p),q=new Quaternion(...b.q)
  const [w,h,l]=sizes[j],box=V(b.p)
  const theta=angles[shot]+(t>=10.68?.68:t>=2.6&&t<5.7||t>=7?Math.PI/2:0)
  const right=new Vector3(Math.cos(theta),0,-Math.sin(theta)),view=new Vector3(-Math.sin(theta),0,-Math.cos(theta))
  const depth=(v:Vector3)=>v.clone().sub(pel).dot(view)
  const close=1-ease(1.75,2.5)
  const p=166+141*close
  const center=260+(shot===2?-46:0)+(shot===1?-22:0)
  const floor=340+(164+a.sockets['head.center'][1]*p-340)*close
  const P=(v:Vector3)=>({x:center+v.clone().sub(pel).dot(right)*p,y:floor-v.y*p})
  c.save();c.translate(480*(i%3),70+380*Math.floor(i/3));c.beginPath();c.rect(2,2,476,376);c.clip()
  c.fillStyle=colors[i];c.fillRect(0,0,480,380)
  c.fillStyle='#ffffff38';c.beginPath();c.arc(247,182,154,0,Math.PI*2);c.fill()
  c.fillStyle='#1d1c3029';c.fillRect(0,floor,480,2)
  for(let x=0;x<520;x+=26)c.fillRect(x-(pel.dot(right)*p)%26,floor,2,7)
  c.beginPath();c.ellipse(center,floor+2,60,8,0,0,2*Math.PI);c.fill()
  const local=(x:number,y:number,z:number)=>P(new Vector3(x,y,z).applyQuaternion(q).add(box))
  const face=(axis:number,sign:number,fill:string)=>{
   const pt=(u:number,v:number)=>axis===0?local(sign*w/2,v*h,u*l):local(u*w,v*h,sign*l/2)
   const poly=(left:number,end:number,low:number,high:number,color:string)=>{
    c.fillStyle=color;c.beginPath()
    for(const [u,v] of [[left,low],[end,low],[end,high],[left,high]]){
     const r=pt(u,v);c.lineTo(r.x,r.y)
    }
    c.closePath();c.fill()
   }
   poly(-.5,.5,-.5,.5,fill);poly(-.085,.085,-.5,.5,'#f6c888');poly(-.5,.5,.16,.23,'#f6c888')
  }
  const parcel=()=>{
   const v=view.clone().applyQuaternion(q.clone().invert())
   if(Math.abs(v.x)>.001)face(0,-Math.sign(v.x),'#a65b29')
   if(Math.abs(v.z)>.001)face(2,-Math.sign(v.z),'#d68a3f')
  }
  const holding=t>=11.98
  const layers=box.distanceTo(pel)>2.1?[]:[{z:depth(box)>0?2000:depth(box),draw:parcel}]
  if(holding)for(const side of ['L','R']){
   const wrist=V(a.world['wrist.'+side].p),elbow=V(a.world['elbow.'+side].p)
   const hand=wrist.clone().addScaledVector(wrist.clone().sub(elbow).normalize(),d.gripDistance*.55)
   if(depth(hand)<=depth(box)+.005&&depth(box)<0)layers.push({z:depth(box)-.01,draw:()=>{
    const {x,y}=P(hand);c.fillStyle='#151515';c.beginPath();c.arc(x,y,.0225*d.height/.85*p,0,Math.PI*2);c.fill()
   }})
  }
  drawSticktoon({g:c,fig,costume:sticktoonCostume(fig.parts,fig),world:a.world,face:a.pose.face,dims:d,P,scale:()=>p,depth,right,view,t,layers,holding})
  label(cast[i].id,19,38,24);label(names[shot],19,65,17)
  label(['S','M','L'][j]+'  ·  '+Math.round(w*100)+' cm',19,91,16)
  c.restore()
 }
 c.textAlign='center';label(lines.find(l=>t>=l.start-.2&&t<l.end+.38)?.text??'',720,875,31,'white');c.textAlign='left'
 c.fillStyle='#dbef85';c.fillRect(0,894,1440*t/15,6)
}
Object.assign(window,{renderAt})
renderAt(0)
