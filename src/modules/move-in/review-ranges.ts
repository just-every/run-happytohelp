import {SNAPSHOT_BYTES} from '../import-kit/src/d1/sets'
import {LIMITS} from './types'

/** Apply and undo both load the stored child alongside its journal and D1
 * bindings. Aim for one custody chunk per child. Leave a large record intact
 * and reserve a slot for every required group before subdividing any group. */
export function reviewRanges(groups:[number,number][],costs:number[]):[number,number][]{
 const ranges:[number,number][]=[]
 let extraSlots=LIMITS.planChildren-groups.length
 for(const [start,end] of groups){
  let first=start,bytes=0
  for(let i=start;i<end;i++){
   if(i>first&&bytes+costs[i]>SNAPSHOT_BYTES&&extraSlots>0){
    ranges.push([first,i])
    extraSlots--
    first=i
    bytes=0
   }
   bytes+=costs[i]
  }
  ranges.push([first,end])
 }
 return ranges
}
