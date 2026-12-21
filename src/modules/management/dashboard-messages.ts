import {transcriptFilesSql} from '../conversations/public-files'
import {channelStatuses} from '../support-channels/presentation'
import {recordedMessageMail,recordedMessageMailSql} from '../integrations/message-mail-status'
import type {Env} from '../../platform/env'
import {emailConfigured,emailExplicitlyOff} from '../integrations/email-provider'
import {localMailOrigin} from '../../edition/local-mail/configuration'
import {messageNotificationRecipients,type NotificationContact} from '../integrations/notification-recipients'
import {notificationContactsSql} from '../integrations/notification-contacts'
import {iso,person} from './dashboard-data'

/** Hydrate an already authorized set. One JSON bind keeps large transcripts
 * within D1's parameter limit without a query for each message or author. */
export async function messagesData(env:Env,rows:any[],channels?:ReadonlyMap<string,string|undefined>){
 if(!rows.length)return []
 const channelStatus=await channelStatuses(env,rows,channels)
 const ids=JSON.stringify(rows.map(row=>row.id))
 const selected='SELECT value FROM json_each(?)'
 const actors=(admitted:(row:any)=>boolean)=>JSON.stringify([...new Set(rows.filter(admitted).map(row=>row.actor_id).filter(id=>id!==null&&id!==undefined))])
 const mailRows=rows.filter(row=>!['contact','system'].includes(row.actor_role)&&!row.erased_at),mailIds=JSON.stringify(mailRows.map(row=>row.id))
 const suppressed=!!localMailOrigin(env)&&!emailExplicitlyOff(env),configured=emailConfigured(env),resolveRecipients=!!mailRows.length&&configured&&!suppressed
 const data=await env.DB.batch<any>([
  // Read through the values the (whole `messages`) rows hold, never by reading the messages again.
  env.DB.prepare(`SELECT held.value->>0 message_key,s.*,op.agent_id business_agent_id,op.agent_name,op.sponsor_name,op.approvers_json
   FROM json_each(?) held LEFT JOIN move_in_message_sources s ON s.message_id=held.value->>0 AND s.project_id=held.value->>1
   LEFT JOIN message_authorship a ON a.message_id=held.value->>0 AND a.project_id=held.value->>1 AND a.source_kind='business-agent'
   LEFT JOIN h2h_agent_operations op ON op.id=a.source_id AND op.project_id=a.project_id`).bind(JSON.stringify(rows.map(row=>[row.id,row.project_id]))),
  env.DB.prepare('SELECT u.id,u.name,s.avatar_url FROM json_each(?) held CROSS JOIN users u ON u.id=held.value LEFT JOIN user_settings s ON s.user_id=u.id').bind(actors(row=>row.actor_role!=='contact')),
  env.DB.prepare("SELECT c.id,c.name,c.email,json_extract(c.metadata_json,'$.is_erased') is_erased FROM json_each(?) held CROSS JOIN contacts c ON c.id=held.value").bind(actors(row=>row.actor_role==='contact')),
  env.DB.prepare(`${transcriptFilesSql} AND f.message_id IN (${selected})`).bind(ids),
  env.DB.prepare(`SELECT m.id message_id,json_extract(e.payload,'$.reader_id') reader_id,json_extract(e.payload,'$.reader_role') reader_role,e.created_at read_at FROM messages m JOIN context_tracked_events e ON e.project_id=m.project_id AND json_valid(e.payload) AND json_extract(e.payload,'$.message_id')=m.id WHERE m.id IN (${selected}) AND e.type='MESSAGE_READ' ORDER BY e.rowid`).bind(ids),
  ...(mailRows.length?[
   env.DB.prepare(`SELECT m.id,${recordedMessageMailSql} recorded_mail,s.is_enabled,u.email sender_email,EXISTS(SELECT 1 FROM legacy_import_state imported WHERE imported.target_table=\'messages\' AND imported.target_key=m.id) legacy_history FROM messages m LEFT JOIN email_settings s ON s.project_id=m.project_id LEFT JOIN users u ON u.id=m.actor_id WHERE m.id IN (${selected})`).bind(mailIds),
   ...(resolveRecipients?[env.DB.prepare(`SELECT m.id message_id,ct.* FROM messages m JOIN (${notificationContactsSql}) ct ON ct.conversation_id=m.conversation_id AND ct.notification_project_id=m.project_id WHERE m.id IN (${selected})`).bind(mailIds)]:[])
  ]:[]),
 ])
 const byId=(values:any[])=>new Map(values.map(row=>[String(row.id),row]))
 const provenance=new Map(data[0].results.map(row=>[String(row.message_key),row])),agents=byId(data[1].results),contacts=byId(data[2].results)
 const mail=byId(mailRows.length?data[5].results:[]),reads=new Map<string,{read_by_contacts:Record<string,string>;read_by_agents:Record<string,string>}>()
 const recipients=new Map<string,NotificationContact[]>()
 for(const {message_id,...contact} of resolveRecipients?data[6].results:[]){const key=String(message_id);if(!recipients.has(key))recipients.set(key,[]);recipients.get(key)!.push(contact)}
 for(const receipt of data[4].results){
  const key=String(receipt.message_id)
  if(!reads.has(key))reads.set(key,{read_by_contacts:{},read_by_agents:{}})
  const role=receipt.reader_role==='contact'?'read_by_contacts':receipt.reader_role==='operator'?'read_by_agents':null
  if(role)reads.get(key)![role][String(receipt.reader_id)]=new Date(Number(receipt.read_at)).toISOString()
 }
 const media=new Map<string,any[]>()
 for(const {message_id,...item} of data[3].results){const key=String(message_id);if(!media.has(key))media.set(key,[]);media.get(key)!.push(item)}
 return rows.map(row=>{
  const evidence=provenance.get(String(row.id)),origin=evidence?.message_id?evidence:null
  const sourceAuthor=origin?JSON.parse(origin.author_json):null
  const preparedBy=evidence?.business_agent_id?{agent:evidence.agent_name,sponsor:evidence.sponsor_name,approvers:JSON.parse(evidence.approvers_json)}:null
  // The workspace's away reply (away-reply.ts) has no teammate author and is never emailed.
  const agent=preparedBy?person({id:`business-agent:${evidence.business_agent_id}`,name:`${preparedBy.agent} for ${preparedBy.sponsor}`}):row.actor_role==='contact'?null:row.actor_role==='system'?person({id:row.actor_id,name:'Away reply'}):person(agents.get(String(row.actor_id)))
  const attempt:any=mail.get(String(row.id))
  // Keep the durable mail-status precedence, including suppressed development
  // mail and unknown delivery. Reads never ask the provider to do work.
  const emailStatus=origin||attempt?.legacy_history||row.actor_role==='contact'||row.actor_role==='system'||row.erased_at?null:suppressed?{state:'suppressed'}:attempt?.recorded_mail?recordedMessageMail(attempt.recorded_mail):!configured?{state:'not_configured'}:attempt?.is_enabled===0?{state:'disabled'}:{state:messageNotificationRecipients(recipients.get(String(row.id))||[],attempt?.sender_email?{id:row.actor_id,email:attempt.sender_email}:undefined,preparedBy?'business-agent':row.actor_role).state}
  return {...row,...(preparedBy?{prepared_by:preparedBy}:{}),...(reads.get(String(row.id))||{read_by_contacts:{},read_by_agents:{}}),email_status:channelStatus.has(String(row.id))?null:emailStatus,channel_status:channelStatus.get(String(row.id))??null,created_at:iso(row.created_at),source_time_provenance:origin?.time_provenance,source_author:sourceAuthor,bucket_id:row.bucket_id||row.conversation_id,agent:sourceAuthor&&sourceAuthor.role!=='contact'?person({id:row.actor_id,name:sourceAuthor.name||'Imported author',role:sourceAuthor.role,historical:true}):agent,agent_id:sourceAuthor&&sourceAuthor.role!=='contact'?row.actor_id:agent?.id,contact_id:row.actor_role==='contact'?row.actor_id:null,contact:row.actor_role==='contact'?person(contacts.get(String(row.actor_id))):null,media:(media.get(String(row.id))||[]).map(m=>({...m,filename_original:m.filename,url:`/api/conversations/${row.conversation_id}/media/${m.id}`,preview_url:`/api/conversations/${row.conversation_id}/media/${m.id}`,aggregate_type:m.content_type.startsWith('image/')?'image':'file'}))}
 })
}
