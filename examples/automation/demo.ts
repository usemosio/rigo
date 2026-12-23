import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {gsap} from 'gsap'
import {createActor,addToTimeline,pinProp} from '@usemosio/rigo/three'
import {domTargets} from '@usemosio/rigo/scene'
import {direct} from './story.ts'

const stage=document.querySelector('main')!,audio=document.querySelector('audio')!
const host=location.search.includes('host')
function layout(){
 const k=innerWidth/1280
 stage.style.transform='scale('+k+')'
 stage.style.marginBottom=(k-1)*720+'px'
}
layout();window.onresize=layout
document.querySelector('#awning')!.innerHTML='<i></i>'.repeat(15)
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas')!,alpha:true,antialias:true,preserveDrawingBuffer:true})
renderer.setSize(1280,720)
const scene=new T.Scene(),camera=new T.OrthographicCamera(-640,640,360,-360,.1,5000)
camera.position.z=1500
const targets=domTargets(stage)
const dani=createActor(direct(targets.target),{blobShadows:false})
scene.add(dani.object,new T.AmbientLight(0xffffff,2))
const sun=new T.DirectionalLight(0xffedd5,2.1);sun.position.set(3,4,6);scene.add(sun)
const phone=new T.Group()
const slab=new T.Mesh(new RoundedBoxGeometry(44,78,8,5,6),new T.MeshStandardMaterial({color:0x172a39}))
const lens=new T.Mesh(new T.CircleGeometry(5,24),new T.MeshBasicMaterial({color:0x82c8cf}))
lens.position.set(-11,26,4.2)
const badge=new T.Mesh(new T.CircleGeometry(6,24),new T.MeshBasicMaterial({color:0xcaff72}))
badge.position.z=4.2;phone.add(slab,lens,badge);scene.add(phone)
const rig={x:317,y:623,scale:336,phone:1,tilt:.18}
const tl=gsap.timeline({paused:true})
const performanceTrack=gsap.timeline({paused:true})
addToTimeline(performanceTrack,dani,{duration:20})
function enter(target:string,t:number,y=55,d=.46){
 tl.from(target,{y,opacity:0,duration:d,ease:'power3.out',stagger:.102},t)
}
function pop(selector:string,t:number){
 tl.from(selector,{scale:.23,opacity:0,duration:.4,ease:'back.out(1.8)'},t)
}
enter('#awning i',0,-80,.4)
enter('#open div:not(.under)',.08)
enter('.under',1.52,40)
tl.from('#sun',{scale:.7,duration:2.5,ease:'power2.out'},0)
tl.from('#storm',{clipPath:'circle(0% at 74% 40%)',duration:.53,ease:'power3.inOut'},2.55)

enter('#count',2.96)
;['#m1','#m2','#m3','#p1','#p2','#p3'].forEach((s,i)=>pop(s,[3.4,4.21,5.08,2.75,5.61,6.01][i]))
tl.to(rig,{x:300,scale:362,duration:.66},2.65)
tl.to(rig,{tilt:-.23,duration:.1,yoyo:true,repeat:5},5.5)
tl.from('#problem',{xPercent:101,duration:.41,ease:'power3.inOut'},6.4)
enter('#question div:nth-child(-n+2)',6.66)
pop('#question .accent',7.98);enter('#sell',8.31)
tl.to(rig,{x:286,scale:477,y:829,duration:.65,ease:'power2.inOut'},6.43)
tl.to(rig,{scale:500,y:858,duration:.55},8.05)
tl.fromTo('#wipe',{x:-1750},{x:1350,duration:.98,ease:'power2.inOut'},9.52)
tl.fromTo('#green',{autoAlpha:0},{autoAlpha:1,duration:.01},9.95)
tl.set(rig,{x:281,y:637,scale:344,phone:0},9.99)
enter('#solution div',10.04,84,.53)
tl.from('#ring',{scale:.45,duration:.9,ease:'back.out(1.5)'},10.02)
tl.to('#solution',{y:-125,opacity:0,duration:.37,ease:'power2.in'},12.65)
tl.from('#chat',{y:700,rotation:7,duration:.62,ease:'power4.out'},12.92)
pop('#ask',13.48);pop('#typing',14.01)
tl.to('#typing i',{y:-10,yoyo:true,repeat:2,duration:.16,stagger:.085},14.15)
tl.to('#typing',{opacity:0,duration:.08},14.8);pop('#reply',14.86);enter('#auto',15.29,17)
tl.from('#endbg',{yPercent:101,duration:.51,ease:'power3.inOut'},16.27)
tl.to(rig,{x:288,scale:337,y:624,duration:.43},16.4)
enter('#end div:not(.cta)',16.66,60,.56)
pop('.cta',18.4)
tl.to('.cta',{scale:1.045,yoyo:true,repeat:1,duration:.24},19.21)
const placePhone=pinProp(dani,'grip.R',phone,{anchor:[0,-25,0],worldZ:220})
const shadow=new T.Mesh(new T.CircleGeometry(1,64),new T.MeshBasicMaterial({color:0x15241d,transparent:true,opacity:.16,depthWrite:false}))
shadow.scale.set(118,13,1);scene.add(shadow)
function renderAt(t:number){
 tl.time(Math.min(20,Math.max(0,t)),true)
 targets.update({width:1280,height:720,origin:[rig.x,rig.y],pixelsPerUnit:rig.scale})
 const time=Math.min(20,Math.max(0,t))
 if(performanceTrack.time()===time)dani.evaluate(time)
 else performanceTrack.time(time,true)
 dani.object.scale.setScalar(rig.scale)
 dani.object.position.set(rig.x-640,360-rig.y,0)
 dani.socket('sole.L',shadow.position)
 const other=dani.socket('sole.R')
 shadow.position.set((shadow.position.x+other.x)/2,360-rig.y,-210)
 phone.rotation.set(.12,-.28,rig.tilt);phone.scale.setScalar(rig.phone*rig.scale/336)
 phone.visible=rig.phone>0
 if(phone.visible)placePhone()
 renderer.render(scene,camera)
}
const btn=document.querySelector('button')!,slider=document.querySelector('input')!,out=document.querySelector('output')!
function seek(t:number){renderAt(t);slider.value=String(Math.round(t*100));out.textContent=t.toFixed(2)+' s'}
function tick(){if(!audio.paused){seek(audio.currentTime);requestAnimationFrame(tick)}}
btn.onclick=()=>audio.paused?audio.play():audio.pause()
audio.onplay=()=>{btn.textContent='Jeda';tick()}
audio.onpause=()=>{btn.textContent='Putar + suara';seek(audio.currentTime)}
slider.oninput=()=>{audio.pause();audio.currentTime=Number(slider.value)/100;seek(audio.currentTime)}
if(host)document.querySelector('footer')!.style.display='none'
Object.assign(window,{renderAt})
seek(0)
