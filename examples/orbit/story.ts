import {mascot} from '@usemosio/rigo'
import {scene} from '@usemosio/rigo/scene'
import {cast,script,lines} from '../express/story.ts'
export {cast,lines}
export const sizes=[[.23,.20,.19],[.35,.30,.28],[.49,.40,.36]] as const
export const angles=[0,-Math.PI/4,-Math.PI/2,Math.PI]
export const names=['Depan','¾','Samping','Belakang']
export function direct(i:number,j:number){
 const size=sizes[j]
 return scene({duration:15,fps:30,motionStyle:'cartoon',seed:7,
 objects:[{id:'parcel',shape:{kind:'box',size},at:[7.54,size[1]/2,.23],yaw:.68,look:'box',color:'#cc8238'}],
 actors:{hero:{character:mascot(cast[i]),...script}}})
}
