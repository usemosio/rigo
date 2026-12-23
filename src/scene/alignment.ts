import {phonesFromText, type SpeechLine, type Phone} from './index.ts'

/** Absolute time spans. Word spans approximate individual phones within each word. */
export function importAlignment(rows:readonly {start:number;end:number;text:string;phones?:readonly Phone[]; words?:readonly {word:string;start:number;end:number}[]}[],options:{unit?:'ms'|'s';offset?:number}={}):SpeechLine[]{
 const factor=options.unit==='ms'?.001:1, offset=options.offset??0
 if(!Number.isFinite(offset))throw Error('Invalid offset')
 const time=(t:number)=>offset+t*factor
 let last=-Infinity
 return rows.map(({start,end,text,phones,words},i)=>{
  const fail=():never=>{throw RangeError('Invalid alignment on line '+(i+1))}
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<last||time(start)<0||end<=start||!text.trim()||!!phones===!!words)fail()
  last=end
  let cursor=start
  const spans:readonly Phone[]=phones??words!.map(w=>[w.start,w.end,w.word] as const)
  if(!spans.length)fail()
  const aligned:Phone[]=[]
  for(const [a,b,label] of spans){
   if(!Number.isFinite(a)||!Number.isFinite(b)||a<cursor||b<=a||b>end||!label.trim())fail()
   cursor=b
   if(phones)aligned.push([time(a),time(b),label])
   else aligned.push(...phonesFromText(label,time(a),time(b)))
  }
  return {start:time(start),end:time(end),text,phones:aligned}
 })
}
