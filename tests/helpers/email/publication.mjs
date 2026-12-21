import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mailApp,recipients} from './app.mjs'

export async function desk(){
 const {app,mail,gateway}=await mailApp()
 const {tokens,users,projectId,widgetKey,allowedOrigin}=await app.seedWorkspace('audience')
 const management='/api/management/projects/'+projectId,dashboard='/api/dashboard/projects/'+projectId
 const native=(path,body,method,headers)=>app.ok(path,{token:tokens.owner,body,method,headers})
 const to='intake@desk.example.test',from='requester@sender.example.test',address='first@reply.example.test'
 await native(management+'/email-settings',{from_name:'Support',from_address:'staff@desk.example.test',inbound_address:to,is_enabled:true},'PUT')
 const get=id=>native('/api/conversations/'+id)
 const ticket=id=>dashboard+'/conversations/'+id
 const patch=async(id,change)=>native(ticket(id)+'/ticket',{expected_version:(await get(id)).ticket_version,...change},'PATCH')
 const receive=async(extra={})=>{
  const result=await gateway({from,to,messageId:'<'+randomUUID()+'@sender.example.test>',subject:'Request',text:'Please help.',...extra})
  assert.equal(result.status,201,await result.clone().text())
  return (await result.json()).conversationId
 }
 const reply=(id,body,headers)=>app.call('/api/conversations/'+id+'/messages',{token:tokens.owner,body,headers})
 const status=async(id,content)=>(await native(ticket(id)+'/buckets/'+id)).data.messages.find(m=>m.content===content)?.email_status
 const create=async email=>(await native(management+'/contacts',{name:'Another customer',email})).data.id
 const sent=content=>mail.sent.filter(e=>e.body.text.includes(content)).flatMap(e=>recipients(e.body))
 const schedule=async(id,body)=>(await native(dashboard+'/workflow-schedules',{conversation_id:id,kind:'reply',owner_id:users.owner,timezone:'UTC',body,due_at:Date.now()+60000})).data
 const planned=async id=>(await native(dashboard+'/workflow-schedules')).data.find(s=>s.id===id)
 return {app,mail,native,management,dashboard,to,projectId,widgetKey,allowedOrigin,get,patch,receive,reply,status,create,sent,schedule,planned,from,address}
}
export const answer=(content,expectedRevision=1)=>({localId:randomUUID(),content,expectedRevision})
export const interrupt={'x-test-fault':'db-interrupt','x-test-statement':'INSERT INTO conversation_outbox'}
export const race=(id,other,stage)=>({'x-test-statement':stage==='claim'?'INSERT INTO email_deliveries':'UPDATE email_deliveries SET updated_at',
 'x-test-before-statement':`UPDATE conversations SET contact_id='${other}',requester_id='${other}' WHERE id='${id}'`})
