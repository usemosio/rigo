import * as T from 'three'
import {createCast} from '@usemosio/rigo/three'
import {screenTarget} from '@usemosio/rigo/scene'
import {direct,runners,lines,view,data} from './story.ts'
const {origin:[x,y],pixelsPerUnit:p}=view
const camera=new T.OrthographicCamera(-x/p,(480-x)/p,y/p,(y-810)/p,.1,30)
camera.position.z=8
const root=document.querySelector('main')!
const stages=runners.map((character,i)=>{
 const panel=document.createElement('section')
 panel.innerHTML='<b>0'+(i+1)+'　/　'+character.id.toUpperCase()+'</b><div class="chart">'+data.map(([name,v])=>'<div class="column"><div class="bar" style="height:'+v*3+'px"><strong>'+v+'</strong></div><small>'+name+'</small></div>').join('')+'</div><div class="shadow"></div>'
 root.append(panel)
 const bars=Array.from(panel.querySelectorAll<HTMLElement>('.bar'))
 const targets=bars.map(bar=>screenTarget(bar.getBoundingClientRect(),panel.getBoundingClientRect(),view,[.5,0]))
 const guide=document.createElement('div')
 guide.style.cssText='position:absolute;border-top:3px dashed #212035;transform-origin:left center;pointer-events:none'
 panel.append(guide)
 const cast=createCast(direct(character,targets)),world=new T.Scene()
 const gl=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:true})
 gl.setSize(480,810);panel.append(gl.domElement)
 world.add(cast.object,new T.AmbientLight(0xffffff,1.7))
 const light=new T.DirectionalLight(0xfff4df,2.2);light.position.set(4,6,3);world.add(light)
 const shadow=panel.querySelector<HTMLElement>('.shadow')!
 return (t:number)=>{
 const a=cast.evaluate(t).actors.hero
 shadow.style.left=(x+p*a.world.pelvis.p[0]-68)+'px'
 bars.forEach((bar,j)=>{
  const u=Math.min(1,Math.max(0,(t-[1.58,5.42,8.58][j])/.72))
  const active=t>=[2,5.7,8.9][j]&&t<[5.7,8.9,12][j]||t>=12&&j!==1
  bar.style.transform='scaleY('+(1-(1-u)**3)+')'
  bar.style.background=active?'#212035':'#ffffff9c';bar.style.color=active?'white':'#212035'
 })
 const z=1-.24*Math.max(0,-a.world.pelvis.p[2])/3.65
 gl.domElement.style.transformOrigin=x+'px '+y+'px'
 gl.domElement.style.transform='scale('+z+')'
 const j=t<5.6?0:t<8.75?1:2
 const wrist=a.world['wrist.L'].p
 const dx=p*(targets[j][0]-z*wrist[0]),dy=p*(z*wrist[1]-targets[j][1])
 const amount=Math.min(1,Math.max(0,Math.min(t-[2.58,6.24,9.44][j],[5.18,8.25,11.64][j]-t)*5))
 guide.style.opacity=String(amount*.75)
 guide.style.left=(x+p*z*wrist[0])+'px'
 guide.style.top=(y-p*z*wrist[1])+'px'
 guide.style.width=(Math.hypot(dx,dy)*amount)+'px'
 guide.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
 gl.render(world,camera)
 }
})
const caption=document.querySelector('aside')!,counter=document.querySelector('em')!
function renderAt(t:number){
 for(const draw of stages)draw(t)
 const line=lines.find(l=>t>=l.start-.17&&t<l.end+.33)
 caption.textContent=t>14.04?'40  →  80 pesanan':line?.text??''
 counter.textContent=t<12?'MINGGU INI':'↑ 100%'
}
Object.assign(window,{renderAt})
renderAt(0)
