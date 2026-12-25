import type {MappingInput,PreparedMapping} from '../types'
import {recordKey} from '../types'
import {nativeId,tagKey,time} from './common'
import {completeNativeValue} from '../targets'
import {suppliedAttachments} from '../supplied-attachments'
import {noRequesterId} from '../../customers/no-requester'
import {TICKET_STATUS} from '../ticket-status'
import {statusTarget} from '../status-order'

/** Customer senders are inert contacts. Historical mailbox messages are never
 * native admissions: only the reviewed import journal writes these rows. */
export async function prepareMailbox({projectId,source,tagIds}:MappingInput):Promise<PreparedMapping>{
 const result:PreparedMapping={known:new Set(),effects:new Map(),rejections:new Map(),omissions:new Map()},people=new Map(source.records.filter(r=>r.kind==='contact').map(r=>[r.sourceId,r.payload as any])),id=(kind:string,sid:string)=>nativeId(projectId,'mailbox',kind,sid)
 /** One message as the rows it owns. A message with no customer as its sender was written by the business:
  * a mailbox that is followed names who, an earlier history file does not. */
 const message=(tables:Record<string,any[]>,m:any,mailbox:string,conversation:string,mid:string,more:Record<string,unknown>)=>{
  const teamReply=m.sender_id===null,person=people.get(m.sender_id)
  if(!teamReply&&!person)throw new Error('mailbox_history_sender_missing')
  const when=time(m.created_at,'iso'),actorId=teamReply?id('team',mailbox):id('contact',m.sender_id)
  const author=teamReply?{id:actorId,name:m.author_name??'Unknown source author',role:'operator'}:{id:m.sender_id,name:person.name,email:person.email,role:'contact'}
  ;(tables.messages??=[]).push({id:mid,project_id:projectId,conversation_id:conversation,local_id:`import:${m.id}`,actor_id:actorId,actor_role:author.role,content:m.content,...more,created_at:when,citations_json:'[]'})
  ;(tables.move_in_message_sources??=[]).push({message_id:mid,project_id:projectId,author_json:JSON.stringify(author),source_id:m.id,source_time:JSON.stringify(m.created_at),time_provenance:'source'})
  return when
 }
 for(const record of source.records){const p=record.payload as any,key=recordKey(record),tables:Record<string,any[]>={},source:Record<string,unknown>={vendor:'mailbox',kind:record.kind,id:record.sourceId,provider:p.provider??null,mailbox:p.mailbox??null};let kind=record.kind,target=id(kind,record.sourceId)
  try{
   if(kind==='tag-name'){kind='tag';target=tagIds.get(record.sourceId)||id('tag',record.sourceId);if(tagIds.has(record.sourceId)){result.effects.set(key,[]);continue}tables.workspace_tags=[{id:target,project_id:projectId,name:p.name,normalized_name:record.sourceId}]}
   else if(kind==='contact'){
    tables.contacts=[{id:target,project_id:projectId,name:p.name,email:p.email,external_id:`import:mailbox:${record.sourceId}`,created_at:0,is_verified:0,metadata_json:'{"mailbox_history":true}'}]
    tables.context_subjects=[{project_id:projectId,subject_id:target,consent:0,revision:0,help_types:'[]',bot_enabled:0}]
   }else if(kind==='conversation'){
    if(!Array.isArray(p.messages)||!p.messages.length)throw new Error('mailbox_history_messages_required')
    const left:string[]=[],created=time(p.messages[0].created_at,'iso'),updated=time(p.messages.at(-1).created_at,'iso'),state=p.state??'closed'
    tables.messages=[];tables.move_in_message_sources=[];tables.media=[];tables.move_in_attachment_bytes=[]
    for(const [index,m] of p.messages.entries()){
     const mid=id('message',m.id),when=message(tables,m,p.mailbox,target,mid,{revision:index+1})
     const files=m.attachments?.filter((file:any)=>file.base64!=null)
     for(const file of m.attachments??[])if(file.base64==null)left.push('mailbox_file_left_behind:'+file.name)
     suppliedAttachments({vendor:'mailbox',attachments:files,projectId,conversationId:target,messageId:mid,visible:true,when,tables,omissions:[]})
    }
    tables.conversations=[{id:target,project_id:projectId,contact_id:p.requester_id===null?noRequesterId(projectId):id('contact',p.requester_id),revision:p.messages.length,last_message_id:tables.messages.at(-1).id,assigned_to:null,resolved_at:state==='open'?null:updated,created_at:created,updated_at:updated}]
    tables.move_in_conversations=[{conversation_id:target,project_id:projectId,vendor:'mailbox',source_id:record.sourceId,subject:p.subject,source_state:state,source_channel:'email'}]
    tables.conversation_tags=[...new Set<string>((p.tags||[]).map(tagKey))].map(name=>({project_id:projectId,conversation_id:target,tag_id:tagIds.get(name)||id('tag',name)}))
    if(left.length)result.omissions.set(key,left)
    if(p.updated_at)source.updated_at=p.updated_at
   }else if(kind==='ticket_comment'){
    // A later message of a mailbox that is followed joins the conversation an earlier read brought in.
    const conversation=id('conversation',p.ticket_id)
    kind='reply';target=id('message',record.sourceId);source.conversation=conversation
    message(tables,p,p.mailbox,conversation,target,{intent_hash:null,bucket_id:null,erased_at:null})
   }else if(kind===TICKET_STATUS){
    const conversation=id('conversation',p.ticket_id)
    kind='status';target=statusTarget(conversation,record.sourceId)
    Object.assign(source,{conversation,status:p.status,at:time(p.updated_at,'iso'),...(p.customer_at?{asked:time(p.customer_at,'iso')}:{})})
   }else throw new Error('unsupported_mailbox_history_record')
   result.effects.set(key,[{targetKind:kind,targetId:target,value:completeNativeValue(kind,{tables,source}) as any}])
  }catch(error){result.effects.set(key,[]);result.rejections.set(key,error instanceof Error?error.message:'mailbox_history_mapping_failed')}
 }
 return result
}
