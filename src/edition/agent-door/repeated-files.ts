import type {Actor,Env} from '../../platform/env'
import type {AgentFile} from '../../modules/agent-files/store'
import {agentMessageMailSql,mailNotSentSql,mailUnclearSql,recordedMessageMail} from '../../modules/integrations/message-mail-status'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {fileIdsOf} from './files-with-mail'

type MailFile=Pick<AgentFile,'id'|'object_key'|'filename'|'size'>
type SentFile=MailFile&{uploaded_by:string}
export interface EarlierMail {files:string;unclear:number;mail:string|null}
export type RepeatCheck=Awaited<ReturnType<typeof repeatCheck>>

const unavailable=()=>new ToolRefusal('file_identity_unavailable',undefined,{uncertain:true,
 reason:'The bytes of a file could not be verified. Nothing was sent. Check the earlier mail with the owner before writing again.'})

/** R2 keeps the SHA-256 supplied on upload even after the agent_files row has become media.
 * Ordinary ticket uploads can lack that checksum. Hash their stored bytes one file at a time. */
async function fingerprint(env:Env,file:MailFile){
 try{
  const object=await env.FILES.head(file.object_key)
  if(!object||object.size!==file.size)throw unavailable()
  let hash=object.checksums.sha256
  if(!hash){
   const stored=await env.FILES.get(file.object_key)
   if(!stored||stored.size!==file.size)throw unavailable()
   hash=await crypto.subtle.digest('SHA-256',await stored.arrayBuffer())
  }
  return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('')
 }catch{throw unavailable()}
}

/** Sort whole tuples so two files of one name retain both their fingerprints, in either upload order. */
async function identities(env:Env,files:readonly (MailFile&{sha256?:string})[]){
 const result:string[]=[]
 for(const file of files)result.push(JSON.stringify([file.filename,file.size,file.sha256??await fingerprint(env,file)]))
 return JSON.stringify(result.sort())
}

/** A refusal of every copy or a complete bounce is known. Mixed, queued or missing evidence
 * must not become either an invitation to send again or a claim that the mail went out. */
function outcome(value:string|null){
 const mail=recordedMessageMail(value)
 if(!mail)return 'unclear'
 const {accepted_copies:accepted=0,delivery,state,requester_copy}=mail
 if(!accepted&&['failed','recipient_changed','recipient_unverified','rate_limited','consent_refused','mail_changed'].includes(state))return 'failed'
 if(state!=='sent'||!accepted)return 'unclear'
 if(delivery?.state==='bounced'&&delivery.bounced===accepted)return 'failed'
 if(delivery&&delivery.state!=='delivered'||!requester_copy?.accepted)return 'unclear'
 return 'accepted'
}

const attached='FROM media f WHERE f.project_id=sent.project_id AND f.conversation_id=sent.conversation_id AND f.message_id=sent.id'
const unclear=mailUnclearSql('sent.id')
const status=`(SELECT ${agentMessageMailSql} FROM messages m WHERE m.id=sent.id AND m.project_id=sent.project_id)`
const sentFiles=`(SELECT json_group_array(json_object('id',f.id,'filename',f.filename,'size',f.size,'object_key',f.object_key,'uploaded_by',f.uploaded_by)) ${attached})`

/** Both kinds of mail use the same comparison. The sender and recipient checks on new uploads precede
 * this lookup. Consumed ids can refer only to this sponsor's exact files on the earlier message. */
export async function repeatCheck(env:Env,actor:Actor,args:Record<string,unknown>,files:AgentFile[]|null,media:MailFile[]=[]){
 const ids=[...fileIdsOf(args),...(args.media_ids??[]) as string[]]
 const proposed=[...(files??[]),...media],consumed=proposed.length!==ids.length
 // Check again when executing a yes. A missing or replaced object cannot take the approved file's place.
 for(const file of files??[])if(await fingerprint(env,file)!==file.sha256)throw unavailable()
 let wanted:string|undefined
 return {
  hasFiles:ids.length>0,
  columns:ids.length?`${sentFiles} files,${status} mail,0 unclear`:`'[]' files,NULL mail,${unclear} unclear`,
  where:ids.length?`EXISTS(SELECT 1 ${attached})`:`(${unclear} OR NOT EXISTS(SELECT 1 ${attached}) AND NOT ${mailNotSentSql('sent.id')})`,
  async match(row:EarlierMail){
   if(!ids.length)return row.unclear?'unclear':'same'
   const prior=JSON.parse(row.files) as SentFile[]
   if(consumed&&(prior.length!==ids.length||!prior.every(file=>file.uploaded_by===actor.id&&ids.includes(file.id))))return null
   const state=outcome(row.mail)
   if(state==='failed')return null
   if(state==='unclear')return 'unclear'
   if(prior.length!==ids.length)return null
   if(!consumed&&prior.some(old=>!proposed.some(file=>file.filename===old.filename&&file.size===old.size)))return null
   const sent=await identities(env,prior)
   if(consumed)return 'same'
   wanted??=await identities(env,proposed)
   return sent===wanted?'same':null
  },
 }
}
