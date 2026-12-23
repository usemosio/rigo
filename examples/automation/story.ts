import {mascot} from '@usemosio/rigo'
import {scene,speechBeat} from '@usemosio/rigo/scene'
import {lines} from './voice.ts'
const beat=(i:number,f=0,offset=0)=>speechBeat(lines[i],f,offset)
const seller=mascot({id:'Dani',hair:'tufts',outfit:'overalls',color:'#ffab35',skin:'#ffdfb3',personality:'confident'})
export function direct(target:(selector:string)=>readonly [number,number,number]){
 return scene({
 character:seller,duration:20,fps:30,seed:34,motionStyle:'cartoon',
 start:{at:[-1.12,0],facing:Math.PI/2},walks:[{at:0,to:[0,0],face:0}],
 speech:lines,
 looks:[{start:.08,end:20,at:'camera'}],
 head:[{at:beat(3,.42),gesture:'nod_small'},{at:beat(5,.43),gesture:'nod_small'}],
 acting:{style:'cartoon',auto:false,timing:'smooth',protectFace:true,faceLife:false,energy:1.22,
 direction:[
  {start:0,end:2.4,expression:'curious'},
  {start:2.32,end:3.68,look:[-.58,1,.62],expression:'startled'},
  {start:3.64,end:5.52,look:target('#m2'),expression:'uneasy'},
  {start:5.52,end:6.55,look:[-.58,1,.62],expression:'startled'},
  {start:6.5,end:9.86,look:'camera',expression:'uneasy'},
  {start:10,end:12.52,look:target('#solution'),expression:'relieved'},
  {start:12.53,end:13.65,look:'camera',expression:'assured'},
  {start:13.65,end:14.86,look:target('#ask'),expression:'curious'},
  {start:14.85,end:16.46,look:target('#reply'),expression:'relieved'},
  {start:16.46,end:18.5,look:'camera',expression:'assured'},
  {start:18.5,end:19.38,look:target('.cta')},
  {start:18.46,end:20,expression:'relieved'}
 ],cues:[{at:0,pose:'checkPhone'},{at:beat(0,.93),pose:'phoneRecoil'},{at:beat(1,0,-.12),pose:'checkPhone'},{at:beat(1,.47),pose:'phoneShrug'},
 {at:beat(1,.96),pose:'phoneRecoil'},{at:beat(2,0,-.09),pose:'phoneShrug'},{at:beat(2,.5),pose:'phoneRecoil'},{at:beat(2,.91),pose:'phoneShrug'},
 {at:beat(3,0,-.31),pose:'revealLeft'},{at:beat(3,.53),pose:'presentBoth'},{at:beat(4,0,-.44),pose:'revealLeft'},{at:beat(4,.71),pose:'idle'},
 {at:beat(5,0,-.27),pose:'proud'},{at:beat(6,0,-.47),pose:'inviteLeft'}],
 screenPoints:[
  {hand:'L',start:4.13,end:5.6,target:target('#m2')},
  {hand:'L',start:10.45,end:12.36,target:target('#solution')},
  {hand:'L',start:14.45,end:16.45,target:target('#reply')},
  {hand:'L',start:18.22,end:19.94,target:target('.cta')}
 ]
 }
})
}
export const story=direct(()=>[1,1,0])
