import {scene} from '@usemosio/rigo/scene'
import {runners} from '../native-sprint/story.ts'
import {lines} from './voice.ts'
export {runners,lines}
export const data=[['Sen',40],['Rab',60],['Jum',80]] as const
export const view={width:480,height:810,origin:[154,654] as [number,number],pixelsPerUnit:223}
export function direct(character:typeof runners[number],targets:readonly (readonly [number,number,number])[]){
 const points=targets.map((target,i)=>({hand:'L' as const,target,start:[2.05,5.74,8.94][i],end:[5.48,8.55,11.96][i]}))
 return scene({duration:15,fps:30,seed:7,motionStyle:'cartoon',actors:{hero:{
 character,speech:lines,start:{at:[-.24,-3.65],facing:.06},walks:[{at:.12,to:[0,0],face:0}],
 looks:[{at:'camera',start:.1,end:1.82},...points.flatMap(p=>[{at:[p.target[0],p.target[1],.55] as const,start:p.start,end:p.end-.83},{at:'camera',start:p.end-.82,end:p.end+.12}]),{at:'camera',start:12.2,end:15}],
 expressions:[{name:'happy',start:0,end:2.1},{name:'happy',start:11.8,end:15}],
 acting:{style:'cartoon',energy:.84,auto:false,protectFace:true,screenPoints:points,timing:'smooth',faceLife:false,
 cues:[{at:0,pose:'idle'},{at:1.88,pose:'present'},{at:4.8,pose:'idle'},{at:6.45,pose:'explain'},{at:7.85,pose:'idle'},{at:9.8,pose:'emphasis'},{at:10.97,pose:'idle'},{at:12.18,pose:'idea'},{at:13.72,pose:'presentBoth'}]}
 }}})
}
