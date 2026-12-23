import {qX,qY,type Anchor,type V3, qAimDown,qConj,qMul,qSlerp,smoother,sub,scale,add,qRotate} from '../core/math.ts'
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
export function screenArms(rig:Rig,f:SceneFrame,points:readonly ScreenPoint[],guard:boolean,busy:(s:'L'|'R',t:number)=>number,direction:readonly Direction[]=[]){
 const local:Record<string,Anchor>={...f.pose.local},face={...f.pose.face}
 const pose={...f.pose,local,face}
 let world=f.world
 const update=()=>{world=worldJoints(rig,pose)}
 const center=f.sockets['head.center']??add(world.head.p,qRotate(world.head.q,[0,rig.dims.headCenter,0]))
 const radius=rig.dims.headRadius
 for(const cue of direction){
  const age=f.t-cue.start,left=cue.end-f.t
  if(age<0||left<0)continue
  const fade=(a:number,b:number)=>smoother(age/a)*smoother(left/b)
  if(cue.expression){
   const mood=moods[cue.expression]
   const w=fade(.19,.23)
   ;['brow.L','brow.R','browAngle','smile','squint'].forEach((key,i)=>{
    face[key]=(face[key]??0)*(1-w)+mood[i]*w
   })
  }
  if(cue.look&&local.head){
   const [x,y]=cue.look==='camera'?[0,0]:sub(cue.look,center)
   const yaw=Math.atan2(x,1.15),pitch=Math.atan2(y,1.15)
   const eyes=fade(.105,.22),head=fade(.36,.3)
   face['eye.x']=(face['eye.x']??0)*(1-eyes)+Math.tanh(2*x)*eyes*(.94-.48*head)
   face['eye.y']=(face['eye.y']??0)*(1-eyes)+Math.tanh(2*y)*eyes*.76
   local.head={...local.head,q:qMul(local.head.q,qMul(qY(.51*yaw*head),qX(-.41*pitch*head)))}
   update()
  }
 }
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

/** Mutable projections for a front orthographic HTML composition. Refresh after layout and before sampling. */
export function domTargets(viewport:Element) {
 const bindings=new Map<Element,[number,number,number]>()
 return {
  target(selector:string|Element) {
   const el=typeof selector==='string'?viewport.querySelector(selector):selector
   if(!el) throw Error('Missing Rigo DOM target: '+selector)
   const point=bindings.get(el)??[0,0,0] as [number,number,number]
   bindings.set(el,point)
   return point
  },
  update(view:Parameters<typeof screenTarget>[2]){
   const bounds=viewport.getBoundingClientRect()
   for(const [el,p] of bindings){
    const v=screenTarget(el.getBoundingClientRect(),bounds,view)
    p[0]=v[0];p[1]=v[1]
   }
  }
 }
}

const moods={
 startled:[1,1,-.45,-.44,0],
 uneasy:[.93,.23,-.77,-.8,.08],
 relieved:[.35,.35,0,.87,.22],
 assured:[.88,.02,-.12,.72,.06],
 curious:[.9,.2,-.35,.18,0]
} as const
export type Direction={start:number;end:number;look?:V3|'camera';expression?:keyof typeof moods}
export function validateDirection(c:Direction,duration:number){
 return c.start>=0&&c.start<c.end&&c.end<=duration&&
 (c.expression===undefined||Object.hasOwn(moods,c.expression))&&
 (c.look===undefined||c.look==='camera'||(Array.isArray(c.look)&&c.look.length===3&&c.look.every(Number.isFinite)))&&
 !!(c.look||c.expression)
}
