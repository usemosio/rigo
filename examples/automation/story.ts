import {mascot} from '@usemosio/rigo'
import {scene,speechBeat} from '@usemosio/rigo/scene'
import {lines} from './voice.ts'
const beat=(i:number,f=0,offset=0)=>speechBeat(lines[i],f,offset)
const seller=mascot({id:'Dani',hair:'tufts',outfit:'overalls',color:'#ffab35',skin:'#ffdfb3',personality:'confident'})
const phone={abd:.84,flex:.35,elbow:1.38,twist:1.12,hand:'fist'} as const
const free={abd:.17,flex:.1,elbow:.3}
export const story=scene({
 character:seller,duration:20,fps:30,seed:34,motionStyle:'cartoon',
 start:{at:[-1.12,0],facing:Math.PI/2},walks:[{at:0,to:[0,0],face:0}],
 speech:lines,
 looks:[{start:.08,end:2.6,at:'camera'},{start:2.76,end:3.7,at:[-.58,1,.62]},
 {start:3.86,end:5.45,at:[1,1.45,.55]},{start:5.68,end:6.41,at:[-.5,1,.6]},
 {start:6.56,end:10.14,at:'camera'},{start:10.35,end:12.1,at:[1,1.46,.6]},
 {start:12.3,end:13.54,at:'camera'},{start:13.7,end:16.51,at:[1,1.22,.57]},
 {start:16.82,end:20,at:'camera'}],
 head:[{at:beat(3,.42),gesture:'nod_small'},{at:beat(5,.43),gesture:'nod_small'}],
 acting:{style:'cartoon',auto:false,timing:'smooth',protectFace:true,faceLife:false,energy:1.22,
 poses:{
  read:{R:phone,L:free,nod:.1,face:{smile:.35}},
  alarm:{R:phone,L:{abd:.94,flex:.4,elbow:1.35,twist:1},lean:-.16,headTilt:-.14,face:{'brow.L':1,'brow.R':1,browAngle:-.57,smile:-.44}},
  worry:{R:phone,L:{abd:.68,flex:.45,elbow:1,twist:1},lean:.14,headTilt:.2,face:{browAngle:-.8,'brow.L':.8,'brow.R':.38,smile:-.65}},
  show:{R:free,L:{abd:1.15,flex:.27,elbow:.86,twist:1.1,hand:'open'},headTilt:-.09,face:{smile:.87,'brow.L':.75}}
 },cues:[{at:0,pose:'read'},{at:beat(0,.93),pose:'alarm'},{at:beat(1,0,-.12),pose:'read'},{at:beat(1,.47),pose:'worry'},
 {at:beat(1,.96),pose:'alarm'},{at:beat(2,0,-.09),pose:'worry'},{at:beat(2,.5),pose:'alarm'},{at:beat(2,.91),pose:'worry'},
 {at:beat(3,0,-.31),pose:'show'},{at:beat(3,.53),pose:'presentBoth'},{at:beat(4,0,-.44),pose:'show'},{at:beat(4,.71),pose:'idle'},
 {at:beat(5,0,-.27),pose:'proud'},{at:beat(6,0,-.47),pose:'show'}],
 screenPoints:[{hand:'L',start:14.37,end:16.4,target:[1.32,.83,0]}]
 }
})
