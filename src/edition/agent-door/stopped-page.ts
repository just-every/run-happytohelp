import type {Env} from '../../platform/env'
import {hex,equalSignature} from '../../vendor/base/modules/integrations/core/crypto'
import {cursorSignature,restart} from './queue-cursor'
import {stoppedReplyLimit} from './conversation-schema'

// A ticket's stopped replies continue below the last listed message revision.
// Revisions are unique within a ticket, so the walk is total and keeps its
// place when newer stops land, older evidence is erased or the ticket changes.
// The cursor binds its ticket, the filter and the caller's access scope.
const label='support-stopped-replies/v1'
const sign=(env:Env,scope:unknown,ticket:string,before:number)=>cursorSignature(env,[label,scope,ticket,before])

export async function stoppedCursor(env:Env,scope:unknown,ticket:string,before:number){
 return `s1.${before}.${hex(new TextEncoder().encode(ticket))}.${await sign(env,scope,ticket,before)}`
}
export async function stoppedPosition(env:Env,scope:unknown,cursor:string){
 const match=/^s1\.([1-9]\d{0,14})\.((?:[0-9a-f]{2}){1,200})\.([0-9a-f]{64})$/.exec(cursor)
 if(!match)return restart()
 const [,count,encoded,mac]=match,before=Number(count)
 let ticket:string
 try{ticket=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(encoded.match(/../g)!,byte=>parseInt(byte,16)))}catch{return restart()}
 if(!equalSignature(mac,await sign(env,scope,ticket,before)))return restart()
 return {ticket,before}
}

type Stop={id:string;revision:number;created_at:number;stopped_at:number;requester_changed_at:number}
// Page JSON carries one look-ahead entry past the limit to decide continuation.
export async function stoppedReplies(env:Env,scope:unknown,ticket:string,value:string){
 const {count,items}=JSON.parse(value) as {count:number;items:Stop[]}
 const page=items.slice(0,stoppedReplyLimit),last=page.at(-1)
 return {stopped_reply_count:count,stopped_replies:page.map(({id,revision,...times})=>({message_id:id,message_revision:revision,...times})),
  stopped_replies_cursor:items.length>stoppedReplyLimit&&last?await stoppedCursor(env,scope,ticket,last.revision):null}
}
