import {type Anchor,type V3, qAimDown,qConj,qMul,qSlerp,smoother,sub,scale,add,qRotate} from '../core/math.ts'
import {socketPoint,worldJoints} from '../core/rig.ts'
import type {Rig} from '../core/types.ts'
import type {SceneFrame} from '../scene/index.ts'

export type ScreenPoint={readonly hand:'L'|'R',readonly start:number,readonly end:number,readonly target:V3}
type Rect={left:number,top:number,width:number,height:number}
// Measure after layout. Accept plain rectangles so exported scenes need no DOM.
export function screenTarget(element:Rect,viewport:Rect,view:{width:number,height:number,origin:[number,number],pixelsPerUnit:number},anchor:[number,number]=[.5,.5]):V3{
 const [x,y]=view.origin, p=view.pixelsPerUnit
 if(!(viewport.width>0&&viewport.height>0&&p>0)) throw Error('Invalid projection')
 return [((element.left+anchor[0]*element.width-viewport.left)*view.width/viewport.width-x)/p,
 (y-(element.top+anchor[1]*element.height-viewport.top)*view.height/viewport.height)/p,0]
}

// Front orthographic view. Solve after locomotion, before explicit overrides.
export function screenArms(rig:Rig,f:SceneFrame,points:readonly ScreenPoint[],guard:boolean,busy:(s:'L'|'R',t:number)=>number){
 const local:Record<string,Anchor>={...f.pose.local},face={...f.pose.face}
 const pose={...f.pose,local,face}
 let world=f.world
 const update=()=>{world=worldJoints(rig,pose)}
 const center=f.sockets['head.center']??add(world.head.p,qRotate(world.head.q,[0,rig.dims.headCenter,0]))
 const radius=rig.dims.headRadius
 for(const side of ['L','R'] as const){
  const s='shoulder.'+side,e='elbow.'+side,w='wrist.'+side,sign=side==='L'?1:-1
  if(!world[w]||f.metrics.object&&f.metrics.hand===side)continue
  const free=1-busy(side,f.t)
  if(free<=0)continue
  const aim=(id:string,parent:string,dir:V3,k:number)=>{
   const dest=qMul(qConj(world[parent].q),qAimDown(dir,[0,0,1]))
   local[id]={...local[id],q:qSlerp(local[id].q,dest,k)}
   update()
  }
  const cue=points.find(p=>p.hand===side&&f.t>=p.start&&f.t<=p.end)
  if(cue){
   const d=f.t-cue.start,left=cue.end-f.t
   const k=free*smoother(d/.55)*smoother(left/.54)
   const v=sub(cue.target,world[s].p)
   aim(s,'chest',[sign,Math.min(.24,v[1]/Math.max(.2,Math.abs(v[0]))-.42),.28],k)
   const ray=sub(cue.target,world[e].p)
   aim(e,s,[ray[0],ray[1],.04],free*smoother((d-.055)/.51)*smoother(left/.49))
   face['hand.'+side+'.point']=k
  }
  if(guard){
   // Closest projected forearm point including the hand beyond the wrist.
   const a=sub(world[e].p,center),b=scale(sub(world[w].p,world[e].p),1.24)
   const u=Math.max(0,Math.min(1,-(a[0]*b[0]+a[1]*b[1])/(b[0]**2+b[1]**2+1e-9)))
   const dist=Math.hypot(a[0]+u*b[0],a[1]+u*b[1])
   const k=free*smoother((1.35-dist/radius)/.55)
   if(k>0){
    aim(s,'chest',[sign,-.48,.32],k)
    aim(e,s,cue?sub(cue.target,world[e].p):[sign,.8,.35],k)
   }
  }
 }
 const sockets:Record<string,V3>={}
 for(const id of Object.keys(rig.sockets)){const p=socketPoint(rig,world,id);if(p)sockets[id]=p}
 return {...f,world,pose,sockets}
}
