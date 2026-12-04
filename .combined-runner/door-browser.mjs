import assert from 'node:assert/strict'
import {createServer} from 'node:net'
import {once} from 'node:events'
import {randomUUID, randomBytes, webcrypto} from 'node:crypto'
import {readFile, mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {createRuntime} from './tests/helpers/emitted-runtime.mjs'
import {launchBrowser} from './tests/journeys/kit/browser.mjs'
import {accessToken, autonomousPolicy, policyEnvelope, signJws, seconds} from './src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

const socket = createServer().listen(0,'127.0.0.1')
await once(socket,'listening')
const {port} = socket.address()
await new Promise(resolve => socket.close(resolve))
const origin = 'http://127.0.0.1:'+port
const issuer = 'https://business.example.test'
const kid = randomUUID(), installationId = randomUUID(), sub = randomUUID()
const email = 'morgan@northstar.example.test'
const setupToken = randomUUID()
const business = 'northstar-outfitters'
const pair = await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
const publicKeys = {[kid]:await webcrypto.subtle.exportKey('jwk',pair.publicKey)}
const runtime = await createRuntime({port,vars:{
 APP_ORIGIN:origin,H2H_SETUP_TOKEN:setupToken,H2H_SETUP_OWNER_EMAIL:email,RER_INSTALLATION_ID:installationId,
 RER_OWNER_CLAIM_ISSUER:issuer,RER_OWNER_CLAIM_INSTALLATION_ID:installationId,RER_OWNER_CLAIM_APP_ORIGIN:origin,
 RER_OWNER_CLAIM_PUBLIC_KEYS:JSON.stringify(publicKeys),
 RER_BUSINESS_TRUST:JSON.stringify({v:1,issuer,audience:origin,subject:installationId,email,keys:publicKeys}),
 INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),
 EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic-resend-local',EMAIL_FROM:'support@northstar.example.test',
 INBOUND_EMAIL_TOKEN:'synthetic-inbound-local',
},outboundFixture:new URL('./tests/helpers/public-site/form-mail-edge.mjs',import.meta.url).href})
const folder = join(process.env.H2H_EVIDENCE_DIR, 'agent-door')
await mkdir(folder,{recursive:true})
console.log('Browser captures at '+folder)
let browser,passed=false
try {
 const api = async (path,{body,token,status=200,headers={},method=body===undefined?'GET':'POST'}={}) => {
  const result = await fetch(origin+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)})
  assert.equal(result.status,status,path)
  return result.json()
 }
 const owner = await api('/api/identity/bootstrap',{body:{setupToken,email,password:randomBytes(30).toString('base64url'),allowedOrigin:'https://store.example.test',ownerName:'Morgan Lee'},status:201})
 const project = owner.projectId
 const iat = seconds()
 const settings = await signJws(pair.privateKey,kid,'rer-business-settings+jwt',{v:1,iss:issuer,aud:origin,sub:installationId,business,email,owner_id:sub,jti:randomUUID(),iat,exp:iat+300,rev:1,values:{},logo:null,team:null})
 await api('/api/rer/business-settings',{body:{settings}})
 const context = {origin,signer:{issuer,installationId,kid,privateKey:pair.privateKey},person:{email,sub},
  agentId:randomUUID(),business,consent:randomUUID(),revision:0,seq:0,surface:JSON.parse(await readFile('agent-surface.json','utf8'))}
 const policy=await policyEnvelope(context,{...autonomousPolicy(),rules:[{id:'all',class:'*',do:'autonomous'},{id:'external',class:'external',do:'approval',approver:['sponsor'],wait:'PT1H'}]})
 await api('/api/rer/agent-policy',{body:{policy:policy.policy}})
 const credential = await accessToken(context,{act:{sub:context.agentId,name:'Northstar support agent',specialist:context.surface.specialist}})
 const tool = async (name,args) => {
  const method='tools/call'
  const data = await api('/mcp',{token:credential,headers:{'Mcp-Method':method,'Mcp-Name':name,Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2026-07-28'},body:{jsonrpc:'2.0',id:randomUUID(),method,params:{name,arguments:args,_meta:{'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}},'io.modelcontextprotocol/clientInfo':{name:'northstar-check',version:'1'}}}}})
  assert.ok(data.result && !data.result.isError,name)
  return data.result
 }
 const sender='support@northstar.example.test', inbound='inbound@northstar.example.test', requester='jamie.chen@example.test'
 await api(`/api/management/projects/${project}/email-settings`,{token:owner.token,method:'PUT',body:{from_name:'Northstar Outfitters',from_address:sender,inbound_address:inbound,is_enabled:true}})
 const receipt = await fetch(origin+'/api/integrations/email/inbound',{method:'POST',headers:{Authorization:'Bearer synthetic-inbound-local','Content-Type':'application/json'},body:JSON.stringify({from:requester,to:inbound,messageId:'<order-6042@example.test>',subject:'Delivery update for my hiking boots',text:'Hi, can you confirm whether my boots will arrive before my trip on Friday? Thanks, Jamie.'})})
 assert.ok(receipt.ok,'inbound email')
 const {conversationId:id} = await receipt.json()
 const {ticket} = (await tool('happytohelp.conversations.read',{id})).structuredContent
 const replyText = 'Hi Jamie, your boots shipped this morning and are due on Thursday. I’ll keep an eye on the tracking for you.'
 const replyArgs={id,revision:ticket.revision,last_message_id:ticket.last_message_id,idempotency_key:randomUUID(),content:replyText}
 const title='Find the delivery date for your order', slug='find-your-delivery-date'
 const draftText='Open Orders and select your order to see the estimated arrival date and carrier tracking. If tracking hasn’t updated after two business days, contact support.'
 const draft=await api(`/api/knowledge/${project}/articles`,{token:owner.token,body:{title,slug,content:draftText,status:'draft'},status:201})
 const {article} = (await tool('happytohelp.articles.read',{id:draft.id})).structuredContent
 const publishArgs={id:draft.id,source_revision:article.source_revision,idempotency_key:randomUUID()}
 const hold = async (name,args) => {
  const result=await tool(name,args)
  assert.equal(result.resultType,'input_required')
  return result._meta['com.runeditrun/approval'].id
 }
 const reply=await hold('happytohelp.conversations.reply',replyArgs)
 const publication=await hold('happytohelp.articles.publish',publishArgs)
 const widgetReaderReceipt=await fetch(origin+'/api/integrations/email/inbound',{method:'POST',headers:{Authorization:'Bearer synthetic-inbound-local','Content-Type':'application/json'},body:JSON.stringify({from:'devon.wells@example.test',to:inbound,messageId:'<order-7892@example.test>',subject:'My replacement straps',text:'Will the replacement straps fit the 28-liter backpack?'})})
 assert.ok(widgetReaderReceipt.ok,'widget-readable inbound email')
 const {conversationId:widgetReaderTicket}=await widgetReaderReceipt.json()
 const widgetReaderConversation=await api(`/api/conversations/${widgetReaderTicket}`,{token:owner.token})
 await runtime.execute(`UPDATE contacts SET name='Devon Wells',metadata_json=json_set(metadata_json,'$.portal_notification_emails',0) WHERE id='${widgetReaderConversation.contact_id}'`)
 const widgetReaderText='Yes, the replacement straps fit your 28-liter backpack.'
 const widgetReaderApproval=await hold('happytohelp.conversations.reply',{id:widgetReaderTicket,revision:widgetReaderConversation.revision,last_message_id:widgetReaderConversation.last_message_id,content:widgetReaderText,idempotency_key:randomUUID()})
 const management=`/api/management/projects/${project}`
 const signedIn={token:owner.token}
 const heldInbound=await fetch(origin+'/api/integrations/email/inbound',{method:'POST',headers:{Authorization:'Bearer synthetic-inbound-local','Content-Type':'application/json'},body:JSON.stringify({from:'jo.chen@example.test',to:inbound,messageId:'<order-5417@example.test>',subject:'Checking an exchange status',text:'Could you check the status of my exchange?'})})
 assert.ok(heldInbound.ok,'held-erasure inbound mail')
 const {conversationId:heldTicket}=await heldInbound.json()
 const heldConversation=await api(`/api/conversations/${heldTicket}`,signedIn)
 const oldAddress='taylor.old@example.test'
 const former=(await api(management+'/contacts',{...signedIn,body:{name:'Taylor Reed',email:oldAddress},status:201})).data
 const canonical=(await api(management+'/contacts',{...signedIn,body:{name:'Taylor Reed',email:'taylor.current@example.test'},status:201})).data
 await runtime.execute(`INSERT INTO conversation_participants(id,conversation_id,contact_id,created_at,joined_via) VALUES('${randomUUID()}','${heldTicket}','${former.id}',${Date.now()},'operator')`)
 const heldText='Your exchange is waiting for the returned item.'
 const erasedApproval=await hold('happytohelp.conversations.reply',{id:heldTicket,revision:heldConversation.revision,last_message_id:heldConversation.last_message_id,content:heldText,idempotency_key:randomUUID()})
 const widgetContact=(await api(management+'/contacts',{...signedIn,body:{name:'Aria Parker'},status:201})).data
 const portalAddress='casey@northstar-customer.example.test'
 const portalContact=(await api(management+'/contacts',{...signedIn,body:{name:'Casey Morgan',email:portalAddress},status:201})).data
 const company=(await api(management+'/companies',{...signedIn,body:{name:'Fieldwork Outfitters',portalCompanyView:true},status:201})).company
 for(const contact of [widgetContact,portalContact]){
  const response=await fetch(origin+management+'/companies/'+company.id+'/members/'+contact.id,{method:'PUT',headers:{Authorization:'Bearer '+owner.token,'Content-Type':'application/json'},body:'{}'})
  assert.ok(response.ok,'company membership')
 }
 await runtime.execute(`INSERT INTO portal_identities(project_id,email,contact_id,verified_at) VALUES('${project}','${portalAddress}','${portalContact.id}',${Date.now()})`)
 const widget=await api('/api/conversations',{...signedIn,body:{projectId:project,contactId:widgetContact.id},status:201})
 const widgetText='The repair is finished. Your jacket is ready to collect after 3 PM.'
 const widgetApproval=await hold('happytohelp.conversations.reply',{id:widget.id,revision:widget.revision,last_message_id:widget.last_message_id,content:widgetText,idempotency_key:randomUUID()})
 assert.equal((await api(`/api/conversations/${id}/messages`,{token:owner.token})).messages.length,1)
 assert.equal((await fetch(origin+`/api/knowledge/public/${project}/articles/${slug}`)).status,404)
 browser=await launchBrowser()
 const session=await browser.newContext()
 await session.addCookies([{name:'h2h_session',value:owner.token,url:origin}])
 const page=await session.newPage()
 const capture = async name => {
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:width===390?844:950})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' at '+width)
   await page.screenshot({path:join(folder,name+'-'+width+'.png'),fullPage:true})
  }
 }
 const approve = async (approval,name,text,recipient,details=[]) => {
  await page.locator(`a[data-approval-id="${approval}"]`).click()
  await page.getByText(text,{exact:true}).waitFor()
  if(recipient) await page.getByText('To '+recipient,{exact:true}).waitFor()
  for(const detail of details)await page.getByText(detail).waitFor()
  await capture(name+'-held')
  const [response]=await Promise.all([page.waitForResponse(item=>item.url().endsWith('/approve')),page.getByRole('button',{name:'Approve',exact:true}).click()])
  assert.equal(response.status(),200)
  await page.locator('[data-approval-state="executed"]').waitFor()
  await capture(name+'-executed')
 }
 await page.goto(origin+'/agents')
 await page.locator(`a[data-approval-id="${reply}"]`).waitFor()
 await capture('agent-approvals')
 await page.locator(`a[data-approval-id="${erasedApproval}"]`).click()
 await page.getByText(heldText,{exact:true}).waitFor()
 await page.getByText(oldAddress,{exact:false}).first().waitFor()
 await capture('former-participant-approval-before')
 await runtime.execute(`UPDATE contacts SET email=NULL,metadata_json=json_set(metadata_json,'$.is_deleted',1,'$.is_blocked',1) WHERE id='${former.id}'; INSERT INTO mailbox_contact_aliases(project_id,contact_id,canonical_id) VALUES('${project}','${former.id}','${canonical.id}'); UPDATE conversation_participants SET contact_id='${canonical.id}' WHERE contact_id='${former.id}'`)
 await api(management+`/contacts/${canonical.id}/erase`,{...signedIn,body:{}})
 await page.reload()
 await page.getByRole('heading',{name:'Record erased',exact:true}).waitFor()
 assert.equal(await page.getByText(oldAddress,{exact:false}).count(),0)
 assert.equal(await page.getByText(heldText,{exact:true}).count(),0)
 assert.equal(await page.getByRole('button',{name:'Approve',exact:true}).count(),0)
 await capture('former-participant-approval-erased')
 assert.equal((await api(`/api/conversations/${heldTicket}/messages`,signedIn)).messages.length,1)
 await page.goto(origin+'/agents')
 await approve(reply,'reply',replyText,requester,['Widget chat:'])
 await page.goto(origin+'/agents')
 await approve(publication,'publication',draftText)
 await page.goto(origin+'/agents')
 await approve(widgetReaderApproval,'email-origin-widget-reader',widgetReaderText,undefined,['Widget chat: Devon Wells'])
 assert.equal((await api(`/api/conversations/${widgetReaderTicket}/messages`,{token:owner.token})).messages.length,2)
 assert.equal(await page.getByText('To devon.wells@example.test',{exact:true}).count(),0)
 await page.goto(origin+'/agents')
 await approve(widgetApproval,'widget-reply',widgetText,undefined,['Widget chat: Aria Parker','Customer portal: '+portalAddress])
 assert.equal((await api(`/api/conversations/${widget.id}/messages`,{token:owner.token})).messages.length,1)
 const sent = (await tool('happytohelp.conversations.reply',replyArgs)).structuredContent
 const transcript=(await api(`/api/conversations/${id}/messages`,{token:owner.token})).messages
 assert.equal(transcript.length,2)
 assert.equal(transcript.at(-1).id,sent.message.id)
 await page.goto(origin+`/projects/${project}/conversations/${id}`)
 await page.getByText(replyText,{exact:true}).waitFor()
 await page.getByText('Email sent to provider · delivery not confirmed',{exact:true}).waitFor()
 await capture('inbox-sent')
 // Exercise the presentation of a persisted recipient-change refusal in the isolated fixture.
 await runtime.execute(`UPDATE email_deliveries SET state='failed',error='Customer email recipients changed after the agent reply was authorized' WHERE id='message:${sent.message.id}:notification'`)
 await page.reload()
 await page.getByText('Email stopped because the authorized recipients changed',{exact:true}).waitFor()
 await capture('inbox-recipient-changed')
 await page.goto(origin+`/help/${project}/${slug}`)
 await page.getByRole('heading',{name:title,exact:true}).waitFor()
 await capture('published-article')
 await page.setViewportSize({width:1440,height:950})
 await page.goto(origin+'/docs/agent-door')
 await page.getByRole('heading',{name:'Support agent access',exact:true}).waitFor()
 await capture('support-agent-guide')
 await page.setViewportSize({width:1440,height:950})
 await page.getByRole('link',{name:'Agent tools',exact:true}).first().click()
 await page.getByRole('heading',{name:'HappyToHelp agent tools',exact:true}).waitFor()
 await capture('agent-tools-docs')
 passed=true
 console.log('Browser flows passed at 1440 and 390')
} finally {
 await browser?.close()
 await runtime.close(passed)
}
