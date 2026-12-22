import {scene,planNarration} from '@usemosio/rigo/scene'
import {runners} from '../native-sprint/story.ts'
import {lines} from './voice.ts'
export {runners,lines}
export const {plan,acting}=planNarration(lines)
export function direct(character:typeof runners[number]){
 return scene({duration:15,fps:30,size:[400,720],seed:7,motionStyle:'cartoon',
 actors:{hero:{character,speech:lines,acting,looks:[{at:'camera',start:0,end:15}]}}})
}
