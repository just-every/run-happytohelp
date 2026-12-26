import type {Actor,Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {equalSignature,hex} from '../../vendor/base/modules/integrations/core/crypto'
import {privateNotes,type NotePosition} from '../../modules/collaboration/note-read'
import {conversationId} from './input'
import {nextCursor,pageSize} from './id-page'
import {cursorSignature,restart} from './queue-cursor'

const maxLength=2048
export const noteInput={id:conversationId,cursor:{type:'string',minLength:1,maxLength,
 description:'Pass next_cursor with the same ticket, manager, sponsor, client and scopes. Each page needs current access. On queue_restart_required discard prior pages and start without cursor.'}}
export const noteOutput={
 notes:{type:'array',maxItems:pageSize,description:'Newest first, then id and origin ascending. Identify a note by origin and id. Live pages can miss new notes before the cursor. Read again from the start before relying on them.',
  items:{type:'object',properties:{
   id:{type:'string'},origin:{enum:['native','api','move_in']},created_at:{type:'integer',description:'Unix milliseconds.'},
   author:{type:['string','null'],description:'For a sponsored note, the agent for its sponsor.'},content:{type:'string'},
   replaced:{type:'boolean',description:'True when a newer note took its place. Absent otherwise.'},
  },required:['id','origin','created_at','author','content'],additionalProperties:false}},
 more:{type:'boolean',description:'More notes follow. Pass next_cursor as cursor.'},next_cursor:{...nextCursor,maxLength},
}

export async function notePage(env:Env,ctx:ToolContext,actor:Actor,id:string,cursor?:string){
 // Sign only the ordering fields and caller context. A fresh equivalent grant
 // works across restarts. No note text, author or cached authority travels.
 const sign=(position:string)=>cursorSignature(env,['support-notes/v1',env.RER_INSTALLATION_ID,ctx.origin,ctx.seed,
  ctx.grant?.business,ctx.grant?.installation,ctx.grant?.issuer,ctx.grant?.subject,actor.projectId,actor.id,
  ctx.door,ctx.agent.id,ctx.clientId,[...ctx.scopes].sort(),id,position])
 let after:NotePosition|undefined
 if(cursor!==undefined){
  const match=/^n1\.([0-9a-f]+)\.([0-9a-f]{64})$/.exec(cursor)
  if(!match||!equalSignature(match[2],await sign(match[1])))return restart()
  const bytes=Uint8Array.from(match[1].match(/../g)!,pair=>parseInt(pair,16))
  after=JSON.parse(new TextDecoder().decode(bytes))
 }
 const page=await privateNotes(env,actor.projectId,id,pageSize,after)
 if(!page.more)return {...page,next_cursor:null}
 const {created_at,id:noteId,origin}=page.notes[pageSize-1]
 const position=hex(new TextEncoder().encode(JSON.stringify({created_at,id:noteId,origin})))
 const next_cursor='n1.'+position+'.'+await sign(position)
 if(next_cursor.length>maxLength)return restart()
 return {...page,next_cursor}
}
