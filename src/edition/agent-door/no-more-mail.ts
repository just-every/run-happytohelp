import type {Env} from '../../platform/env'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {doNotWriteAtSql,readDoNotWrite} from '../../modules/customers/do-not-write'
import {markedNote} from './do-not-write'
import {requireAsked,whenAsked} from './reply-refusals'
import {humanTurn} from './requester'

// What the do-not-write mark means for a reply that waited for the owner. Only the mark counts. Nothing here reads a wish from words.

/** The ticket's customer is marked and has written nothing on it since they asked, so nobody owes them an answer there. */
export async function leftAlone(env:Env,ticketId:string){
 const ticket=await env.DB.prepare('SELECT project_id,contact_id FROM conversations WHERE id=?').bind(ticketId).first<{project_id:string;contact_id:string}>()
 const mark=ticket&&await readDoNotWrite(env,ticket.project_id,ticket.contact_id)
 return !!mark&&!await env.DB.prepare(`SELECT 1 FROM conversations c JOIN messages m ON m.conversation_id=c.id AND m.project_id=c.project_id
  WHERE c.id=? AND m.actor_role='contact' AND m.erased_at IS NULL AND ${humanTurn} AND m.created_at>=? AND m.id IS NOT ? LIMIT 1`)
  .bind(ticketId,await whenAsked(env,ticket.project_id,mark),mark.message_id??null).first()
}

const itemsOf=(saved:SavedApproval)=>(saved.summary as {items?:string[]}).items??[]
/** Who of the people this request names as readers is marked now, and since when. */
async function markedReaders(env:Env,saved:SavedApproval){
 const ids=itemsOf(saved).flatMap(item=>/^(?:Email recipient|Widget chat|Customer portal): .*\(([^()]+)\)$/s.exec(item)?.[1]??[])
 return (await env.DB.prepare(`SELECT c.project_id,ct.id,ct.id=c.contact_id customer,${doNotWriteAtSql('ct')} at FROM conversations c JOIN contacts ct ON ct.project_id=c.project_id AND ct.id IN (SELECT value FROM json_each(?))
  WHERE c.id=?`).bind(JSON.stringify(ids),saved.args.id).all<{project_id:string;id:string;customer:number;at:number}>()).results.filter(reader=>reader.at>0)
}
export interface NoMoreMail {who:string;sends:boolean}
/** For the page where the owner answers. A reply written before the mark is another act now and is not sent. One that was asked with
 * the mark there still is, as long as it answers something they wrote. */
export async function noMoreMail(env:Env,saved:SavedApproval):Promise<NoMoreMail|null>{
 const readers=await markedReaders(env,saved)
 if(!readers.length)return null
 const sends=itemsOf(saved).includes(markedNote)&&await requireAsked(env,readers[0]!.project_id,String(saved.args.id),readers.map(reader=>reader.id))
  .then(()=>true,error=>{if(error instanceof ToolRefusal)return false;throw error})
 return {who:readers.some(reader=>reader.customer)?'This customer':'Somebody who would receive this',sends}
}
/** Why the words were not sent, when a reader was marked between the request and the answer. */
export async function markedMeanwhile(env:Env,saved:SavedApproval,answeredAt:number){
 const readers=itemsOf(saved).includes(markedNote)?[]:(await markedReaders(env,saved)).filter(reader=>reader.at<=answeredAt)
 return readers.length?`${readers.some(reader=>reader.customer)?'this customer':'somebody who would receive them'} had asked for no more mail`:undefined
}
