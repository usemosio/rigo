import * as T from 'three'
import {gsap} from 'gsap'
import {mascot} from '@usemosio/rigo'
import {scene,importAlignment,domTargets,visualDiagnostics} from '@usemosio/rigo/scene'
import {createActor,addToTimeline} from '@usemosio/rigo/three'
import {lines} from '../narration/voice.ts'
const stage=document.querySelector('main')!,canvas=document.querySelector('canvas')!
const layout=domTargets(stage),desk=layout.target('#desk svg'),last=layout.target('#last b')
const script=scene({character:mascot({id:'Naya',hair:'bun',outfit:'hoodie',color:'#e94739',skin:'#ffd3aa',personality:'energetic'}),duration:15,fps:24,seed:24,motionStyle:'cartoon',
 speech:importAlignment(lines),acting:{style:'cartoon',auto:false,protectFace:true,timing:'smooth',
 cues:[{at:0,pose:'presentBoth'},{at:1.65,pose:'idle'},{at:2.57,pose:'explain'},{at:4.12,pose:'idle'},{at:5.28,pose:'revealLeft'},{at:6.78,pose:'idle'},{at:8.04,pose:'idea'},{at:9.6,pose:'proud'},{at:10.91,pose:'inviteLeft'},{at:13.24,pose:'presentBoth'}],
 direction:[{start:0,end:1.85,expression:'relieved'},{start:2.2,end:4.7,expression:'uneasy',look:[1,1.5,0]},{start:5.1,end:6.92,expression:'curious',look:desk},{start:7,end:8.15,look:[.35,.1,0]},{start:8.13,end:9.2,expression:'startled'},{start:9.2,end:11,expression:'relieved'},{start:11,end:12.52,expression:'assured',look:last},{start:12.6,end:15,expression:'relieved'}],
 screenPoints:[{start:5.17,end:6.93,hand:'L',target:desk},{start:11.12,end:13,hand:'L',target:last}]}})
const world=new T.Scene(),cam=new T.OrthographicCamera(-640,640,360,-360,.1,4000)
cam.position.z=1500
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
renderer.setSize(1280,720)
const hero=createActor(script,{blobShadows:false})
world.add(hero.object)
const key=new T.Group()
function part(geometry:T.BufferGeometry,x:number,y:number,color:number,z=0){
 const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color,metalness:.23,roughness:.38}))
 mesh.position.set(x,y,z);key.add(mesh)
}
part(new T.TorusGeometry(37,14,16,64),0,40,0xffb328)
part(new T.BoxGeometry(25,103,19),0,-46,0xffb328)
for(const y of [-57,-88])part(new T.BoxGeometry(35,18,18),15,y,0xffb328)
const lamp=new T.DirectionalLight(0xffffff,3.1);lamp.position.set(-2,4,5)
world.add(key,lamp,new T.AmbientLight(0xffffff,1.5))
const tl=gsap.timeline({paused:true}),track=gsap.timeline({paused:true})
addToTimeline(track,hero,{duration:15})
const rig={angle:0,scale:340,y:628,k:0,x:361,ky:426,spin:1}
tl.from('#disc',{scale:.5,duration:.74,ease:'back.out'},0)
tl.to('#progress',{scaleX:1,duration:15,ease:'none',startAt:{scaleX:0}},0)
for(const [i,id] of ['hi','lost','desk','found','last'].entries()){
 const at=[0,2,4.94,7.93,10.78][i]
 tl.fromTo('#'+id,{autoAlpha:0,y:88,rotation:4},{autoAlpha:1,y:0,rotation:0,duration:.45,ease:'back.out(1.35)'},at)
 if(i<4)tl.to('#'+id,{autoAlpha:0,y:-83,duration:.27},[1.72,4.59,7.61,10.48][i])
 tl.to(stage,{backgroundColor:['#ffca46','#ff9680','#a79bf5','#6fe2c1','#ffca46'][i],duration:.36},at)
}
tl.to(rig,{angle:Math.PI*.45,duration:.65},3.55)
tl.to(rig,{angle:Math.PI*2,duration:1.25,ease:'power1.inOut'},4.2)
tl.to(rig,{scale:435,y:780,duration:.52},7.38)
tl.to(rig,{x:700,ky:415,k:1,spin:6.75,duration:.78,ease:'back.out(1.22)'},8.46)
tl.to(rig,{ky:397,spin:5.92,duration:.87},9.44)
tl.to(rig,{k:0,ky:590,duration:.32},10.48)
tl.to(rig,{scale:340,y:628,duration:.48},10.62)
tl.to('#ground',{opacity:0,duration:.2},7.35).to('#ground',{opacity:1,duration:.25},10.93)
const audit=visualDiagnostics(canvas)
function draw(t:number){
 tl.time(t,true)
 layout.update({width:1280,height:720,origin:[278,rig.y],pixelsPerUnit:rig.scale})
 track.time(t,true)
 hero.object.position.set(-362,360-rig.y,0);hero.object.scale.setScalar(rig.scale);hero.object.rotation.y=rig.angle
 key.position.set(rig.x-640,360-rig.ky,300);key.rotation.set(.14,rig.spin,-.63);key.scale.setScalar(rig.k);key.visible=rig.k>.001
 renderer.render(world,cam)
}
Object.assign(window,{draw,inspect:(t:number)=>audit(t,Array.from(stage.querySelectorAll('section:not(#found),#tag,#surprise,#pocket,#desk svg')))})
const a=document.querySelector('audio')!,btn=document.querySelector('button')!
function fit(){const s=innerWidth/1280;stage.style.transform='scale('+s+')';stage.style.marginBottom=(s-1)*720+'px'}
function tick(){draw(a.currentTime);if(!a.paused)requestAnimationFrame(tick)}
btn.onclick=()=>a.paused?a.play():a.pause()
a.onplay=()=>{btn.textContent='Jeda';tick()};a.onpause=()=>btn.textContent='Putar dengan suara'
window.onresize=fit;fit();draw(0)
