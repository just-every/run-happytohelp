import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomBytes,randomUUID} from 'node:crypto'
import {sponsorBindingFixture} from './sponsor-binding-fixture.mjs'

export const opened='product.ticket_opened',reply='product.customer_reply'
export const read='happytohelp.conversations.read',list='happytohelp.conversations.list',integrations='happytohelp.integrations.read'
const issuer='https://platform.example.test',to='inbox@example.test'
const version='2026-07-28'
export async function installation(flow,migrate=true){
 const wire=[],ledger=new Map(),answers=[],gateway=randomUUID(),credential=randomBytes(32).toString('base64url')
 // integrations.read also looks up the receiving address's mail exchanger. It is not a report.
 const lookup=url=>new URL(url).hostname==='cloudflare-dns.com'
 const outbound=async(request,{url,body})=>{
  if(lookup(url))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})
  const event=JSON.parse(body)
  wire.push({event,url,valid:url.startsWith(issuer+'/')&&request.method==='POST'
   &&request.headers.get('content-type')==='application/json'&&request.headers.get('authorization')==='Bearer '+credential})
  const answer=answers.shift()
  if(answer==='outage')return new Response(null,{status:503})
  if(answer==='revoked')return new Response(null,{status:403})
  if(answer==='stopped')return Response.json({code:'business_paused'},{status:403})
  if(answer==='paused'||answer==='conflict')return Response.json({error:'Relay refused the report',code:answer==='paused'?'business_paused':'app_event_key_conflict'},{status:409})
  if(ledger.has(event.idempotency_key))return Response.json({status:'duplicate'})
  ledger.set(event.idempotency_key,event.type)
  if(answer==='lost')throw new Error('Synthetic response lost after record')
  return Response.json({status:'recorded'},{status:201})
 }
 const f=await sponsorBindingFixture({outbound,issuer,migrate,withTicket:false})
 const {app,owner,native,bearer}=f,p=owner.projectId
 try{
  await f.connect()
  await f.adopt()
  // What a deploy from the Business's computer binds: the shipped defaults, then mail.sender's settings and key.
  // Only a deployment hosted by Run Edit Run carries RER_INSTALLATION_ID.
  const {vars}=JSON.parse(readFileSync(new URL('../../../deploy.json',import.meta.url),'utf8'))
  const config={...vars,RER_INSTALLATION_ID:undefined,MAIL_PROVIDER:'rer',MAIL_FROM:'relay@example.test',MAIL_RELAY_URL:issuer+'/api/managed-mail/send',MAIL_API_KEY:credential,INBOUND_EMAIL_TOKEN:gateway}
  await app.configure(config)
  await app.presenceAwayOff(p)
  await app.db.prepare("INSERT OR REPLACE INTO email_settings VALUES(?,'Support','support@example.test',?,1,1)").bind(p,to).run()
  const mail=(body,status=201)=>app.call('/api/integrations/email/inbound',{token:gateway,body:{to,text:'Synthetic question',from:'customer@example.test',messageId:randomUUID(),...body},status}).then(r=>r.data)
  const callTool=async(name,args,consent=randomUUID())=>app.call('/mcp',{token:await bearer([list,read,integrations],{consent}),
    headers:{'Mcp-Method':'tools/call','Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':version},
    body:{jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':version}}}})
  const rpc=async(name,args)=>{
   const result=await callTool(name,args)
   return result.data.result?.structuredContent??result.data.result?._meta?.['com.runeditrun/error']?.code??result.data.error?.data?.code
  }
  const state=id=>app.first('SELECT * FROM customer_turns WHERE message_id=?',id)
  const messages=id=>native('/api/conversations/'+id+'/messages').then(r=>r.messages)
  const visitor=async()=>{
   const {widget_key}=await native('/api/identity/projects/'+p)
   const {token}=await app.ok('/api/identity/widget/session',{headers:{Origin:app.origin},body:{widgetKey:widget_key}})
   const ticket=await app.ok('/api/conversations',{token,body:{projectId:p}})
   return {token,id:ticket.id}
  }
  const submit=({id,token},body,status=200)=>app.call('/api/conversations/'+id+'/messages',{token,body,status}).then(r=>r.data)
  await flow({...f,wire,ledger,answers,config,mail,rpc,callTool,state,messages,visitor,submit,p,desk:'/api/dashboard/projects/'+p+'/conversations/',manage:'/api/management/projects/'+p})
 }finally{
  await app.close()
  assert.equal(wire.length,app.requests.filter(({url})=>!lookup(url)).length)
  for(const {event,valid} of wire){
   assert.ok(valid)
   assert.deepEqual(Object.keys(event).sort(),['idempotency_key','type'])
   assert.ok([opened,reply].includes(event.type))
   assert.ok(/^[A-Za-z0-9_-]{1,96}$/.test(event.idempotency_key)&&!/[0-9]{13}/.test(event.idempotency_key))
  }
 }
}
