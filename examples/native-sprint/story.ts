import {sticktoonCharacter} from '@usemosio/rigo'
import {scene} from '@usemosio/rigo/scene'

export const runners = [
  sticktoonCharacter('adi', {skin:'#fffaf5', costume:{
    coat:{kind:'tee', length:.324, color:'#ef4932'}, bottom:{kind:'shorts',color:'#24466a'},
    hair:{style:'fringe',color:'#40282a'},figure:{limbWidth:.025,inkWidth:.026,ink:'#2b1f1c',headFill:'#fffefa'}
  }}, {proportions:{height:1.5,armRatio:.302}}),
  sticktoonCharacter('luna','scientist',{proportions:{height:1.28,headRatio:.37,legRatio:.57}}),
  sticktoonCharacter('rio','detective',{proportions:{height:1.78,headRatio:.315,legRatio:.64}}),
]
export const sprint = { at:0, to:[12,0], pace:'cartoon-sprint' } as const
export function direct(character:typeof runners[number]){
  return scene({name:character.id,duration:13,fps:30,size:[540,960],seed:7,
    actors:{runner:{character,start:{at:[-9,0],facing:Math.PI/2},walks:[sprint],
      expressions:[{name:'suspicious',start:0,end:12}]}}})
}
