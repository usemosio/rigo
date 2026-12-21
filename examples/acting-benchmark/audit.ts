import {evaluateWorld} from '@usemosio/rigo/scene'
import {Quaternion,Vector3} from 'three'
import {direct,runners,lead} from './story.ts'
export function audit(hero:typeof runners[number]){
 const w=evaluateWorld(direct(hero)),feet:number[]=[],lift:number[]=[],carry:number[]=[],air:number[]=[],hand:number[]=[],miss:number[]=[],point:number[]=[]
 let prev:Record<string,Vector3>={},arrival=-1,turn=-1,exit=-1
 for(let i=0;i<450;i++){
  const t=i/30,f=w.sampleAt(t+lead),a=f.actors.hero,p=a.world.pelvis,b=f.props.box
  if(arrival<0&&p.p[0]>-.05)arrival=i
  if(turn<0&&t>2&&Math.abs(p.q[1])<.13)turn=i
  if(exit<0&&t>13&&p.p[0]>2.46)exit=i
  if(t<2&&['L','R'].every(s=>a.sockets['sole.'+s][1]>.02))air.push(i)
  for(const s of ['L','R']){
   const v=new Vector3(...a.sockets['sole.'+s])
   if(prev[s]&&v.y<.01&&prev[s].y<.01)feet.push(100*Math.hypot(v.x-prev[s].x,v.z-prev[s].z))
   prev[s]=v
   const wr=new Vector3(...a.world['wrist.'+s].p)
   const el=new Vector3(...a.world['elbow.'+s].p)
   const dot=wr.clone().addScaledVector(wr.clone().sub(el).normalize(),w.actors.hero.rig.dims.gripDistance*.55)
   // Horizontal screen gap to the left edge of the chart (69px half-width).
   if(s==='L'&&t>=6.5&&t<7.75)point.push(Math.max(0,(.9-dot.x)*210-69))
   if(t>=11.7){
    const pt=new Vector3(...a.sockets['grip.'+s]).sub(new Vector3(...b.p)).applyQuaternion(new Quaternion(...b.q).invert())
    dot.sub(new Vector3(...b.p)).applyQuaternion(new Quaternion(...b.q).invert())
    hand.push(100*Math.hypot(...dot.toArray().map((n,j)=>Math.max(0,Math.abs(n)-[.18,.155,.14][j]))))
    miss.push(100*pt.distanceTo(new Vector3(s==='L'?.18:-.18,.155*.35,0)))
    const gap=100*Math.hypot(...pt.toArray().map((n,j)=>Math.max(0,Math.abs(n)-[.18,.155,.14][j])))
    ;(t<12.3?lift:carry).push(gap)
   }
  }
 }
 function stats(nums:number[]){nums.sort((a,b)=>a-b);return [nums[Math.ceil(.95*nums.length)-1],nums.at(-1)!].map(n=>+n.toFixed(2))}
 return {id:hero.id,arrival,turn,exit,air:air.length,footCmPerFrame:stats(feet),liftGapCm:stats(lift),carryGapCm:stats(carry),handCenterGapCm:stats(hand),targetErrorCm:stats(miss),pointHorizontalPx:stats(point)}
}
for(const hero of runners)console.log(JSON.stringify(audit(hero)))
