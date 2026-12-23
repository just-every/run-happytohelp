import {RECORD_LIMITS} from '../types'
import {sourceId} from '../readers/common'
import {ZendeskError} from '../zendesk-connection/errors'
import type {PullContext} from './context'
import {ticketStatusRecord} from '../ticket-status'
import {heldTickets} from '../held-ticket'
import {sanitize} from './sanitize'
export type StagedKind='ticket'|'ticket_comment'|'user'|'organization'|'ticket_field'|'article'
/** A ticket's row is `missing` once nothing of it is left to import but its status. */
export type StagedState='comments'|'ready'|'packed'|'deleted'|'missing'
export const bytesOf=(text:string)=>new TextEncoder().encode(text).length
export function zendeskId(value:unknown){try{return sourceId(value,'zendesk')}catch{throw new ZendeskError('zendesk_response_invalid')}}
export function stage(ctx:PullContext,kind:StagedKind,id:string,state:StagedState,record:unknown,refs?:unknown){
 return ctx.env.DB.prepare('INSERT INTO move_in_zendesk_staged(pull_id,kind,source_id,state,record_json,refs_json,comments_cursor) VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(pull_id,kind,source_id) DO UPDATE SET state=excluded.state,record_json=excluded.record_json,refs_json=excluded.refs_json,comments_cursor=NULL').bind(ctx.pull.id,kind,id,state,record===null?null:JSON.stringify(record),refs===undefined?null:JSON.stringify(refs))
}
/** A record the pull cannot carry is refused by name and never packed. */
export function refuse(ctx:PullContext,kind:StagedKind,id:string,reason:string){
 ctx.statements.push(ctx.env.DB.prepare('DELETE FROM move_in_zendesk_staged WHERE pull_id=? AND kind=? AND source_id=?').bind(ctx.pull.id,kind,id),ctx.env.DB.prepare('INSERT OR REPLACE INTO move_in_zendesk_refusals(pull_id,kind,source_id,reason) VALUES(?,?,?,?)').bind(ctx.pull.id,kind,id,reason))
}
/** What became of tickets whose comments cannot be read, for those an earlier import holds here
 * and does not already know it of. A ticket's row carries it until it is packed. */
export async function heldStatuses(ctx:PullContext,tickets:{id:unknown;updated_at?:unknown}[],status:'deleted'|'unavailable'){
 const found=new Map<string,ReturnType<typeof ticketStatusRecord>>();if(!tickets.length)return found
 const held=await heldTickets(ctx.env.DB,ctx.pull.project_id,tickets.map(ticket=>String(ticket.id)))
 for(const ticket of tickets){
  const id=String(ticket.id),state=held.get(id)?.source_state
  if(state!==undefined&&state!==status)found.set(id,ticketStatusRecord(ticket.id as number,status,typeof ticket.updated_at==='string'?ticket.updated_at:new Date(ctx.pull.created_at).toISOString()))
 }
 return found
}
/** Clean and stage one ready record of a kind the reader takes whole. */
export function stageRecord(ctx:PullContext,kind:StagedKind,raw:unknown,shape:(record:any)=>any=record=>record){
 const record=shape(sanitize(raw,ctx.counts as {redacted:number})),id=zendeskId((record as any)?.id)
 if(bytesOf(JSON.stringify({[kind]:record}))>RECORD_LIMITS.recordBytes){refuse(ctx,kind,id,`${kind}_size_limit`);return}
 ctx.statements.push(stage(ctx,kind,id,'ready',record))
}
