import type {ActingPoseName,ActingCue} from './cartoon.ts'

const poses = {
  greet:'wave', search:'think', unsure:'shrug', explain:'present',
  discover:'idea', warn:'emphasis', quiet:'idle'
} as const satisfies Record<string,ActingPoseName>
export type Intent = keyof typeof poses
type Phrase = {start:number,end:number,text:string,intent?:Intent}

// Conservative Indonesian fallback. An author's intent always takes precedence.
function infer(text:string):Intent {
  const s=text.toLowerCase().trim()
  if (/\b(tidak|nggak|gak|tak|belum) (tahu|tau|yakin|paham)\b/.test(s)) return 'unsure'
  if (/\b(jangan|awas|hati-hati|pastikan)\b/.test(s)) return 'warn'
  if (/^(hai|halo|selamat pagi)\b/.test(s)) return 'greet'
  if (/\b(di mana|mana|mengapa|kenapa|bagaimana|kok)\b/.test(s)||s.endsWith('?')) return 'search'
  if (/\b(ternyata|ketemu|akhirnya|aku tahu|ada ide)\b/.test(s)) return 'discover'
  return 'explain'
}

export function planNarration(lines:readonly Phrase[]) {
  const cues:ActingCue[]=[]
  const plan=lines.map((line,i)=>{
    if (!(Number.isFinite(line.end)&&line.end>line.start&&line.start>=0&&line.start>=(lines[i-1]?.end??0)))
      throw new Error('Expected ordered, non-overlapping speech intervals')
    const intent=line.intent??infer(line.text)
    if (!Object.hasOwn(poses,intent)) throw new Error('Unknown narration intent')
    const pose=poses[intent]
    const at=Math.max(0,line.start-.16,lines[i-1]?.end??0)
    const release=Math.min(line.end+.05,at+1.55)
    const last=cues.at(-1)
    if (last?.pose!==pose) cues.push({pose,at})
    if ((lines[i+1]?.start??Infinity)-release>.68 && pose!=='idle') cues.push({pose:'idle',at:release})
    return {intent,pose,at,source:line.intent?'author':'rules'}
  })
  return {plan,acting:{style:'cartoon',auto:false,cues} as const}
}
