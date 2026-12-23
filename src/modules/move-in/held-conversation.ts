import type {Env} from '../../platform/env'
import type {SourceRecord} from '../import-kit/src/types'
import {nativeId,object,sourceId,sourceRecord,time} from './readers/common'
import {freshdeskState} from './readers/freshdesk-mapping'
import {prepareMapping} from './readers/normalise'
import {spoken} from './readers/reply'
import {rewrittenComments} from './held-differences'
import {recordKey} from './types'
import type {EarlierFiles} from './door/earlier-files'
import {heldTickets,presentReplies,type HeldTicket} from './held-ticket'
import {newestStates} from './status-order'
import {sourceCategory} from './ticket-state'
import {TICKET_STATUS,ticketStatusRecord} from './ticket-status'

/** The desks whose conversations are read here. The conversation is one record there, whole, each time it is read. */
export type HeldDesk='intercom'|'freshdesk'
interface Said {state:string;at:number;asked?:number;parts:{id:string;at:number;payload:Record<string,unknown>}[]}
const latest=(times:number[])=>times.length?Math.max(...times):undefined

/** What the conversation says there now, or null when it is not whole: that one is left for the ordinary review,
 * which refuses it by name, so a message missing from the file is never passed over in silence. */
function said(desk:HeldDesk,p:any):Said|null{
 try{
  const intercom=desk==='intercom',format=intercom?'unix':'iso',at=time(p.updated_at,format),list=intercom?p.conversation_parts?.conversation_parts:p.conversations
  if(!Array.isArray(list)||!list.every(object))return null
  if(intercom&&(p.conversation_parts.type!=='conversation_part.list'||Object.hasOwn(p.conversation_parts,'total_count')&&p.conversation_parts.total_count!==list.length))return null
  const state=intercom?p.state:p.deleted===true?'deleted':freshdeskState(p)
  if(!sourceCategory(desk,state)||!intercom&&(!Number.isSafeInteger(p.status)||p.status<2))return null
  const person=String(intercom?p.contacts?.contacts?.[0]?.id:p.requester_id)
  const asks=(part:any)=>intercom?part.part_type!=='note'&&['contact','user','lead'].includes(part.author?.type)&&String(part.author.id)===person
   :part.private===false&&part.incoming!==false&&String(part.user_id)===person
  const parts=list.filter(part=>!intercom||part.part_type==='note'||spoken(part))
  return {state,at,asked:latest(parts.filter(asks).map(part=>time(part.created_at,format))),
   parts:parts.map(part=>({id:sourceId(part.id,desk),at:time(part.created_at,format),payload:{...part,...(intercom?{type:'ticket_comment'}:{}),ticket_id:p.id}}))}
 }catch{return null}
}

/** The first message, which each service keeps apart from the others, as one more part of the conversation. */
const opening=(desk:HeldDesk,p:any)=>desk==='intercom'?{sid:`source:${p.source?.id}`,payload:{...p.source,part_type:'comment',created_at:p.created_at,ticket_id:p.id}}
 :{sid:`description:${p.id}`,payload:{body:p.description,body_text:p.description_text,private:false,created_at:p.created_at,attachments:p.attachments,ticket_id:p.id}}
/** What somebody wrote. A picture in it has a link that the service signs again in every copy, and only some messages
 * here have a line that names a file left there. */
