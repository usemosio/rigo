import {mascot,type MascotSpec} from '@usemosio/rigo'
import {scene} from '@usemosio/rigo/scene'
import {lines,acting} from '../narration/story.ts'
export {lines}
export const cast=[
 {id:'Arka',outfit:'suit',color:'#314575',hair:'tufts',body:'tall',personality:'confident'},
 {id:'Nina',outfit:'hoodie',color:'#be6589',hair:'bun',body:'short',glasses:true,personality:'shy'},
 {id:'Bimo',outfit:'tee',color:'#ff562d',hair:'messy',personality:'energetic'},
 {id:'Juno',outfit:'hoodie',color:'#6476cd',hair:'curly',hat:{kind:'beanie',color:'#45548e'},personality:'lazy'},
 {id:'Rani',outfit:'labcoat',color:'#fffaf4',hair:'bun',hairColor:'#763f28',glasses:true,body:'tall',personality:'serious'},
 {id:'Dito',outfit:'overalls',color:'#228277',hair:'sprout',body:'short',personality:'clumsy'}
] as const satisfies readonly MascotSpec[]
export const script={speech:lines,acting:{...acting,usePersonality:true,protectFace:true,timing:'smooth',faceLife:false}} as const
export function direct(actor:MascotSpec,blind=false){
 const character=mascot(blind?{id:'test',outfit:'tee',hair:'fringe',color:'#4463d9',personality:actor.personality}:actor)
 return scene({duration:15,fps:30,motionStyle:'cartoon',seed:7,actors:{hero:{character,...script}}})
}
