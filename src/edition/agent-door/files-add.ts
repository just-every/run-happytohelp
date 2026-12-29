import {HTTPException} from 'hono/http-exception'
import type {Actor,Env} from '../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import {contactWritable} from '../../platform/contact-state'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {requireDestinationScope} from '../../modules/access/destination-scope'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {emailAddress} from '../../modules/integrations/inbound-routing'
import {acceptedKinds,kindOfName,maxFileBytes,plainName,sizeWords} from '../../modules/agent-files/kinds'
import {agentFileKey,agentFiles,fileWaits,maxWaiting} from '../../modules/agent-files/store'
import {ToolRefusal,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {actorFor} from './read'
import {targetId} from './input'
import {invalidArgument} from './refusals'
import {seesPeople} from './requester'
import {sentBefore,sentBeforeSchema} from './sent-before'

export const FILE_TOOL='happytohelp.files.add'
/** Several mails that wait, on one page (together.ts). */
export const TOGETHER_PATH='/agents/together'
export const filePath=(id:string)=>'/agents/files/'+id
interface Whom {contactId:string|null;email:string|null;target:{kind:string;id:string}|null}

/** Whom the file is for: the requester of a ticket, somebody who is here, or an address that is not here yet. */
async function whom(env:Env,actor:Actor,given:string):Promise<Whom>{
 const value=given.trim(),address=emailAddress(value)
 const ticket=address?null:await env.DB.prepare(`SELECT c.id,c.contact_id FROM conversations c WHERE c.id=? AND c.project_id=? AND ${ticketScopeSql('?')} AND ${contactAvailableSql()}`).bind(value,actor.projectId,actor.id).first<{id:string;contact_id:string}>()
 if(ticket)return {contactId:ticket.contact_id,email:null,target:{kind:'conversation',id:ticket.id}}
 // As for a first message (start.ts), which is the only other way to them.
 try{await requireDestinationScope(env,actor,null)}catch(error){if(error instanceof HTTPException)throw new ToolRefusal('permission_denied');throw error}
 if(address){
  const here=await env.DB.prepare(`SELECT id FROM contacts WHERE project_id=? AND lower(email)=? AND ${contactWritable} LIMIT 2`).bind(actor.projectId,address).all<{id:string}>()
  return {contactId:here.results.length===1?here.results[0]!.id:null,email:address,target:null}
 }
 const contact=await env.DB.prepare(`SELECT id FROM contacts WHERE project_id=? AND id=? AND ${contactWritable}`).bind(actor.projectId,value).first<{id:string}>()
 if(contact)return {contactId:contact.id,email:null,target:{kind:'contact',id:contact.id}}
 throw new ToolRefusal('not_found',undefined,{reason:'for: no ticket, person or email address like this is here. Give the id of the ticket you answer, or the contact id or email address of the person you write to'})
}

function checked(args:Record<string,unknown>){
 const filename=String(args.filename),size=Number(args.size),kind=kindOfName(filename)
 if(!plainName(filename))throw invalidArgument('filename','the plain name of one file, without a folder and without characters that hide or turn round what is shown','bill-2031.pdf')
 if(!kind)throw new ToolRefusal('file_type_refused',undefined,{reason:`filename: a mail from here takes ${acceptedKinds} files, and the ending of the name has to say which. Save this one as a PDF first`})
 if(size>maxFileBytes)throw new ToolRefusal('file_too_large',undefined,{reason:`size: this file has ${sizeWords(size)}. A mail from here takes files of up to ${sizeWords(maxFileBytes)} each. Save it smaller first`})
 return {filename,size,kind,sha256:String(args.sha256).toLowerCase()}
}

/** Announces a file: its name, its size and the fingerprint of its bytes. The bytes themselves follow at the address in the answer, so
 * that no agent has to write them out. Only bytes with this fingerprint are taken there, once (files-door.ts). */
export function filesTool(env:Env):ToolDefinition{
 async function own(args:Record<string,unknown>,ctx:ToolContext){
  if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
  const actor=await actorFor(env,ctx,'conversations.reply'),file=checked(args)
  return {actor,file,person:await whom(env,actor,String(args.for))}
 }
 const answer=(ctx:ToolContext,id:string,earlier:Awaited<ReturnType<typeof sentBefore>>)=>{
  const url=ctx.origin+filePath(id)
  return {file:{id,state:'waits_for_its_bytes',upload_url:url,upload:`curl -sS -T PATH_OF_THE_FILE ${url}`,
   next:'Run that command with the path of the file on your computer, or PUT its bytes there in another way. It needs no key. When the answer says ready, name this id in file_ids of your reply or first message. A file that goes with no mail is deleted after a day.'},earlier_mails:earlier}
 }
 const execute=async(args:Record<string,unknown>,ctx:ToolContext,fence?:{sql:string;values:(string|number|null)[]})=>{
  const {actor,file,person}=await own(args,ctx),authority=await agentAuthority(env,actor,ctx,FILE_TOOL,'conversations.reply'),guard=authority[nativeAgentAuthority]
  if(fence){guard.sql+=' AND ('+fence.sql+')';guard.params.push(...fence.values)}
  const id=ctx.operationId,now=Date.now(),earlier=await sentBefore(env,actor,file,person,seesPeople(ctx))
  const added=await env.DB.prepare(`INSERT INTO agent_files(id,project_id,added_by,agent_id,contact_id,email,object_key,filename,content_type,size,sha256,created_at,expires_at)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(${guard.sql}) AND (SELECT count(*) FROM agent_files WHERE project_id=?)<?`)
   .bind(id,actor.projectId,actor.id,ctx.agent.id,person.contactId,person.email,agentFileKey(actor.projectId,id),file.filename,file.kind.type,file.size,file.sha256,now,now+fileWaits,...guard.params,actor.projectId,maxWaiting).run()
  if(!added.meta.changes)throw new ToolRefusal('too_many_files',undefined,{reason:`${maxWaiting} files already wait here for their mail, or your access has just changed. Send or withdraw what waits first. A file that goes with no mail is deleted after a day`})
  return {result:answer(ctx,id,earlier)}
 }
 return {name:FILE_TOOL,scope:REPLY_TOOL,title:'Hand over a file that goes with a mail',
  description:`Hand over a file from your computer, such as a bill as a PDF, to send with happytohelp.conversations.reply or happytohelp.conversations.start. First call this with its name, size and sha256. The answer has an address: put the bytes there with one command. Then name the id in file_ids. ${acceptedKinds}, up to ${sizeWords(maxFileBytes)} each. A file is for one person: for names their ticket, contact id or email address, and it cannot go to anybody else. A reply or first email with a file follows the company’s mail and sensitive information rules. Check replies.files in happytohelp.integrations.read. The owner can choose to review every file. HappyToHelp cannot read its contents. Hand over each new version separately. Read earlier_mails in the answer before you send: it names each earlier mail that carried exactly these bytes, to whom, when, on which ticket and what the mail provider said, also when nobody knows whether it left. It stops nothing. You decide whether this is a reminder, a second copy by mistake or somebody else’s file. When several mails wait, one page shows them all with their files, and one press sends those the owner ticks: ${TOGETHER_PATH} at this address, so give the owner that one link. Uses the grant for happytohelp.conversations.reply.`,
  readOnly:false,classes:['standard'],clauses:['CONVERSATION-001','MAIL-001'],
  inputSchema:{type:'object',properties:{filename:{type:'string',minLength:1,maxLength:120,description:'The name your customer sees, with its ending.',examples:['bill-2031.pdf']},
   size:{type:'integer',minimum:1,description:'Its size in bytes.'},sha256:{type:'string',pattern:'^[0-9a-fA-F]{64}$',description:'The SHA-256 of its bytes, in hex: shasum -a 256 FILE, or sha256sum FILE.'},
   for:{...targetId,maxLength:320,description:'Whom it is for: the id of the ticket you answer, or the contact id or email address of the person you write to.'}},required:['filename','size','sha256','for'],additionalProperties:false},
  outputSchema:{type:'object',properties:{file:{type:'object',properties:{id:targetId,state:{type:'string'},upload_url:{type:'string'},upload:{type:'string'},next:{type:'string'}},required:['id','state','upload_url','upload','next'],additionalProperties:false},earlier_mails:sentBeforeSchema},required:['file','earlier_mails'],additionalProperties:false},
  async classify(args,ctx){await own(args,ctx);return [{class:'standard',facts:{measure:1}}]},
  async target(args,ctx){return (await own(args,ctx)).person.target},
  async summary(args,ctx){
   const {file}=await own(args,ctx)
   return {items:[`Keep the file ${file.filename} (${file.kind.name}, ${sizeWords(file.size)}) here for a mail. Nothing is sent now. Your rules decide whether you see the mail before it goes`,`For ${String(args.for).trim()}`]}
  },
  run:execute,
  async committedResult(args,ctx){
   const {actor,file,person}=await own(args,ctx),[kept]=await agentFiles(env,actor.projectId,[ctx.operationId])
   return kept?answer(ctx,kept.id,await sentBefore(env,actor,file,person,seesPeople(ctx))):null
  },
  effectPolicy:{surfaces:[FILE_TOOL],async prepare(args,ctx){
   const {actor,file,person}=await own(args,ctx)
   return {surfaceId:FILE_TOOL,surface:'business-tool',operation:'ordinary',complete:true,effects:[{kind:'internal',write:FILE_TOOL}],
    evidence:{project:actor.projectId,contact:person.contactId,sha256:file.sha256,size:file.size}}
  },execute},
 }
}
