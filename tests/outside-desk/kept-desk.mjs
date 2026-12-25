import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {loginDestination} from '../../src/platform/dashboard-path.js'
import {seconds,signJws} from '../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {followInstallation} from '../move-in/follow-installation.mjs'
import {playedZendesk} from './played-zendesk.mjs'

export const connectZendesk=async(f,zendesk,clientId='synthetic-desk-client')=>{
 const {url}=await f.app.ok(f.desks+'/zendesk/connect',{token:f.owner.token,body:{account:zendesk.account,client_id:clientId}}),{code,state}=zendesk.consent(url)
 const {headers}=await f.app.call(`/api/outside-desk/zendesk/callback?${new URLSearchParams({code,state})}`,{token:f.owner.token,status:302})
 const page=headers.get('location');assert.match(page,/outside-desk\?zendesk=connected$/)
 assert.equal(loginDestination(page,f.app.origin),page,'the browser comes back to a page that exists')
}
/** A Business-linked workspace whose company keeps its own desk. Every request to that desk is answered by the played one. */
export async function keptDesk({played=playedZendesk(),outbound,...options}={}){
 const host=new URL(played.origin).host,business='https://business.example.test',reports=[],refusals=[]
 /** The Business takes a report once by its key, unless the next of `refusals` is a status it answers instead. */
 const hears=async request=>{
  const {type,idempotency_key:key,...more}=await request.json(),status=refusals.shift()??(reports.some(row=>row.key===key&&row.status===201)?200:201)
  assert.deepEqual(more,{},'a report says nothing else');assert.match(key,/^[A-Za-z0-9_-]{1,96}$/);assert.doesNotMatch(key,/\d{13}/)
  reports.push({type,key,status});return status<300?Response.json({status:status===201?'recorded':'duplicate'},{status}):new Response(null,{status})
 }
 const f=await followInstallation({...options,outbound:request=>new URL(request.url).host===host?played.answers(request):request.url.startsWith(business)&&request.url.endsWith('/events')?hears(request):outbound?.(request)??new Response(null,{status:503})})
 f.desks='/api/outside-desk/projects/'+f.owner.projectId
 /** From here on the installation has the Business's mail key, with which it reports. */
 const reporting=()=>f.app.configure({MAIL_PROVIDER:'rer',MAIL_FROM:'relay@example.test',MAIL_RELAY_URL:business+'/api/managed-mail/send',MAIL_API_KEY:'played-mail-key-'.repeat(3)})
 const connections=()=>reports.filter(row=>row.type.startsWith('product.connected.'))
 const page=async(path='',given={})=>f.app.ok(f.desks+path,{token:f.owner.token,...given})
 /** The next minute, with everything it queued. */
 const look=async()=>{await page('/look',{method:'POST'});await f.settle()}
 const desk=(name,args,key)=>f.call('outside_desk.'+name,args,key),waiting=async()=>Object.fromEntries((await desk('list')).waiting.map(row=>[row.number,row]))
 /** The owner answers in his Business, on the words it reads here for him. He presses twice, and this is what each press came to. */
 const pressed=async(id,answer='yes')=>{
  const {signer,business:own,person}=f.context,row=await f.app.first('SELECT saved FROM agent_door_approvals WHERE id=?',id),{decision_id,principal}=JSON.parse(row.saved)
  const sign=(name,claims)=>signJws(signer.privateKey,signer.kid,name+'+jwt',{v:1,iss:signer.issuer,aud:f.app.origin,sub:signer.installationId,business:own,manager:principal.agent.id,owner:person.sub,approval:id,decision:decision_id,jti:randomUUID(),iat:seconds(),exp:seconds()+60,...claims})
  const offer=await f.app.ok('/api/rer/native-approval-read',{headers:{'Rer-Business-Today':'v1','Rer-Native-Approval-Press':'v1'},body:{pull:await sign('rer-native-approval-read',{press:true})}}),{native_owner,tool,rule,summary_sha256,effect,standing}=offer
  const press=async()=>(await f.app.ok('/api/rer/native-approval-press',{body:{signed:await sign('rer-native-approval-press',{native_owner,tool,rule,summary_sha256,effect,standing,version:offer.press.version,answer})}})).status
  return [await press(),await press()]
 }
 return Object.assign(f,{played,page,look,tool:desk,pressed,waiting,reporting,refusals,connections,
  /** What the company's program reads every few minutes to start its agent. */
  heard:async()=>(await f.call('outside.list',{since:new Date(Date.now()-86_400_000).toISOString()})).events,
  /** What the Business's own helper learns of the desk from the waiting queue: a time, or nothing where that read is not the exact one. */
  keptWaiting:async(args={},client='rer-business')=>{const {kept_waiting,refused}=await f.call('conversations.list',{needs_reply:true,...args},undefined,{client_id:client});if(refused)throw new Error(JSON.stringify(refused));return kept_waiting},
  /** Reads a waiting ticket as an agent does before it writes. */
  async reads(number){const {id}=(await waiting())[number],{ticket}=await desk('read',{id});return ticket},
  tables:async()=>(await f.app.sql("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")).map(row=>row.name),
 })
}
/** Everything the store holds, as text, to look for words and keys that may not be there. */
export async function stored(f){
 const names=await f.tables();return (await f.app.db.batch(names.map(name=>f.app.db.prepare(`SELECT * FROM "${name}"`)))).map(({results},index)=>names[index]+JSON.stringify(results))
}
export const holding=(tables,word)=>tables.filter(table=>table.includes(word)).map(table=>table.slice(0,table.indexOf('[')))
