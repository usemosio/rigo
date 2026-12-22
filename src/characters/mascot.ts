import {sticktoonCharacter,type SticktoonCostume} from './sticktoon.ts'
import type {CharacterSpec} from '../author/character.ts'
import {resolvePersonality,PERSONALITIES} from '../core/personality.ts'

type Coat=NonNullable<SticktoonCostume['coat']>
export type MascotSpec={
 readonly id:string
 readonly body?:'short'|'regular'|'tall'
 readonly outfit:NonNullable<Coat['kind']>
 readonly color:string
 readonly skin?:string
 readonly hair?:NonNullable<SticktoonCostume['hair']>['style']
 readonly hairColor?:string
 readonly glasses?:boolean
 readonly hat?:SticktoonCostume['hat']
 readonly personality?:CharacterSpec['personality']
}
const sizes={short:{height:1.32,headRatio:.37},regular:{height:1.5,headRatio:.35},tall:{height:1.68,headRatio:.32}}
export function mascot(spec:MascotSpec):CharacterSpec{
 const size=spec.body??'regular'
 if(!spec.id.trim()||!Object.hasOwn(sizes,size))throw Error('Invalid mascot id or body')
 if(typeof spec.personality==='string'&&!Object.hasOwn(PERSONALITIES,spec.personality))throw Error('Unknown personality')
 const traits=resolvePersonality(spec.personality)
 for(const [name,n] of Object.entries(traits)){
  if(!Object.hasOwn(PERSONALITIES.neutral,name)||!Number.isFinite(n)||n<0||n>1)throw Error('Invalid personality trait '+name)
 }
 if(!['suit','labcoat','chef','overalls','vest','hoodie','jacket','tunic','tee','raincoat'].includes(spec.outfit))throw Error('Unknown outfit')
 if(!spec.color?.trim())throw Error('Missing outfit color')
 return sticktoonCharacter(spec.id,{skin:spec.skin??'#fff3e2',costume:{
  coat:{kind:spec.outfit,...(spec.outfit==='tee'?{length:.31}:{}),color:spec.color,shirt:'#fffaf2'},
  hair:{style:spec.hair??'short',color:spec.hairColor??'#2b2030'},
  glasses:spec.glasses?'#211e29':null,hat:spec.hat??null
 }},{proportions:sizes[size],personality:spec.personality})
}
