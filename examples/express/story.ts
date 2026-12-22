import {mascot,type MascotSpec} from '@usemosio/rigo'
import {scene} from '@usemosio/rigo/scene'
import {cast} from '../six/story.ts'
import {lines} from './voice.ts'
export {cast,lines}
export const script={
 start:{at:[0,0],facing:0},speech:lines,
 walks:[{at:2.58,to:[2,0],face:0},{at:6.85,chain:false,to:[7.35,0],pace:'sprint',face:.68}],
 looks:[{at:'camera',start:0,end:2.32},{at:'camera',start:5.65,end:6.65},{at:'parcel',start:10.36,end:12.64},{at:'camera',start:12.97,end:15}],
 carries:[{object:'parcel',start:11.29,end:15,holdToEnd:true}],
 acting:{style:'cartoon',usePersonality:true,auto:false,protectFace:true,faceLife:false,timing:'smooth',
 cues:[{at:0,pose:'present'},{at:1.72,pose:'idle'},{at:5.48,pose:'idea'},{at:6.25,pose:'idle'}]}
} as const
export function direct(a:MascotSpec,blind=false){
 const character=mascot(blind?{id:'test',outfit:'tee',hair:'fringe',color:'#4463d9',personality:a.personality}:a)
 return scene({duration:15,fps:30,motionStyle:'cartoon',seed:7,
 objects:[{id:'parcel',shape:{kind:'box',size:[.35,.3,.28]},at:[7.54,.15,.23],yaw:.68,look:'box',color:'#cc8238'}],
 actors:{hero:{character,...script}}})
}
