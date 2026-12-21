import {runners,direct} from './story.ts'
import {evaluateWorld} from '@usemosio/rigo/scene'
for(const hero of runners){
 const w=evaluateWorld(direct(hero))
 const seq=Array.from({length:180},(_,i)=>w.sampleAt(2.1+i/30).actors.runner)
 const ys=seq.map(a=>Math.min(a.sockets['sole.L'][1],a.sockets['sole.R'][1]))
 const delta:number[]=[]
 for(let i=1;i<seq.length;i++)for(const k of ['L','R']){
   const a=seq[i-1].sockets['sole.'+k],b=seq[i].sockets['sole.'+k]
   if(a[1]<.01&&b[1]<.01)delta.push(Math.hypot(b[0]-a[0],b[2]-a[2])*100)
 }
 const mismatch=seq.slice().reverse().filter((a,i)=>JSON.stringify(a.world)!==JSON.stringify(w.sampleAt(2.1+(179-i)/30).actors.runner.world)).length
 console.log(hero.id,{flight:ys.filter(y=>y>.02).length, minY:Math.min(...ys), contactPairs:delta.length, meanDeltaCm:delta.reduce((a,b)=>a+b,0)/delta.length,maxDeltaCm:Math.max(...delta),mismatch})
}
