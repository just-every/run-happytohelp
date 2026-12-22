import type {Env} from '../../../platform/env'
import {contactWritableSql} from '../../../platform/contact-state'
import {mailboxProofSql} from '../../identity/mailbox'
import {doNotWriteSql,type DoNotWrite} from '../do-not-write'
import {markId,optOutActions,ownTool,type OptOut,type Scope} from './model'

export const changesPage=100
/** One change, in the shape docs/AGENT-DOOR.md gives to every tool. */
export interface Change {
 id:string;change:'set'|'taken_back';scope:Scope
 address:string|null;address_proven:boolean;other_address?:string
 asked_at:string|null;changed_at:string
 source:{tool:string;reference:string|null}
 in_force:boolean;contact_id:string|null;conversation_id?:string;message_id?:string
}
/** `head` is the newest security log row a call may read, so reading twice gives one answer. */
export interface Head {row:number;id:string}

// The security log records each change in the write that made it, and nothing edits it. Its row order
// is the order in which the changes were committed, which their times are not.
const actions=[optOutActions.set,optOutActions.removed,optOutActions.newsletter].map(action=>`'${action}'`).join(',')
export async function changesHead(env:Env,projectId:string):Promise<Head>{
 return await env.DB.prepare('SELECT rowid row,id FROM audit_events WHERE +project_id=? ORDER BY rowid DESC LIMIT 1').bind(projectId).first<Head>()??{row:0,id:''}
}

interface PersonRow {contact_id:string|null;email:string|null;provided:string|null;proven:number;marked:number}
const personSql=(ct:string)=>`${ct}.id contact_id,lower(nullif(trim(${ct}.email),'')) email,lower(nullif(trim(json_extract(${ct}.metadata_json,'$.provided_email')),'')) provided,
 CASE WHEN ${ct}.id IS NULL THEN 0 ELSE ${mailboxProofSql(ct)} END proven,CASE WHEN ${ct}.id IS NULL THEN 0 ELSE ${doNotWriteSql(ct)} END marked`
const messageDate=(id:string)=>`(SELECT m.created_at FROM messages m WHERE m.id=${id})`

function change(row:PersonRow,{id,kind,scope,at,asked,mark}:{id:string;kind:Change['change'];scope:Scope;at:number;asked:number|null;mark:{message_id?:string;conversation_id?:string;tool?:string;reference:string|null}}):Change{
 const address=row.email??row.provided
 return {id,change:kind,scope,address,address_proven:!!row.email&&!!row.proven,...(row.provided&&row.provided!==address?{other_address:row.provided}:{}),
  asked_at:asked?new Date(asked).toISOString():null,changed_at:new Date(at).toISOString(),source:{tool:mark.tool??ownTool,reference:mark.reference},
  in_force:row.contact_id!==null&&(scope==='newsletter'||!!row.marked),contact_id:row.contact_id,
  ...(mark.message_id?{conversation_id:mark.conversation_id,message_id:mark.message_id}:{})}
}

/** Marks that stand although the security log no longer holds their entry, because the workspace keeps
 * its log for a limited time. Only a first read needs them. */
async function standing(env:Env,projectId:string,after:string){
 const live=`ct.project_id=?1 AND ${contactWritableSql('ct')}`
 const rows=(await env.DB.prepare(`WITH kept AS (
   SELECT ct.id contact,'everything' scope,json_extract(ct.metadata_json,'$.do_not_write') entry,'${optOutActions.set}' action FROM contacts ct WHERE ${live} AND json_extract(ct.metadata_json,'$.do_not_write') IS NOT NULL
   UNION ALL SELECT ct.id,'newsletter',o.value,'${optOutActions.newsletter}' FROM contacts ct,json_each(ct.metadata_json,'$.opt_outs') o WHERE ${live} AND json_extract(o.value,'$.scope')='newsletter'
  ),named AS (SELECT *,coalesce(json_extract(entry,'$.opt_out'),json_extract(entry,'$.id'),json_extract(entry,'$.message_id')||'.'||json_extract(entry,'$.at')) item FROM kept)
  SELECT named.*,${personSql('ct')},${messageDate("json_extract(named.entry,'$.message_id')")} written FROM named JOIN contacts ct ON ct.id=named.contact
  WHERE item>?2 AND NOT EXISTS(SELECT 1 FROM audit_events e WHERE e.project_id=?1 AND e.at=json_extract(entry,'$.at') AND e.action=named.action
   AND instr(e.detail_json,coalesce(json_extract(entry,'$.opt_out'),json_extract(entry,'$.id'),json_extract(entry,'$.message_id')))>0)
  ORDER BY item LIMIT ?3`).bind(projectId,after,changesPage+1).all<PersonRow&{scope:Scope;entry:string;item:string;written:number|null}>()).results
 return rows.map(row=>{
  const entry=JSON.parse(row.entry) as Partial<DoNotWrite>&{at:number;tool?:string;reference?:string;asked_at?:number}
  return change(row,{id:row.item,kind:'set',scope:row.scope,at:entry.at,asked:entry.asked_at??row.written,mark:{...entry,reference:entry.reference??row.item}})
 })
}

