export type ScreenZone={id:string;left:number;top:number;width:number;height:number}
/** Canvas-local pixel coordinates, top-left origin. Only sample the transparent actor layer. */
export function auditAlpha(image:Pick<ImageData,'width'|'height'|'data'>,zones:readonly ScreenZone[],time:number,threshold=32){
 const {width,height,data}=image
 if(data.length!==4*width*height||!Number.isFinite(time)||threshold<1||threshold>255)throw Error('Invalid actor layer')
 return zones.flatMap(z=>{
  if(![z.left,z.top,z.width,z.height].every(Number.isFinite)||z.width<0||z.height<0)throw Error('Invalid zone '+z.id)
  const x0=Math.max(0,Math.floor(z.left)),y0=Math.max(0,Math.floor(z.top))
  const x1=Math.min(width,Math.ceil(z.left+z.width)),y1=Math.min(height,Math.ceil(z.top+z.height))
  let pixels=0
  if(!z.width||!z.height)return []
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(data[(y*width+x)*4+3]>=threshold)pixels++
  return pixels?[{id:z.id,time,pixels,coverage:pixels/((x1-x0)*(y1-y0))}]:[]
 })
}
/** Call after rendering. Reuses a readback buffer and maps live CSS boxes into backing-store units. */
export function visualDiagnostics(canvas:HTMLCanvasElement){
 const buffer=canvas.ownerDocument.createElement('canvas')
 const ctx=buffer.getContext('2d',{willReadFrequently:true})!
 return (time:number,elements:Iterable<Element>)=>{
  const {width,height}=canvas,r=canvas.getBoundingClientRect()
  if(!r.width||!r.height)throw Error('Canvas is hidden')
  if(buffer.width!==width||buffer.height!==height){buffer.width=width;buffer.height=height}
  ctx.clearRect(0,0,width,height);ctx.drawImage(canvas,0,0)
  const boxes=Array.from(elements).flatMap((el,i)=>{
   for(let p:Element|null=el;p;p=p.parentElement){
    const style=getComputedStyle(p)
    if(style.visibility==='hidden'||Number(style.opacity)===0||style.display==='none')return []
   }
   const b=el.getBoundingClientRect()
   return [{id:el.id||String(i),left:(b.left-r.left)*width/r.width,top:(b.top-r.top)*height/r.height,width:b.width*width/r.width,height:b.height*height/r.height}]
  })
  return auditAlpha(ctx.getImageData(0,0,width,height),boxes,time)
 }
}
