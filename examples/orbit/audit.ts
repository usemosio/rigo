import assert from "node:assert/strict"
import {direct,cast,sizes,angles} from './story.ts'
import {evaluateWorld} from '@usemosio/rigo/scene'
import {add,sub,qRotate,qMul,qY,clamp} from '../../src/core/math.ts'
for(const [j,[w,h]] of sizes.entries())for(const [i,hero] of cast.entries()){
 const ev=evaluateWorld(direct(i,j))
 let peak=0,miss=0,min=1,when=0
 for(let k=272;k<360;k++){
 const f=ev.sampleAt(k/24),a=f.actors.hero,b=f.props.parcel
 if(k>=288)for(const s of ['L','R']){
 const d=Math.hypot(...sub(a.world['wrist.'+s].p,add(b.p,qRotate(b.q,[(s==='L'?1:-1)*(w/2+.003),h*.175,0]))))
 if(d>miss){miss=d;peak=k}
 }
 for(const angle of angles){
 const q=qMul(qY(-.68-angle),a.world.head.q),fw=qRotate(q,[0,0,1]),up=qRotate(q,[0,1,0])
 const yaw=Math.atan2(fw[0],fw[2]),pitch=Math.asin(clamp(fw[1],-.9,.9)),roll=Math.atan2(up[0],Math.max(.2,up[1]))
 if(Math.cos(yaw)<-.4)continue
 const y=a.sockets['head.center'][1]-ev.actors.hero.rig.dims.headRadius*(.92*Math.sin(clamp(.75*yaw,-1.3,1.3))*Math.sin(roll)+(.21*Math.cos(pitch)-.5*Math.sin(pitch))*Math.cos(roll))
 const gap=y-b.p[1]-h/2
 if(gap<min){min=gap;when=k}
 }
 }
 assert.ok(miss<.03,hero.id+" grip distance "+miss)
 assert.ok(min>.05,hero.id+" face clearance "+min)
 console.log(j,hero.id,miss.toFixed(3),min.toFixed(3),when,peak)
}
