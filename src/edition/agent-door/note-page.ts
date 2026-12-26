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
 notes:{type:'array',maxItems:pageSize,description:'Newest first, then id and origin ascending. Identify a note by origin and id. Use only a complete pass with one notes_revision. If notes change between pages, discard the pass and reconcile from the start.',
  items:{type:'object',properties:{
   id:{type:'string'},origin:{enum:['native','api','move_in']},created_at:{type:'integer',description:'Unix milliseconds.'},
   author:{type:['string','null'],description:'For a sponsored note, the agent for its sponsor.'},content:{type:'string'},
   replaced:{type:'boolean',description:'True when a newer note took its place. Absent otherwise.'},
  },required:['id','origin','created_at','author','content'],additionalProperties:false}},
 more:{type:'boolean',description:'More notes follow. Pass next_cursor as cursor.'},next_cursor:{...nextCursor,maxLength},
}

export async function notePage(env:Env,ctx:ToolContext,actor:Actor,id:string,cursor?:string){
 // Authenticate the position and original revision before using either. A
 // fresh equivalent grant works across restarts. Each call checks access anew.
 const sign=(position:string,revision:string)=>cursorSignature(env,['support-notes/v2',env.RER_INSTALLATION_ID,ctx.origin,ctx.seed,
  ctx.grant?.business,ctx.grant?.installation,ctx.grant?.issuer,ctx.grant?.subject,actor.projectId,actor.id,
  ctx.door,ctx.agent.id,ctx.clientId,[...ctx.scopes].sort(),id,position,revision])
 let after:NotePosition|undefined,expected:string|undefined
 if(cursor!==undefined){
  const match=/^n2\.([0-9a-f]+)\.([0-9a-f]{64})\.([0-9a-f]{64})$/.exec(cursor)
  if(!match||!equalSignature(match[3],await sign(match[1],match[2])))return restart()
  expected=match[2]
  const bytes=Uint8Array.from(match[1].match(/../g)!,pair=>parseInt(pair,16))
  after=JSON.parse(new TextDecoder().decode(bytes))
 }
 const page=await privateNotes(env,actor,id,pageSize,after)
 // Even the last page must match. Never give a mixed pass a fresh write guard.
 if(expected!==undefined&&page.notes_revision!==expected)return restart()
 if(!page.more)return {...page,next_cursor:null}
 const {created_at,id:noteId,origin}=page.notes[pageSize-1]
 const position=hex(new TextEncoder().encode(JSON.stringify({created_at,id:noteId,origin})))
 const next_cursor='n2.'+position+'.'+page.notes_revision+'.'+await sign(position,page.notes_revision)
 if(next_cursor.length>maxLength)return restart()
 return {...page,next_cursor}
}
