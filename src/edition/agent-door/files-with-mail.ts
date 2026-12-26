import type {Actor,Env} from '../../platform/env'
import {kindOfName,maxMailBytes,sizeWords} from '../../modules/agent-files/kinds'
import {agentFiles,type AgentFile} from '../../modules/agent-files/store'
import {ToolRefusal,type JsonSchema,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {filePath} from './files-add'
import {targetId} from './input'

export const fileIdsInput={file_ids:{type:'array',items:targetId,minItems:1,maxItems:10,uniqueItems:true,
 description:'Files that go with this mail, each handed over before with happytohelp.files.add for this very person. The company’s mail and sensitive information rules apply. Check replies.files in happytohelp.integrations.read to see whether the owner also wants to approve every file.'}} satisfies Record<string,JsonSchema>
export const fileIdsOf=(args:Record<string,unknown>)=>(args.file_ids??[]) as string[]
/** The reason saved on a request when the owner reviews every file. */
export const fileHold='a file goes with it, and HappyToHelp cannot read what is in a file'

/** The files a mail to this person names. Each was handed over by the same person's agent, for this person, and its bytes are here.
 * `beside`: the bytes of what else the mail carries. */
export async function filesFor(env:Env,actor:Pick<Actor,'id'|'projectId'>,origin:string,args:Record<string,unknown>,person:{id:string;email?:string},beside=0):Promise<AgentFile[]|null>{
 const ids=fileIdsOf(args)
 if(!ids.length)return []
 const files=(await agentFiles(env,actor.projectId,ids)).filter(file=>file.added_by===actor.id)
 if(files.length!==ids.length)return null // A fresh key can name the exact ids already on the earlier message.
 const awaited=files.find(file=>file.uploaded_at===null)
 if(awaited)throw new ToolRefusal('file_not_uploaded',undefined,{reason:`file_ids: the bytes of ${awaited.filename} have not arrived. Put them at ${origin+filePath(awaited.id)} first`})
 // An address can change or move to a different contact. Honour both when the handover named both.
 const other=files.find(file=>file.email===null?file.contact_id!==person.id:
  file.email!==person.email?.toLowerCase()||file.contact_id!==null&&file.contact_id!==person.id)
 if(other)throw new ToolRefusal('file_for_somebody_else',undefined,{reason:`file_ids: ${other.filename} was handed over for another person than the one this mail goes to. Nothing was sent. Check whose file it is, and hand over the right one with happytohelp.files.add`})
 const size=files.reduce((sum,file)=>sum+file.size,beside)
 if(size>maxMailBytes)throw new ToolRefusal('files_too_large',undefined,{reason:`file_ids: together the files have ${sizeWords(size)}. One mail carries up to ${sizeWords(maxMailBytes)}. Send them in two mails, or save them smaller`})
 return files
}
/** Only an exact repeat can use ids that have already been consumed. */
export function requireFiles(files:AgentFile[]|null){
 if(!files)throw new ToolRefusal('file_not_here',undefined,{reason:'file_ids: a file you name is not here. It went with another mail, or waited longer than a day. Hand it over again with happytohelp.files.add and use its new id'})
 return files
}

/** One line for each file, with the address of its own bytes. The request page makes a link of it (request-lines.ts). */
export const fileItems=(origin:string,files:readonly AgentFile[])=>files.map(file=>`File that goes with it: ${file.filename} (${kindOfName(file.filename)?.name??file.content_type}, ${sizeWords(file.size)}). Open it: ${origin+filePath(file.id)}`)

/** A completed /2 call is classified with the original wire arguments, without running amend again. Restore just
 * the native hold on this exact approved mail so the door can compare company policy and return its own receipt.
 * The door checked the request digest before classification. A new call never takes this path. */
export async function restoreFileHold(env:Env,tool:string,args:Record<string,unknown>,ctx:ToolContext){
 if(ctx.grant?.catalogue!=='rer-agent-classes/2'||!fileIdsOf(args).length||args.ask_owner!==undefined)return
 const held=await env.DB.prepare(`SELECT json_extract(a.saved,'$.args.ask_owner.why') why FROM agent_door_calls c
  JOIN agent_door_approvals a ON a.id=json_extract(c.outcome,'$.receipt.approval_id')
  WHERE c.agent=? AND c.key=? AND c.state='done' AND a.state='executed' AND json_extract(a.saved,'$.tombstone') IS NULL
   AND c.decision_id=json_extract(a.saved,'$.decision_id') AND c.digest=json_extract(a.saved,'$.digest')
   AND json_extract(a.saved,'$.principal.person.id')=? AND json_extract(a.saved,'$.tool')=?
   AND json_extract(a.saved,'$.args.file_ids')=? AND json_type(a.saved,'$.args.ask_owner.why')='text'`)
  .bind(ctx.agent.id,ctx.idempotencyKey,ctx.person.id,tool,JSON.stringify(fileIdsOf(args))).first<{why:string}>()
 if(held)args.ask_owner={why:held.why}
}
