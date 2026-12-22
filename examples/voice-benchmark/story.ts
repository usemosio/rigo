import {lines} from './voice.ts'
import {scene} from '@usemosio/rigo/scene'
import {runners} from '../native-sprint/story.ts'
export {runners}
// Simulation warm-up before the 15-second edit.
export const lead=1.3
export const script = {
  start:{at:[-4.05,0],facing:Math.PI/2},
  walks:[{at:0,to:[0,0],face:0,pace:'sprint'},
    {at:8.86,chain:false,to:[1.12,.55],face:1.1},
    {at:12.65,chain:false,to:[5,1.4]}],
  actions:[
    {gesture:'point',hand:'L',start:5.93,end:8.24,target:[.9,1.34,0]}],
  speech:lines,
  looks:[{at:'camera',start:3,end:5.8},{at:[.9,1.34,0],start:5.92,end:6.57},{at:'camera',start:6.565,end:7.39},{at:[.9,1.34,0],start:7.29,end:8.72},{at:'box',start:9.5,end:12}],
  expressions:[{name:'happy',start:3.45,end:7.94},{name:'shocked',start:8,end:8.9},{name:'thinking',start:10.6,end:12.36}],
  head:[{at:4.32,gesture:'nod_small'},{at:8.26,gesture:'tilt'}],
  carries:[{object:'box',start:11,end:15,holdToEnd:true}]
} as const
export function direct(character:typeof runners[number]){
 return scene({name:'Delivery',duration:15+lead,fps:30,size:[400,720],seed:7,motionStyle:'cartoon',
 objects:[{id:'box',shape:{kind:'box',size:[.36,.31,.28]},at:[1.45,.155,.72],yaw:1.1,look:'box',color:'#d18a42'}],
 actors:{hero:{character,...script,
 acting:{style:'cartoon',auto:false,faceLife:false,reactions:[{kind:'cameraReturn',at:lead+6.37,duration:.88,side:'L'},{kind:'doubleTake',at:lead+7.94,duration:.92,side:'L'}]},
 walks:script.walks.map((w,i)=>({...w,at:i?w.at+lead:0})),
 head:script.head.map(h=>({...h,at:h.at+lead})),
 actions:script.actions.map(shift),speech:script.speech.map(l=>({...shift(l),
 beats:l.beats.map(t=>t+lead),phones:l.phones.map(([a,b,p])=>[a+lead,b+lead,p] as const)})),looks:script.looks.map(shift),
 expressions:script.expressions.map(shift),carries:script.carries.map(shift)}}})
}
function shift<T extends {start:number,end:number}>(a:T){return {...a,start:a.start+lead,end:a.end+lead}}
