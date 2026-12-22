import {cast,direct} from './story.ts'
import {evaluateWorld} from '@usemosio/rigo/scene'
import {qRotate,clamp} from '../../src/core/math.ts'
import assert from 'node:assert/strict'
const patterns=[new Set<string>(),new Set<string>()]
for(const c of cast){
 const ev=evaluateWorld(direct(c,process.argv.includes('blind')))
 const r=ev.actors.hero.rig.dims.headRadius
 const times:number[][]=[[],[]]
 let min=10,at=0
 const high=[false,false]
 for(let i=72;i<360;i++){
 const t=i/24,f=ev.sampleAt(t),a=f.actors.hero
 if(t>=11.3){
 const q=a.world.head.q,fw=qRotate(q,[0,0,1]),up=qRotate(q,[0,1,0])
 const yaw=Math.atan2(fw[0],fw[2]),pitch=Math.asin(clamp(fw[1],-.9,.9)),roll=Math.atan2(up[0],Math.max(.2,up[1]))
 // Same projected mouth center as drawHead for a front orthographic camera.
 const y=a.sockets['head.center'][1]-r*(.92*Math.sin(clamp(.75*yaw,-1.3,1.3))*Math.sin(roll)+(.21*Math.cos(pitch)-.5*Math.sin(pitch))*Math.cos(roll))
 const gap=y-f.props.parcel.p[1]-.15
 if(gap<min){min=gap;at=t}
 }
 for(const [k,s] of ['L','R'].entries()){
 const height=a.world['ankle.'+s].p[1]-ev.actors.hero.rig.dims.ankleHeight
 if(!high[k]&&height>.016){if(t<5.8||t>7.55&&t<10.4)times[+(t>7)].push(+t.toFixed(2));high[k]=true}
 if(height<.008)high[k]=false
 }
 }
 assert.ok(min>.08,c.id+' mouth center too close to parcel')
 times.forEach((ts,i)=>patterns[i].add(ts.join(',')))
 console.log(c.id,min.toFixed(3),at.toFixed(2),...times.map(ts=>ts.join(',')))
}

for(const signatures of patterns)assert.equal(signatures.size,cast.length)