interface EventRow extends PersonRow {row:number;id:string;at:number;action:string;detail_json:string;wish:string|null;written:number|null}
async function logged(env:Env,projectId:string,after:number,head:Head){
 return (await env.DB.prepare(`SELECT e.rowid row,e.id,e.at,e.action,e.detail_json,${personSql('ct')},${messageDate("json_extract(e.detail_json,'$.message_id')")} written,
  (SELECT o.value FROM contacts kept,json_each(kept.metadata_json,'$.opt_outs') o WHERE kept.id IN (SELECT ct.id UNION SELECT same.id FROM contacts same WHERE same.project_id=ct.project_id
    AND lower(same.email) IN (lower(ct.email),lower(json_extract(ct.metadata_json,'$.provided_email')))) AND json_extract(o.value,'$.id')=json_extract(e.detail_json,'$.opt_out') LIMIT 1) wish
  FROM audit_events e LEFT JOIN contacts ct ON ct.project_id=e.project_id AND ${contactWritableSql('ct')}
   AND ct.id=coalesce((SELECT a.canonical_id FROM mailbox_contact_aliases a WHERE a.project_id=e.project_id AND a.contact_id=e.target_id),e.target_id)
  WHERE +e.project_id=? AND e.rowid>? AND e.rowid<=? AND e.action IN (${actions}) ORDER BY e.rowid LIMIT ?`).bind(projectId,after,head.row,changesPage+1).all<EventRow>()).results
}
function fromLog(row:EventRow):Change{
 const detail=JSON.parse(row.detail_json) as {message_id?:string;conversation_id?:string;opt_out?:string;tool?:string;marked_at?:number}
 const wish=row.wish?JSON.parse(row.wish) as OptOut:null,removed=row.action===optOutActions.removed
 const own=detail.message_id&&(!removed||detail.marked_at)?markId({message_id:detail.message_id,at:detail.marked_at??row.at}):null
 return change(row,{id:removed?row.id:detail.opt_out??own??row.id,kind:removed?'taken_back':'set',scope:row.action===optOutActions.newsletter?'newsletter':'everything',
  at:row.at,asked:wish?.asked_at??row.written,mark:{message_id:detail.message_id,conversation_id:detail.conversation_id,tool:detail.tool,reference:detail.opt_out?wish?.reference??null:own}})
}

const standingAfter='s.',loggedAfter='e.'
/** Null when the cursor's place in the log is gone: after a restore, or once retention removed it. */
export async function optOutChanges(env:Env,projectId:string,cursor:string|undefined,head:Head):Promise<{changes:Change[];more:boolean;cursor:string}|null>{
 if(!cursor||cursor.startsWith(standingAfter)){
  const found=await standing(env,projectId,cursor?.slice(standingAfter.length)??'')
  if(found.length){
   const changes=found.slice(0,changesPage)
   return {changes,more:true,cursor:found.length>changesPage?standingAfter+changes.at(-1)!.id:loggedAfter+'0.'}
  }
 }
 let after=0
 if(cursor?.startsWith(loggedAfter)){
  const [,row,id]=/^e\.(\d{1,15})\.(.{0,200})$/.exec(cursor)??[]
  after=Number(row)
  if(!row||after&&!await env.DB.prepare('SELECT 1 FROM audit_events WHERE rowid=? AND id=? AND project_id=?').bind(after,id,projectId).first())return null
 }else if(cursor&&!cursor.startsWith(standingAfter))return null
 const rows=await logged(env,projectId,after,head),page=rows.slice(0,changesPage),more=rows.length>changesPage
 const last=more?page.at(-1)!:head
 return {changes:page.map(fromLog),more,cursor:`${loggedAfter}${last.row}.${last.id}`}
}