const spokenWords=(value:string)=>value.replace(/(https?:\/\/[^\s?#)\]"'<>]+)\?[^\s)\]"'<>]*(?:signature|expires|token)=[^\s)\]"'<>]*/gi,'$1').replace(/(?:^|\s+)File left in (?:Intercom|Freshdesk): [^\n]*$/,'').replace(/\s+/g,' ').trim()
/** Which of these messages, by their ID here, read otherwise there now. The reader says what each would be here today. */
async function rewrittenParts(env:Env,project:string,desk:HeldDesk,parts:{target:string;payload:any}[]){
 if(!parts.length)return new Set<string>()
 // Who wrote it is not asked here, so an author the file leaves out hides no change.
 const record=(kind:string,id:string,payload:any)=>sourceRecord(desk,kind,id,payload,'later-file','',1),author=desk==='intercom'?{author:{type:'admin',id:'1'}}:{user_id:1}
 const {effects}=await prepareMapping({projectId:project,actorId:'',vendor:desk,source:{records:[record('contact','1',{id:1}),...parts.map(({payload},index)=>record('ticket_comment',String(index),{...payload,id:1,...author}))],artifacts:[],diagnostics:[]},tagIds:new Map()})
 const there=new Map(parts.flatMap(({target},index)=>{
  const tables=(effects.get(`ticket_comment/${index}`)?.[0]?.value as any)?.tables,line=tables?.messages?.[0]??tables?.move_in_notes?.[0]
  return line?[[target,{plain_body:String(line.content),public:!!tables.messages?.length}] as const]:[]}))
 const changed=await rewrittenComments(env.DB,project,[...there].map(([id,comment])=>({id,comment})))
 if(changed.size)for(const {id,content,open} of (await env.DB.prepare('SELECT n.id,n.content,1 open FROM json_each(?2) wanted CROSS JOIN messages n ON n.id=wanted.value AND n.project_id=?1 UNION ALL SELECT n.id,n.content,0 FROM json_each(?2) wanted CROSS JOIN move_in_notes n ON n.id=wanted.value AND n.project_id=?1').bind(project,JSON.stringify([...changed])).all<{id:string;content:string;open:number}>()).results){
  const now=there.get(id)!;if(now.public===!!open&&spokenWords(content)===spokenWords(now.plain_body))changed.delete(id)
 }
 return changed
}

/** A later file may carry a conversation whole again, as the API gives it. One that changed since its import is read as
 * its news: the messages and notes that are not here yet, oldest first, each a reply of its own, and its state there.
 * Nothing else of it is touched, so what somebody changed here stays. An old message that reads otherwise there now is
 * given too: the review names it, and it stays as it is here. `refused` holds that for the first message, which no
 * record of its own can bring. The links Intercom signs for its files are new in every copy. A conversation that says nothing new is
 * reported as that, and nothing of it is written. */
export async function readHeldConversations(env:Env,project:string,desk:HeldDesk,records:SourceRecord[],conflicts:ReadonlySet<string>,earlier:EarlierFiles|undefined):Promise<{records:SourceRecord[];same:SourceRecord[];refused:SourceRecord[]}>{
 const kind=desk==='intercom'?'conversation':'ticket',same:SourceRecord[]=[],refused:SourceRecord[]=[]
 const changed=new Map(records.filter(record=>record.kind===kind&&!conflicts.has(recordKey(record))&&earlier?.claim(record)?.source_hash!==record.payloadHash)
  .flatMap(record=>{const now=said(desk,record.payload);return now?[[record.sourceId,now] as const]:[]}))
 const held=changed.size?await heldTickets(env.DB,project,[...changed.keys()],desk):new Map<string,HeldTicket>()
 if(!held.size)return {records,same,refused}
 const conversation=(id:string)=>nativeId(project,desk,'conversation',id),target=(id:string,part:string)=>nativeId(project,desk,'message',`${id}:${part}`)
 const present=await presentReplies(env.DB,project,[...held.keys()].flatMap(id=>changed.get(id)!.parts.map(part=>target(id,part.id))))
 const newest=await newestStates(env.DB,project,[...held.keys()].map(conversation))
 const from=(origin:SourceRecord,kind:string,id:string,payload:any)=>sourceRecord(desk,kind,id,payload,origin.location.artifact,origin.artifactHash,origin.location.row??1,origin.location.pointer)
 const again=records.filter(record=>record.kind===kind&&held.has(record.sourceId)),first=new Map(again.map(record=>{const {sid,payload}=opening(desk,record.payload);return [record.sourceId,{sid,target:target(record.sourceId,sid),payload}]}))
 const rewritten=await rewrittenParts(env,project,desk,[...first.values(),...again.flatMap(({sourceId})=>changed.get(sourceId)!.parts.map(part=>({target:target(sourceId,part.id),payload:part.payload})).filter(part=>present.has(part.target)))])
 // The file may also give a message on a line of its own.
 const alone=new Set(records.filter(record=>record.kind==='ticket_comment').map(record=>{const {ticket_id,id}=record.payload as any;return `${ticket_id}:${id}`}))
 return {same,refused,records:records.flatMap(record=>{
  const now=record.kind===kind&&held.has(record.sourceId)?changed.get(record.sourceId):undefined
  if(!now)return [record]
  const news=now.parts.filter(part=>{const id=target(record.sourceId,part.id);return !alone.has(`${record.sourceId}:${part.id}`)&&(!present.has(id)||rewritten.has(id))}).sort((a,b)=>a.at-b.at),{sid,target:opened}=first.get(record.sourceId)!,began=rewritten.has(opened)?sid:undefined
  if(!news.length&&!began&&held.get(record.sourceId)!.source_state===now.state&&now.at<=(newest.get(conversation(record.sourceId))??0)){
   same.push(from(record,`${kind}_unchanged_there`,record.sourceId,{id:record.sourceId,copy:record.payloadHash}));return []
  }
  const iso=(at:number)=>new Date(at).toISOString(),status=ticketStatusRecord((record.payload as any).id,now.state,iso(now.at),now.asked===undefined?undefined:iso(now.asked))
  const state=from(record,TICKET_STATUS,String(status.id),desk==='intercom'?{...status,type:TICKET_STATUS}:status)
  if(began)refused.push(from(record,'ticket_comment',`${record.sourceId}:${began}`,{ticket_id:record.sourceId,id:began,copy:record.payloadHash}))
  return [...news.map(part=>from(record,'ticket_comment',`${record.sourceId}:${part.id}`,part.payload)),state]
 })}
}
