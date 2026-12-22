import assert from 'node:assert/strict'

/** The published native contact door writes to the bound inbox without granting mailbox access. */
export async function publicContactProof(runtime,request,tenant,other){
 assert.equal((await request('/contact')).status,503,'an unbound installation never guesses a tenant')
 await runtime.execute(`UPDATE owner_setup SET claim_id='${tenant.userId}' WHERE singleton=1; INSERT INTO h2h_business_project VALUES(1,'${tenant.projectId}','${tenant.userId}')`)
 try{
  const setup=await request(`/api/management/projects/${tenant.projectId}/activation/check`,{token:tenant.token,body:{step:'widget_origin'}})
  assert.equal(setup.status,200,await setup.clone().text())
  const contact=await request('/contact');assert.equal(contact.status,303)
  assert.equal(contact.headers.get('location'),`/help/${tenant.projectId}/requests#launch-chat`)
  const forms=await (await request(`/api/forms/${tenant.projectId}`)).json();assert.equal(forms.data.length,1)
  const definition=forms.data[0],published=await request(`/help/${tenant.projectId}/requests/${definition.id}`)
  assert.equal(published.status,200)
  const formHtml=await published.text();assert.match(formHtml,/<form id="customer-request"/)
  const settings=await (await request(`/api/management/projects/${tenant.projectId}/widget-settings`,{token:tenant.token})).json()
  const signedOutRoot=await request('/')
  assert.equal(signedOutRoot.status,302,'an empty configured install sends visitors to native sign-in')
  assert.equal(signedOutRoot.headers.get('location'),'/login')
  assert.match(signedOutRoot.headers.get('cache-control')||'',/no-store/)
  for(const path of ['/', '/docs', '/run', '/contract', `/help/${tenant.projectId}`, `/help/${tenant.projectId}/requests`]){
   const response=await request(path,{token:path==='/'?tenant.token:undefined});assert.equal(response.status,200,path)
   const html=await response.text();assert.ok(html.includes(`data-widget-key="${settings.widgetKey}"`),path+' publishes its own widget')
   assert.match(html,/data-config="[^\"]*requireEmail/)
   for(const href of [...html.matchAll(/href="(\/run|\/contract|\/docs(?:\/getting-started)?)"/g)].map(match=>match[1]))assert.equal((await request(href)).status,200,'native public navigation '+href)
  }
  // With Require email off, the pages stop asking and a visitor with no address reads the answer in the chat.
  const collect=value=>request(`/api/management/projects/${tenant.projectId}/widget-settings`,{token:tenant.token,method:'PUT',body:{settings:{collect:{require_email:value}}}})
  assert.equal((await collect(false)).status,200)
  for(const path of [`/help/${tenant.projectId}`,`/help/${tenant.projectId}/requests`])assert.match(await (await request(path)).text(),/data-config="\{&quot;requireEmail&quot;:false/,path)
  const unnamed=await (await request('/api/identity/widget/session',{headers:{Origin:runtime.origin},body:{widgetKey:settings.widgetKey}})).json()
  const chat=await (await request('/api/conversations',{token:unnamed.token,body:{projectId:tenant.projectId}})).json(),turns=`/api/conversations/${chat.id}/messages`
  assert.ok((await request(turns,{token:unnamed.token,body:{localId:'no-address-question',content:'Do you ship on Fridays?',expectedRevision:0}})).ok)
  const read=await (await request(turns,{token:tenant.token})).json()
  assert.ok((await request(turns,{token:tenant.token,body:{localId:'no-address-answer',content:'Yes, until noon.',expectedRevision:read.revision,expectedLastMessageId:read.lastMessageId}})).ok)
  assert.ok(JSON.stringify(await (await request(turns,{token:unnamed.token})).json()).includes('Yes, until noon.'))
  assert.equal((await collect(true)).status,200)
  // The chat promises no mail while the workspace's mail switch is off.
  const mailMode=async()=>(await (await request(`/api/widget/settings?widgetKey=${settings.widgetKey}`,{headers:{Origin:runtime.origin}})).json()).mailMode
  assert.equal(await mailMode(),'remote')
  const off=await request(`/api/management/projects/${tenant.projectId}/email-settings`,{token:tenant.token,method:'PUT',body:{from_address:'support@public-forms.example.test',is_enabled:false}})
  assert.equal(off.status,200,await off.clone().text())
  assert.equal(await mailMode(),'unavailable')
  await runtime.execute(`DELETE FROM email_settings WHERE project_id='${tenant.projectId}'`)
  assert.doesNotMatch(await (await request(`/help/${other.projectId}`)).text(),/data-widget-key=/,'another tenant never inherits the installation inbox')
  const session=await (await request('/api/identity/widget/session',{headers:{Origin:runtime.origin},body:{widgetKey:settings.widgetKey,email:'typed-public@example.test'}})).json()
  assert.equal(session.verified,false)
  const conversation=await (await request('/api/conversations',{token:session.token,body:{projectId:tenant.projectId}})).json()
  const sent=await request(`/api/conversations/${conversation.id}/messages`,{token:session.token,body:{localId:'public-contact-message',content:'Please help me with this installation.',expectedRevision:0}})
  assert.ok(sent.ok,await sent.clone().text())
  assert.equal((await request(`/api/portal/${tenant.projectId}/tickets`,{token:session.token})).status,401,'typed email has no portal authority')
  const inbox=await (await request(`/api/dashboard/projects/${tenant.projectId}/conversations`,{token:tenant.token})).json()
  assert.ok(JSON.stringify(inbox).includes(conversation.id),'the native owner inbox receives the visitor request')
  // Rechecking Setup must not republish a form the owner deliberately disabled.
  const stored=(await (await request(`/api/forms/projects/${tenant.projectId}/forms`,{token:tenant.token})).json()).data[0]
  const disabled=await request(`/api/forms/projects/${tenant.projectId}/forms/${definition.id}`,{method:'PATCH',token:tenant.token,body:{updatedAt:stored.updatedAt,enabled:false}});assert.ok(disabled.ok,await disabled.clone().text())
  assert.equal((await request(`/api/management/projects/${tenant.projectId}/activation/check`,{token:tenant.token,body:{step:'widget_origin'}})).status,200)
  assert.equal((await (await request(`/api/forms/${tenant.projectId}`)).json()).data.length,0)
 }finally{
  await runtime.execute("DELETE FROM h2h_business_project; UPDATE owner_setup SET claim_id='existing-installation' WHERE singleton=1")
 }
}
