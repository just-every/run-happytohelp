// Pass the prior and compatibility checkouts described in docs/email.md.
// Only the first Worker migrates. All open the same stores, one at a time.
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {startApp as candidate} from '../../journeys/kit/app.mjs'
const worker=async root=>(await import(pathToFileURL(resolve(root,'tests/journeys/kit/app.mjs')))).startApp
const prior=await worker(process.argv[2]),compatibility=await worker(process.argv[3])
const persist=await mkdtemp(join(tmpdir(),'notice-upgrade-'))
const attempts=[],unexpected=[]
const open=(start,migrate=false)=>start({persist,migrate,captureQueue:true,cf:{country:'AU'},
 bindings:{APP_ORIGIN:'https://app.example',EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'synthetic',EMAIL_FROM:'out@desk.example.test',INBOUND_EMAIL_TOKEN:'synthetic-ingress'},
 outbound:async request=>{
  if(request.url.startsWith('https://cloudflare-dns.com/dns-query?'))return Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.test.'}]})
  if(request.url!=='https://api.resend.com/emails'){unexpected.push(request.url);return new Response(null,{status:403})}
  attempts.push(await request.json())
  return Response.json({id:crypto.randomUUID()})
 }})
let app
try{
 app=await open(prior,true)
 const {projectId:project,tokens}=await app.seedWorkspace('retained')
 const management='/api/management/projects/'+project,desk='/api/dashboard/projects/'+project
 const native=(path,body,method=body?'PUT':'GET')=>app.ok(path,{token:tokens.owner,method,body})
 const inbox='in@desk.example.test',control=management+'/automatic-notices',rules=desk+'/workflow-rules'
 const intake=async(name,headers)=>app.call('/api/integrations/email/inbound',{headers,token:'synthetic-ingress',body:{from:name+'@sender.example.test',to:inbox,
   messageId:'<'+name+'@sender.example.test>',subject:'Synthetic '+name,text:'Please review.'}})
 const solve=id=>native(desk+'/conversations/'+id,{resolved:true})
 const change=async action=>{
  const report=await native(control)
  for(const family of ['automatic','survey','workflow'])await native(control,{family,action,revision:(family==='automatic'?report:report[family]).revision})
 }
 const tick=()=>app.scheduled({'x-test-clock':'advance'},{after:600000})
 const interrupt=statement=>({'x-test-fault':'db-interrupt','x-test-statement':statement})
 await native(management+'/email-settings',{from_name:'Desk',from_address:'out@desk.example.test',inbound_address:inbox,is_enabled:true})
 const defaults=(await native(management+'/notification-triggers')).data
 await native(management+'/notification-triggers',{triggers:[{...defaults.find(r=>r.event==='ticket_solved'),channel:'widget',brand_id:project,enabled:false}]})
 await native('/api/outcomes/projects/'+project+'/settings',{enabled:true,scale:'five',locale:'en',delayMinutes:5,expiresDays:7})
 const {rule}=await native(rules,{kind:'event',event_kind:'changed',name:'Urgent triage',conditions:{all:[{field:'priority',op:'eq',value:'high'}]},
  actions:[{type:'notify',kind:'customer_update',message:'Checking now.'},{type:'priority',priority:'urgent'}]},'POST')
 await native(rules+'/'+rule.id+'/publish',{},'POST')
 const saved=()=>Promise.all(['notification_triggers','email_settings','csat_settings','workflow_rule_versions'].map(table=>app.sql('SELECT * FROM '+table+' WHERE project_id=?',project)))
 const expected=await saved()
 const before=(await intake('before')).data.conversationId,queued=(await intake('queued')).data.conversationId
 await solve(before)
 await app.scheduled()
 assert.equal(attempts.length,3)
 const priority=(id,headers)=>app.call(desk+'/conversations/'+id+'/ticket',{token:tokens.owner,headers,method:'PATCH',body:{priority:'high'}})
 await priority(queued,interrupt('INSERT OR IGNORE INTO workflow_notifications'))
 await intake('pending',interrupt('INSERT INTO conversation_outbox'))
 await app.close();app=await open(candidate)
 const pending=await native(control)
 assert.ok(pending.activity.pending_outbox_messages>0)
 assert.ok(pending.workflow.notifications.some(n=>n.customer&&n.state==='pending'))
 assert.equal(pending.survey.pending,1)
 await change('hold')
 const held=await native(control)
 const during=(await intake('during')).data.conversationId
 await solve(during)
 await app.close();app=await open(compatibility)
 const back=await native(control)
 for(const current of [back,back.workflow,back.survey])assert.equal(current.held,true)
 assert.equal(back.revision,held.revision)
 await native(management+'/settings',{support_hours:'Weekdays'})
 await tick()
 assert.equal(attempts.length,3)
 assert.equal((await native(desk+'/conversations/'+queued+'/ticket')).data.priority,'urgent')
 const report=await native(control)
 assert.ok(report.workflow.notifications.some(n=>n.state==='held'))
 assert.equal(report.survey.suppressed,2)
 assert.equal(report.activity.pending_outbox_messages,0)
 const deferred=(await intake('deferred')).data.conversationId
 await solve(deferred)
 await change('restore')
 await app.close();app=await open(compatibility)
 await tick()
 assert.equal(attempts.length,3)
 assert.equal((await native(control)).survey.suppressed,3)
 assert.deepEqual(await saved(),expected)
 const fresh=(await intake('fresh')).data.conversationId
 await app.scheduled()
 await priority(fresh)
 await solve(fresh)
 await tick()
 assert.equal(attempts.length,7)
 assert.ok(attempts.slice(3).every(m=>[].concat(m.to).includes('fresh@sender.example.test')))
 await app.close();app=await open(candidate)
 await tick()
 assert.equal(attempts.length,7)
 assert.deepEqual(await saved(),expected)
 assert.deepEqual(unexpected,[])
 console.log('Prior → holds → compatibility return → restore → restart → upgrade. Three prior and four fresh intercepted requests. No catch-up.')
}finally{
 await app?.close()
 await rm(persist,{recursive:true,force:true})
}
