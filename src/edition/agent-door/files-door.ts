import type {Env} from '../../platform/env'
import {mediaResponseHeaders} from '../../modules/conversations/media-response'
import {acceptedKinds,kindOfName,maxFileBytes,sizeWords} from '../../modules/agent-files/kinds'
import {fileWaits,type AgentFile} from '../../modules/agent-files/store'
import {canReadApproval,type SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {Person,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {presentAgents} from './owner-door'
import {linkedProject,unprovenOwner} from './people'

const path=/^\/agents\/files\/([0-9a-f-]{36})$/
export const isFilePath=(value:string)=>path.test(value)
const said=(status:number,body:object)=>Response.json(body,{status,headers:{'cache-control':'no-store'}})
const refused=(status:number,code:string,reason:string)=>said(status,{code,reason})
const hex=(bytes:ArrayBuffer)=>[...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,'0')).join('')

/** The whole body, or null as soon as it is longer than announced. */
async function bodyOf(request:Request,size:number){
 const bytes=new Uint8Array(size),reader=request.body?.getReader()
 let at=0
 for(;reader;){
  const {done,value}=await reader.read()
  if(done)break
  if(at+value.length>size){await reader.cancel().catch(()=>{});return null}
  bytes.set(value,at);at+=value.length
 }
 return at===size?bytes:null
}

/** Takes the bytes of a file an agent announced (files-add.ts). The address was given to that agent alone, and only the bytes whose
 * fingerprint it announced are taken, once: whoever else learns the address can put nothing else there. */
async function take(env:Env,id:string,request:Request){
 const file=await env.DB.prepare('SELECT * FROM agent_files WHERE id=? AND expires_at>?').bind(id,Date.now()).first<AgentFile>()
 if(!file)return refused(404,'not_found','No file is awaited here. It may have gone with its mail, or a day has passed. Hand it over again with happytohelp.files.add.')
 const length=request.headers.get('content-length')
 const bytes=length!==null&&Number(length)!==file.size?null:await bodyOf(request,Math.min(file.size,maxFileBytes))
 if(!bytes)return refused(422,'file_size_differs',`These are not the ${file.size} bytes that were announced${length===null?'':`, but ${Number(length)}`}. Send the file itself, or hand this version over with happytohelp.files.add.`)
 if(hex(await crypto.subtle.digest('SHA-256',bytes))!==file.sha256)return refused(422,'file_differs','These bytes are not the ones that were announced: their SHA-256 differs. Send the same file, or hand this version over with happytohelp.files.add.')
 const kind=kindOfName(file.filename)
 if(!kind?.is(bytes))return refused(422,'file_type_differs',`The name says ${kind?.name??'another type'}, and what is in the file is not ${kind?.name??'of it'}. A mail from here takes ${acceptedKinds} files. Hand it over again under the type it has, or save it as a PDF.`)
 if(file.uploaded_at===null){
  await env.FILES.put(file.object_key,bytes,{httpMetadata:{contentType:file.content_type},sha256:file.sha256})
  const kept=await env.DB.prepare('UPDATE agent_files SET uploaded_at=?,expires_at=? WHERE id=?').bind(Date.now(),Date.now()+fileWaits,id).run()
  // It was erased or ran out meanwhile, so nobody would ever delete these bytes.
  if(!kept.meta.changes){await env.FILES.delete(file.object_key);return refused(404,'not_found','This file is not awaited any more.')}
 }
 return said(200,{file:{id,state:'ready',size:sizeWords(file.size)},next:'Name this id in file_ids of happytohelp.conversations.reply or happytohelp.conversations.start.'})
}

/** The owner, whoever the agent works for, and whoever answers a request that carries it. */
async function mayOpen(env:Env,rt:Runtime,person:Person,file:{id:string;added_by:string}){
 if(person.role==='owner'||person.id===file.added_by)return true
 const {results}=await env.DB.prepare("SELECT saved FROM agent_door_approvals WHERE json_extract(saved,'$.tombstone') IS NULL AND instr(json_extract(saved,'$.args.file_ids'),?)>0 LIMIT 20").bind(file.id).all<{saved:string}>()
 for(const {saved} of results)if(await canReadApproval(rt,person,JSON.parse(saved) as SavedApproval))return true
 return false
}
/** The very bytes that leave with the mail, before it leaves and after. */
async function show(env:Env,rt:Runtime,id:string,request:Request){
 const person=await rt.options.people.session(request)??(await unprovenOwner(env,request))?.person
 if(!person)return presentAgents(env)(rt,request,null)
 const project=(await linkedProject(env))?.project_id
 const file=await env.DB.prepare(`SELECT id,added_by,object_key,filename,content_type,size FROM agent_files WHERE id=?1 AND project_id=?2 AND uploaded_at IS NOT NULL
  UNION ALL SELECT id,uploaded_by,object_key,filename,content_type,size FROM media WHERE id=?1 AND project_id=?2 AND object_key LIKE 'agent-files/%'`).bind(id,project??'').first<AgentFile>()
 const object=file&&await mayOpen(env,rt,person,file)?await env.FILES.get(file.object_key):null
 if(!object)return new Response('This file is not here any more, or it is not yours to open.',{status:404,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}})
 // A table in plain text opens in the browser as what it is.
 return new Response(object.body,{headers:{...mediaResponseHeaders(file!.content_type==='text/csv'?'text/plain':file!.content_type,file!.filename),'Content-Length':String(object.size),'Cache-Control':'private, no-store'}})
}

export async function fileDoor(env:Env,rt:Runtime,request:Request){
 const id=path.exec(new URL(request.url).pathname)![1]!
 if(request.method==='PUT')return take(env,id,request)
 return request.method==='GET'?show(env,rt,id,request):refused(405,'method_not_allowed','PUT takes the bytes of an announced file, and GET shows them to its owner.')
}
