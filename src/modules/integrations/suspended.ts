import {ticketScopeSql} from '../access/ticket-scope'
import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv,Actor} from '../../platform/env'
import {scope,text} from '../management/common'
import {auditStatement,requestSource} from '../audit/record'
import {emailAddress} from './inbound-routing'
import {expireSuspendedEmails,deleteSuspendedObjects} from './suspended-store'
import {heldRow,releaseHeldMail} from './suspended-release'
import {memberAccess} from '../access/gate'

export const suspendedRoutes=new Hono<AppEnv>()
const base='/projects/:projectId/suspended'
async function reviewScope(c:any){const actor=await scope(c);const access=await memberAccess(c.env.DB,actor.projectId,actor.id);if(!access?.permissions.has('conversations.manage'))throw new HTTPException(403,{message:'Your role cannot review suspended mail'});return {...actor,role:actor.role as Actor['role']}}
suspendedRoutes.get(base,async c=>{
 const actor=await reviewScope(c);await expireSuspendedEmails(c.env)
 const cursor=c.req.query('cursor'),after=cursor?await c.env.DB.prepare('SELECT id,created_at FROM suspended_emails WHERE id=? AND project_id=?').bind(cursor,actor.projectId).first<any>():null
 if(cursor&&!after)throw new HTTPException(400,{message:'Suspended mail cursor expired; refresh the list'})
 const rows=(await c.env.DB.prepare(`SELECT s.id,s.from_address,s.subject,s.reason,s.auth_json,c.id candidate_conversation_id,s.created_at,s.expires_at FROM suspended_emails s LEFT JOIN conversations c ON c.id=s.candidate_conversation_id AND c.project_id=s.project_id AND ${ticketScopeSql('?')} WHERE s.project_id=? AND (? IS NULL OR s.created_at<? OR s.created_at=? AND s.id>?) ORDER BY s.created_at DESC,s.id LIMIT 101`).bind(actor.id,actor.projectId,after?.id??null,after?.created_at??0,after?.created_at??0,after?.id??'').all()).results
 const data=rows.slice(0,100)
 const counts=await c.env.DB.prepare('SELECT count(*) count,min(created_at) oldest_at FROM suspended_emails WHERE project_id=?').bind(actor.projectId).first<any>()
 const reasons=(await c.env.DB.prepare('SELECT reason,count(*) count FROM suspended_emails WHERE project_id=? GROUP BY reason ORDER BY reason').bind(actor.projectId).all()).results
 return c.json({data,...counts,reasons,next_cursor:rows.length>100?data.at(-1)?.id:null})
})
suspendedRoutes.get(`${base}/:id`,async c=>{
 const actor=await reviewScope(c);await expireSuspendedEmails(c.env)
 const data=await c.env.DB.prepare(`SELECT s.*,c.id scoped_candidate_id FROM suspended_emails s LEFT JOIN conversations c ON c.id=s.candidate_conversation_id AND c.project_id=s.project_id AND ${ticketScopeSql('?')} WHERE s.project_id=? AND s.id=?`).bind(actor.id,actor.projectId,c.req.param('id')).first<any>()
 if(!data)throw new HTTPException(404)
 const {input_json,scoped_candidate_id,...visible}=data
 visible.candidate_conversation_id=scoped_candidate_id
 const attachments=(JSON.parse(input_json).attachments||[]).map((file:any,index:number)=>({index,filename:file.filename,contentType:file.contentType,size:file.size}))
 return c.json({data:{...visible,attachments}})
})
suspendedRoutes.get(`${base}/:id/attachments/:index`,async c=>{
 const actor=await reviewScope(c),row=await c.env.DB.prepare('SELECT input_json FROM suspended_emails WHERE project_id=? AND id=? AND expires_at>?').bind(actor.projectId,c.req.param('id'),Date.now()).first<{input_json:string}>()
 const index=Number(c.req.param('index')),file=row&&Number.isSafeInteger(index)&&index>=0?JSON.parse(row.input_json).attachments?.[index]:null
 if(!file)throw new HTTPException(404)
 const object=await c.env.FILES.get(file.objectKey);if(!object)throw new HTTPException(404)
 const preview=/^(text\/plain|application\/json)$/i.test(file.contentType)&&object.size<=65536?await object.text():null
 return c.json({filename:file.filename,contentType:file.contentType,size:object.size,text:preview})
})
suspendedRoutes.delete(`${base}/:id`,async c=>{
 const actor=await reviewScope(c),key=c.req.param('id')
 const row=await c.env.DB.prepare('SELECT input_json FROM suspended_emails WHERE project_id=? AND id=?').bind(actor.projectId,key).first<{input_json:string}>();if(!row)throw new HTTPException(404)
 await deleteSuspendedObjects(c.env,row)
 await c.env.DB.batch([c.env.DB.prepare("UPDATE inbound_emails SET evidence_json=json_object('reasons',json(coalesce(json_extract(evidence_json,'$.reasons'),'[]'))),state='deleted' WHERE project_id=? AND id=(SELECT receipt_id FROM suspended_emails WHERE project_id=? AND id=?)").bind(actor.projectId,actor.projectId,key),c.env.DB.prepare('DELETE FROM suspended_emails WHERE project_id=? AND id=?').bind(actor.projectId,key),auditStatement(c.env.DB,{projectId:actor.projectId,category:'integration',action:'email.suspended_deleted',actor:{type:'user',id:actor.id},source:requestSource(c),target:{type:'suspended_email',id:key}})])
 return c.json({deleted:true})
})
suspendedRoutes.post('/projects/:projectId/sender-rules',async c=>{
 const actor=await scope(c,true),body=await c.req.json(),raw=typeof body.address==='string'?body.address.trim().toLowerCase():'',address=raw.startsWith('@')&&/^@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(raw)?raw:emailAddress(raw)
 if(!address||!['allow','block','remove'].includes(body.action))throw new HTTPException(400,{message:'Choose a valid sender and action'})
 await c.env.DB.batch([
  body.action==='remove'?c.env.DB.prepare('DELETE FROM email_sender_rules WHERE project_id=? AND address=?').bind(actor.projectId,address):c.env.DB.prepare('INSERT INTO email_sender_rules VALUES(?,?,?,?,?) ON CONFLICT(project_id,address) DO UPDATE SET action=excluded.action,created_by=excluded.created_by,created_at=excluded.created_at').bind(actor.projectId,address,body.action,actor.id,Date.now()),
  auditStatement(c.env.DB,{projectId:actor.projectId,category:'integration',action:`email.sender_${body.action}`,actor:{type:'user',id:actor.id},source:requestSource(c),detail:{}}),
 ])
 return c.json({updated:true})
})
suspendedRoutes.get('/projects/:projectId/sender-rules',async c=>{const actor=await scope(c,true);return c.json({data:(await c.env.DB.prepare('SELECT address,action,created_at FROM email_sender_rules WHERE project_id=? ORDER BY address').bind(actor.projectId).all()).results})})
suspendedRoutes.post(`${base}/:id/recover`,async c=>{
 const actor=await reviewScope(c),key=c.req.param('id'),body=await c.req.json()
 const row=await heldRow(c.env,actor.projectId,key)
 if(!row)throw new HTTPException(404)
 const conversationId=text(body.conversationId===undefined?row.candidate_conversation_id||'':body.conversationId,200)
 return c.json(await releaseHeldMail(c.env,actor,row,{asNote:body.asNote===true,conversationId},{source:requestSource(c),sessionHash:c.get('sessionHash')}))
})
