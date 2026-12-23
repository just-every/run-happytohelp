import assert from 'node:assert/strict'
import {message} from './email/app.mjs'
import {selfServiceFixture} from './self-service-fixture.mjs'
export async function requestFormsJourney(){
 const f=await selfServiceFixture(),{app,p,owner,admin,api,reason,order,internal,form,valid,signin}=f,path=`${api}/${form.id}/submissions`
 try{
  const missing=await app.call(path,{body:{...valid,fields:{[reason.id]:'refund'}},status:422});assert.equal(missing.data.field,order.id);assert.match(missing.data.error,/Order number/)
  const pattern=await app.call(path,{body:{...valid,fields:{[reason.id]:'refund',[order.id]:'incorrect'}},status:422});assert.equal(pattern.data.field,order.id)
  assert.equal((await app.call(path,{body:{...valid,fields:{[reason.id]:'question',[order.id]:'NS-101'}},status:422})).data.code,'inactive_field')
  const before=await app.first('SELECT count(*) n FROM conversations WHERE project_id=?',p)
  assert.equal((await app.call(path,{body:valid,status:428})).data.code,'email_verification_required')
  assert.equal((await app.first('SELECT count(*) n FROM conversations WHERE project_id=?',p)).n,before.n)
  assert.equal((await app.call(path,{body:{...valid,turnstileToken:'bad'},status:422})).data.field,'turnstileToken')
  assert.equal((await app.call(path,{body:{...valid,turnstileToken:'wrong-site'},status:422})).data.code,'challenge_failed')
  const publicForm=(await app.ok(`${api}/${form.id}?locale=es`)).data;assert.equal(publicForm.title,'Problema con un pedido');assert.equal(publicForm.fields.find(v=>v.id===order.id).label,'Número de pedido');assert.ok(!JSON.stringify(publicForm).includes(internal.id))
  const forbidden=await app.call(admin,{...owner,body:{...f.config,fields:[{fieldId:internal.id}]},status:400});assert.match(forbidden.data.error,/internal/)
  assert.equal((await app.call(admin,{token:f.workspace.tokens.operator,body:f.config})).status,403)
  assert.equal((await app.call(`${api}/${form.id}`,{headers:{Cookie:'h2h_portal=not-a-proof'}})).status,200)
  // Configure both consumers through the same settings doors leads use. The
  // selected form and typed answer must survive admission into routing and SLA.
  const dashboard=`/api/dashboard/projects/${p}`,manage=async(path,body)=>{const result=await app.ok(dashboard+path,{...owner,body});return result.data??result}
  const calendar=await manage('/workflow-calendars',{name:'Always available',timezone:'America/New_York',weekly:Array.from({length:7},(_,day)=>({day,start:'00:00',end:'24:00'})),holidays:'none',closures:[]})
  const policyInput={name:'Refund form response',calendar_id:calendar.id,conditions:{form_ids:[form.id],fields:{[reason.id]:'refund'}},first_response_minutes:60}
  const policy=await manage('/sla-policies',policyInput)
  for(const conditions of [{fields:{[reason.id]:42}},{fields:{[internal.id]:7}},{fields:{unknown:'refund'}},{form_ids:[f.foreign.projectId]}]){
   assert.equal((await app.call(dashboard+'/sla-policies',{...owner,body:{...policyInput,conditions}})).status,400,'invalid, restricted and foreign references cannot select a policy')
  }
  await app.ok(dashboard+'/routing-operators',{...owner,method:'PUT',body:{operators:[{user_id:f.workspace.users.operator,available:true,capacity:10,skills:[]}]}})
  const routing=await manage('/workflow-rules',{name:'Route refund form',kind:'routing',position:0,conditions:{all:[{field:'form_id',op:'eq',value:form.id},{field:`field:${reason.id}`,op:'eq',value:'refund'}]},actions:[],routing:{strategy:'named',user_id:f.workspace.users.operator,skills:[]}})
  await manage(`/workflow-rules/${routing.rule.id}/publish`,{})
  const customer=await signin('rosa@example.com',`/help/${p}/requests/${form.id}`)
  assert.equal(customer.location,`/help/${p}/requests/${form.id}`);assert.equal((await app.call(customer.path)).status,400)
  // CC authority comes from independent authenticated mail, never a typed form address.
  const cc='synthetic-happytohelp-1@customer.example'
  await app.email(message({id:'synthetic-happytohelp-form-cc',from:cc,to:'help@example.com',text:'Please help with my own order.'}),{from:cc,to:'help@example.com',direct:true})
  assert.equal((await app.call(path,{...customer,body:{...valid,cc:['not an address']},status:422})).data.field,'cc')
  const ignored='synthetic-happytohelp-2@customer.example'
  const article=(await app.call(`/api/knowledge/${p}/articles`,{...owner,body:{title:'Refund help',slug:'refund-help',content:'Contact support after checking the charge.',status:'published'},status:201})).data
  const view=(await app.call(`/api/knowledge/public/${p}/events`,{body:{kind:'view',slug:'refund-help',locale:'es'},status:200})).data.eventId
  const submitted={...valid,afterReading:view,cc:[cc,ignored,'  ROSA@EXAMPLE.COM  ','rosa@example.com']}
  const formBefore=(await app.first('SELECT count(*) n FROM conversations WHERE project_id=?',p)).n
  const created=await app.call(path,{...customer,body:{...submitted,locale:'es'},status:201}),id=created.data.ticket.id;assert.equal(created.data.ticket.status,'open')
  const values=await app.sql('SELECT field_id,value_json FROM ticket_field_values WHERE conversation_id=?',id);assert.deepEqual(Object.fromEntries(values.map(v=>[v.field_id,JSON.parse(v.value_json)])),valid.fields)
  assert.equal((await app.call(path,{...customer,body:submitted,status:200})).data.ticket.id,id)
  assert.equal((await app.call(path,{...customer,body:{...submitted,message:'Changed command'},status:409})).status,409)
  assert.equal((await app.first('SELECT count(*) n FROM conversations WHERE project_id=?',p)).n,formBefore+1)
  const acknowledgments=()=>f.mail.filter(mail=>mail.subject?.includes('received')&&[].concat(mail.to).includes('rosa@example.com'))
  assert.equal(acknowledgments().length,1,'a verified request-form submission acknowledges the requester once, including on exact-command replay')
  assert.equal(acknowledgments()[0].headers['X-Auto-Response-Suppress'],'All')
  const ccNotices=()=>f.mail.filter(mail=>mail.subject?.includes('received')&&mail.text?.includes('#'+id.slice(0,8).toUpperCase())&&[].concat(mail.to).includes(cc))
  assert.equal(ccNotices().length,1,'the form acknowledges its independently proven CC once, including replay')
  assert.equal(ccNotices()[0].headers['X-Auto-Response-Suppress'],'All')
  for(const copy of [...ccNotices(),...acknowledgments()]){assert.equal([].concat(copy.to).length,1);assert.ok(!copy.cc?.length&&!copy.bcc?.length)}
  assert.equal(f.mail.filter(copy=>[].concat(copy.to).includes(ignored)).length,0)
  assert.equal((await app.first('SELECT count(*) n FROM conversation_participants WHERE conversation_id=?',id)).n,1,'self and unknown CC add no participant')
  assert.equal((await app.first('SELECT count(*) n FROM conversation_participants cp JOIN contacts ct ON ct.id=cp.contact_id WHERE cp.conversation_id=? AND ct.email=?',id,cc)).n,1)
  assert.equal((await app.call(path,{...customer,body:valid,status:409})).status,409,'removing CC changes the durable intent')
  await app.configure({})
  assert.equal((await app.call(path,{...customer,body:submitted,status:200})).data.ticket.id,id)
  assert.equal(ccNotices().length,1,'restart and replay preserve the frozen acknowledgment')
  const analytics=(await app.call(`/api/knowledge/${p}/analytics`,{...owner,status:200})).data
  assert.equal(analytics.articles.find(row=>row.articleId===article.id).tickets,1,'an admitted request after an article view is attributed once despite replay')
  const foreignEmail='synthetic-happytohelp-foreign@customer.example'
  await app.db.prepare('INSERT INTO contacts(id,project_id,email,created_at,is_verified,external_id) VALUES(?,?,?,?,1,?)').bind('synthetic-happytohelp-foreign',f.foreign.projectId,foreignEmail,Date.now(),foreignEmail).run()
  const shapes=[]
  for(const [index,addresses] of [[cc],[ignored],[foreignEmail],['  ROSA@EXAMPLE.COM  ']].entries()){
   const next=await app.call(path,{...customer,body:{...valid,localId:`synthetic-happytohelp-cc-${index}`,cc:addresses},status:201})
   shapes.push([Object.keys(next.data).sort(),Object.keys(next.data.ticket).sort(),Object.keys(next.data.message).sort()])
   assert.ok(!JSON.stringify(next.data).includes(addresses[0]),'response reveals no CC admission or contact data')
   assert.equal((await app.call(path,{...customer,body:{...valid,localId:`synthetic-happytohelp-cc-${index}`,cc:addresses},status:200})).data.ticket.id,next.data.ticket.id)
  }
  assert.ok(shapes.every(shape=>JSON.stringify(shape)===JSON.stringify(shapes[0])))
  assert.equal(f.mail.filter(copy=>[].concat(copy.to).some(address=>[ignored,foreignEmail].includes(address))).length,0)
  const ticket=(await app.ok(`${dashboard}/conversations/${id}/ticket`,owner)).data
  assert.equal(ticket.assigned_to,f.workspace.users.operator,'the selected form and typed field route the ticket')
  const sla=(await app.ok(`${dashboard}/conversations/${id}/sla`,owner)).data
  assert.equal(sla.policy.id,policy.id,'the selected form and typed field select its SLA')
  const response=sla.clocks.find(clock=>clock.metric==='first_response')
  assert.equal(response.due_at,response.started_at+60*60000,'the form request has a one-hour response commitment')
  const question=await app.ok(path,{...customer,body:{...valid,localId:'question-not-refund',fields:{[reason.id]:'question'}}}),questionId=question.ticket.id
  assert.equal((await app.ok(`${dashboard}/conversations/${questionId}/ticket`,owner)).data.assigned_to,null,'a nonmatching answer does not route')
  assert.equal((await app.ok(`${dashboard}/conversations/${questionId}/sla`,owner)).data.policy,null,'a nonmatching answer does not select the refund SLA')
  const technical=(await app.ok(admin,{...owner,body:{...f.config,title:'Technical',translations:{},fields:[{fieldId:reason.id,required:true}]}})).data
  const technicalTicket=await app.ok(`${api}/${technical.id}/submissions`,{...customer,body:{...valid,localId:'technical-refund',fields:{[reason.id]:'refund'}}})
  assert.equal((await app.ok(`${dashboard}/conversations/${technicalTicket.ticket.id}/sla`,owner)).data.policy,null,'a matching answer on another form does not select the refund SLA')
  assert.equal((await app.ok(`${dashboard}/conversations/${technicalTicket.ticket.id}/ticket`,owner)).data.assigned_to,null,'another form does not use the refund route')
  await app.configure({})
  assert.equal((await app.ok(`${dashboard}/conversations/${id}/sla`,owner)).data.policy.id,policy.id,'form-based commitments survive worker restart')
  assert.ok(await app.first("SELECT id FROM audit_events WHERE project_id=? AND action='form.submitted'",p))
  const stale=await app.call(`${admin}/${form.id}`,{...owner,method:'PUT',body:{...form,title:'Order help'}});assert.equal(stale.status,200)
  const versions=await app.ok(`${admin}/${form.id}/versions`,owner)
  assert.equal(versions.data.length,2,'create and update have immutable definition versions')
  assert.equal(versions.data[0].config.title,'Order help');assert.equal(versions.data[0].previousVersion,form.updatedAt)
  assert.equal(versions.data[1].config.title,f.config.title)
  assert.equal(versions.data[1].fields.find(field=>field.id===order.id).type,'regex','a version retains the field validator in force when saved')
  assert.equal((await app.call(`${admin}/${form.id}/versions`,{token:f.workspace.tokens.operator})).status,403)
  const originalValues=Object.fromEntries((await app.sql('SELECT field_id,value_json FROM ticket_field_values WHERE conversation_id=?',id)).map(value=>[value.field_id,JSON.parse(value.value_json)]))
  assert.deepEqual(originalValues,valid.fields,'editing a form preserves the typed values of existing requests')
  await app.configure({})
  assert.deepEqual((await app.ok(`${admin}/${form.id}/versions`,owner)).data,versions.data,'version history survives a Worker restart')

  assert.equal((await app.call(`${admin}/${form.id}`,{...owner,method:'PUT',body:form})).status,409)
  assert.deepEqual((await app.ok(`${admin}/${form.id}/versions`,owner)).data,versions.data,'refused stale updates cannot create history')
  assert.equal((await app.call(`${admin.replace(p,f.foreign.projectId)}/${form.id}/versions`,{token:f.foreign.tokens.owner})).data.data.length,0,'another workspace cannot read a form history')
  const fieldPath=`/api/management/projects/${p}/ticket-fields/${order.id}`
  await app.ok(fieldPath,{...owner,method:'PATCH',body:{name:'Order reference'}})
  const fieldVersions=(await app.ok(fieldPath+'/versions',owner)).data
  assert.equal(fieldVersions.length,2);assert.equal(fieldVersions[0].definition.name,'Order reference');assert.equal(fieldVersions[1].definition.name,'Order number')
  assert.equal(fieldVersions[0].previousVersion,fieldVersions[1].version)
  assert.equal((await app.call(fieldPath+'/versions',{token:f.workspace.tokens.operator})).status,403)
  assert.equal((await app.call(`/api/management/projects/${p}/ticket-fields/${internal.id}/versions`,{token:f.workspace.tokens.admin})).status,403,'settings authority does not reveal a field restricted to the owner')
  assert.equal((await app.call(fieldPath,{...owner,method:'DELETE'})).status,400,'deleting a used field cannot erase old ticket values')
  assert.deepEqual((await app.ok(fieldPath+'/versions',owner)).data,fieldVersions,'refused deletes add no field version')
  assert.deepEqual(Object.fromEntries((await app.sql('SELECT field_id,value_json FROM ticket_field_values WHERE conversation_id=?',id)).map(row=>[row.field_id,JSON.parse(row.value_json)])),valid.fields)
  await app.configure({})
  assert.deepEqual((await app.ok(fieldPath+'/versions',owner)).data,fieldVersions,'field versions survive restart')
  const late=(await app.ok(`/api/management/projects/${p}/ticket-fields`,{...owner,body:{name:'Late request detail',type:'text'}})).data
  const raced=await app.call(`/api/management/projects/${p}/ticket-fields/${late.id}`,{...owner,method:'DELETE',headers:{'x-test-statement':'INSERT INTO audit_events','x-test-before-statement':`INSERT INTO ticket_field_values(project_id,conversation_id,field_id,value_json) VALUES('${p}','${id}','${late.id}','"synthetic-happytohelp-6"')`}})
  assert.equal(raced.status,409,'a value arriving after the deletion preflight still protects the field')
  const afterRace=(await app.ok(`${dashboard}/conversations/${id}/ticket`,owner)).data
  assert.equal(afterRace.fields[late.id],'synthetic-happytohelp-6')
  assert.equal((await app.ok(`/api/management/projects/${p}/ticket-fields/${late.id}/versions`,owner)).data.length,1,'a refused deletion adds no version')
  await app.ok(fieldPath,{...owner,method:'PATCH',body:{read_roles:['owner'],write_roles:['owner']}})
  assert.equal((await app.call(`${admin}/${form.id}/versions`,{token:f.workspace.tokens.admin})).status,403,'form history honors a later field-read restriction')
  assert.equal((await app.ok(`${admin}/${form.id}/versions`,owner)).data.length,2,'the permitted owner retains access to the same history')
  await app.ok(fieldPath,{...owner,method:'PATCH',body:{read_roles:[],write_roles:[]}})


  const {accountLookupJourney}=await import('./account-lookup-journey.mjs')
  await accountLookupJourney(f,customer)

  // Fields created with the UI defaults, or its documented empty read list,
  // can be published without widening staff edit permission.
  const defaults=['owner','admin','operator','collaborator','api'],edits=['owner']
  const readable=(await app.ok(`${dashboard}/ticket-fields`,{...owner,body:{name:'Public order reference',type:'text',read_roles:defaults,write_roles:edits}})).data
  const fieldPathPublic=`${dashboard}/ticket-fields/${readable.id}`
  const formConfig={title:'Order reference',enabled:true,fields:[{fieldId:readable.id,required:true}]}
  for(const [index,read_roles] of [defaults,[]].entries()){
   if(index)await app.ok(fieldPathPublic,{...owner,method:'PATCH',body:{read_roles}})
   assert.ok((await app.ok(admin,owner)).fields.some(field=>field.id===readable.id),'the same eligible catalogue feeds the native selector')
   const published=(await app.ok(admin,{...owner,body:formConfig})).data
   const publicDefinition=(await app.ok(`${api}/${published.id}`,customer)).data
   assert.ok(publicDefinition.fields.some(field=>field.id===readable.id))
   const submitted=await app.ok(`${api}/${published.id}/submissions`,{...customer,body:{localId:`public-order-${index}`,subject:'Order reference',message:'Please check this order.',fields:{[readable.id]:'synthetic-happytohelp-order'}}})
   assert.equal((await app.ok(`${dashboard}/conversations/${submitted.ticket.id}/ticket`,owner)).data.fields[readable.id],'synthetic-happytohelp-order')
   const operator=(await app.ok(`${dashboard}/ticket-fields`,{token:f.workspace.tokens.operator})).data.find(field=>field.id===readable.id)
   assert.equal(operator.writable,false,'publishing a form preserves staff edit restrictions')
   await app.ok(fieldPathPublic,{...owner,method:'PATCH',body:{read_roles:['owner']}})
   assert.ok(!(await app.ok(admin,owner)).fields.some(field=>field.id===readable.id),'restricted fields leave the selector')
   assert.equal((await app.call(`${api}/${published.id}`,customer)).status,404,'later read restriction withdraws the public form')
   assert.equal((await app.call(admin,{...owner,body:formConfig})).status,400,'a lead cannot publish an internal field')
  }

  await app.configure({FORMS_TURNSTILE_SECRET_KEY:undefined})
  assert.equal((await app.call(path,{body:{...valid,localId:'not-configured'},status:503})).data.code,'verification_unavailable')
  // A verified mailbox can still use the portal when anonymous submissions are disabled.
  assert.equal((await app.call(path,{...customer,body:{...valid,localId:'verified-second'},status:201})).data.ticket.status,'open')
  // Abusive anonymous sends and sign-in mail are limited at their public doors.
  await app.configure({RATE_LIMITS:JSON.stringify({conversationsPerIpHour:1})})
  await app.call(path,{body:{...valid,localId:'limited-request'},status:429})
  let limited
  for(let attempt=0;attempt<16;attempt++){
   limited=await app.call(`/api/portal/${p}/access/request`,{headers:{Origin:'https://app.example'},body:{email:'limited@example.com'}})
   if(limited.status===429)break
   assert.equal(limited.status,202)
  }
  assert.equal(limited.status,429,'email-link requests are rate limited')
  await app.configure({RATE_LIMITS:JSON.stringify({conversationsPerIpHour:1000,conversationsPerContactHour:1000})})
  // Words asking for no more mail get no automatic notice before anybody marks them: no receipt for a new
  // request, and no solved notice for a ticket that already had one. A quoted footer is not their words.
  const toRosa=()=>f.mail.filter(copy=>[].concat(copy.to).includes('rosa@example.com')).length
  const submit=async(localId,message)=>(await app.ok(path,{...customer,body:{...valid,localId,message}})).ticket.id
  const solve=ticketId=>app.ok(`/api/dashboard/projects/${p}/conversations/${ticketId}`,{...owner,method:'PUT',body:{resolved:true}})
  let mailed=toRosa()
  await solve(await submit('plain-request','My parcel never came.'));await app.scheduled()
  assert.equal(toRosa(),mailed+2,'an ordinary request earns both')
  mailed=toRosa()
  const stopped=await submit('no-more-mail','Please stop emailing me. My parcel never came.')
  await solve(stopped);await app.scheduled()
  assert.equal(toRosa(),mailed,'no receipt and no solved notice')
  // The same wish in another language, and a customer who misses our mail.
  await submit('no-more-mail-fr','Merci de votre aide. Ne m’envoyez plus d’e-mails, s’il vous plaît.');await app.scheduled()
  assert.equal(toRosa(),mailed,'the wish is read in French too')
  await submit('mail-missing-de','Ich bekomme keine E-Mails mehr von Ihnen. Warum schreiben Sie mir nicht mehr?');await app.scheduled()
  assert.equal(toRosa(),mailed+1,'a customer who misses our mail gets the receipt')
  mailed=toRosa()
  const quoting=await submit('quoted-footer','My parcel never came.\n> To stop emailing me, unsubscribe me here.')
  await app.scheduled()
  assert.equal(toRosa(),mailed+1,'quoted words hold nothing back')
  const turns=(await app.ok(`/api/portal/${p}/tickets/${quoting}`,customer))
  await app.ok(`/api/portal/${p}/tickets/${quoting}/reply`,{...customer,body:{localId:'then-asks',content:'Found it. I want no more mail, thanks.',expectedRevision:(turns.data?.ticket??turns.ticket??turns).revision}})
  mailed=toRosa()
  await solve(quoting);await app.scheduled()
  assert.equal(toRosa(),mailed,'no solved notice after they asked')
 }finally{await app.close()}
}
