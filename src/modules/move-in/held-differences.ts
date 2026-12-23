import {NO_WORDS} from '../conversations/no-words'
import {noRequesterId} from '../customers/no-requester'
import {nativeId,tagKey} from './readers/common'
import {importedPriority} from './ticket-import'
import {sanitize} from './zendesk-source/sanitize'

/** What a file says about a ticket or comment that is already here, where it is not what stands here. Only names
 * leave this module, never a value. */

// The live pull and the split script clean links out of what they bring, and Zendesk gives a comment both with and
// without its markup. None of that is somebody changing the words.
const words=(value:unknown)=>typeof value==='string'?String(sanitize(value,{redacted:0})).replace(/\s+/g,' ').trim():null
/** A comment that a pull brought in earlier may hold a reference where it repeats a help article. The words around it decide. */
const reads=(here:string,there:string)=>{
 if(here===there)return true
 const [start,...rest]=here.split(/⟦k:[a-f0-9]{32}⟧/),end=rest.pop()
 if(end===undefined||!there.startsWith(start)||!there.endsWith(end))return false
 let at=start.length
 for(const part of rest){const found=there.indexOf(part,at);if(found<0)return false;at=found+part.length}
 return at<=there.length-end.length
}

/** Which of these comments, by the ID of their message or note here, now read otherwise in Zendesk or are shown to
 * other people there. One that is not here, or was erased here, is not among them. */
export async function rewrittenComments(db:D1Database,project:string,comments:{id:string;comment:any}[]){
 const given=new Map(comments.map(({id,comment})=>[id,comment])),ids=[...given.keys()],changed=new Set<string>()
 for(let start=0;start<ids.length;start+=500){
  const rows=(await db.prepare('SELECT n.id,n.content,1 open FROM json_each(?2) wanted CROSS JOIN messages n ON n.id=wanted.value AND n.project_id=?1 AND n.erased_at IS NULL UNION ALL SELECT n.id,n.content,0 open FROM json_each(?2) wanted CROSS JOIN move_in_notes n ON n.id=wanted.value AND n.project_id=?1').bind(project,JSON.stringify(ids.slice(start,start+500))).all<{id:string;content:string;open:number}>()).results
  for(const {id,content,open} of rows){
   const {plain_body,body,public:shown}=given.get(id),here=words(content)!,there=[plain_body,body].map(words).filter(value=>!!value) as string[]
   // One that came without text stands here as the line that says so, whichever files it names.
   const none=!here||here.startsWith(NO_WORDS),same=there.length?there.some(value=>reads(here,value)||none&&value.startsWith(NO_WORDS)):none&&(plain_body!==undefined||body!==undefined)
   if(typeof shown==='boolean'&&shown!==!!open||!same)changed.add(id)
  }
 }
 return changed
}

interface Here {id:string;subject:string|null;priority:string|null;contact_id:string|null;owner_id:string|null;group_id:string|null;tags:string;fields:string}
const list=(given:unknown)=>Array.isArray(given)?given:[],set=(values:unknown[])=>values.map(String).sort().join('\n')
/** A field nobody filled in is no value, whatever Zendesk writes for it. It also writes numbers as text. */
const sameField=(there:unknown,here:unknown)=>{const empty=(value:unknown)=>value===null||value===undefined||value===''||value===false||Array.isArray(value)&&!value.length
 return empty(there)||empty(here)?empty(there)&&empty(here):typeof here==='number'?Number(there)===here:set([there].flat())===set([here].flat())}

/** For each of these held tickets, the fields in which the file's copy is not the ticket here. A later file leaves
 * them as they are. An assignee and a group are compared as they were when the ticket came in. */
export async function ticketDifferences(db:D1Database,project:string,tickets:{id:string;ticket:any}[]){
 const conversation=(id:string)=>nativeId(project,'zendesk','conversation',id),field=(id:unknown)=>nativeId(project,'zendesk','field',String(id))
 const named=JSON.stringify([...new Set(tickets.flatMap(({ticket})=>list(ticket.custom_fields).map(item=>field(item?.id))))])
 const known=new Set((await db.prepare('SELECT f.id FROM json_each(?2) wanted CROSS JOIN ticket_fields f ON f.id=wanted.value AND f.project_id=?1').bind(project,named).all<{id:string}>()).results.map(row=>row.id))
 const rows=(await db.prepare(`SELECT c.id,c.subject,c.priority,c.contact_id,json_extract(o.source_json,'$.ownership.ownerId') owner_id,json_extract(o.source_json,'$.ownership.groupId') group_id,
  (SELECT json_group_array(t.normalized_name) FROM conversation_tags ct JOIN workspace_tags t ON t.id=ct.tag_id AND t.project_id=ct.project_id WHERE ct.project_id=?1 AND ct.conversation_id=c.id) tags,
  (SELECT json_group_object(v.field_id,json(v.value_json)) FROM ticket_field_values v WHERE v.project_id=?1 AND v.conversation_id=c.id) fields
  FROM json_each(?2) wanted CROSS JOIN conversations c ON c.id=wanted.value AND c.project_id=?1 CROSS JOIN move_in_origins o ON o.project_id=?1 AND o.target_kind='conversation' AND o.target_id=c.id`)
  .bind(project,JSON.stringify(tickets.map(({id})=>conversation(id)))).all<Here>()).results
 const here=new Map(rows.map(row=>[row.id,row])),source=(id:unknown)=>id===null||id===undefined?null:String(id)
 return new Map(tickets.map(({id,ticket}):[string,string[]]=>{
  const row=here.get(conversation(id));if(!row)return [id,[]]
  const held=JSON.parse(row.fields) as Record<string,unknown>,differs:Record<string,boolean>={
   subject:words(ticket.subject??'')!==words(row.subject??''),
   priority:importedPriority(ticket.priority,[])!==row.priority,
   requester:(source(ticket.requester_id)===null?noRequesterId(project):nativeId(project,'zendesk','contact',String(ticket.requester_id)))!==row.contact_id,
   assignee:source(ticket.assignee_id)!==row.owner_id,
   group:source(ticket.group_id)!==row.group_id,
   tags:set([...new Set(list(ticket.tags).filter(tag=>typeof tag==='string'&&tag.trim()).map(tagKey))])!==set(JSON.parse(row.tags)),
  }
  for(const item of list(ticket.custom_fields))if(known.has(field(item?.id))&&!sameField(item.value,held[field(item.id)]))differs[`custom_field:${item.id}`]=true
  return [id,Object.keys(differs).filter(name=>differs[name])]
 }))
}
