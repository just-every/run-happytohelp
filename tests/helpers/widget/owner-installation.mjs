import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {writeFile} from 'node:fs/promises';
import {createRuntime} from '../emitted-runtime.mjs';
import {launchBrowser,viewports,evidence} from '../../journeys/kit/browser.mjs';

// One owner installs the emitted widget on a separate website and recovers a denied address.
// Product APIs, CORS, sessions, sockets, persisted messages and the dashboard are all real.
export async function ownerInstallationBrowser() {
 const reservation=createServer();await new Promise(resolve=>reservation.listen(0,'127.0.0.1',resolve));const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
 const runtime=await createRuntime({port,vars:{APP_ORIGIN:`http://127.0.0.1:${port}`,H2H_LOCAL:'true',EMAIL_PROVIDER:'development',EMAIL_FROM:'support@localhost.test'}}),browser=await launchBrowser(),origin=runtime.origin,shot=await evidence('owner-widget');
 const context=await browser.newContext({viewport:viewports.desktop,permissions:['clipboard-read','clipboard-write']}),page=await context.newPage();page.setDefaultTimeout(20000);
 const errors=[];page.on('pageerror',error=>errors.push(error.message));let site,snippet='',passed=false;
 const api=async(path,body,token,method=body===undefined?'GET':'POST',headers={})=>{const response=await fetch(origin+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{ }),...headers},body:body===undefined?undefined:JSON.stringify(body)});assert.ok(response.ok,`${method} ${path}: ${response.status}`);return response.json();};
 const send=async()=>{const pending=page.waitForResponse(response=>/\/api\/conversations\/[^/]+\/messages$/.test(new URL(response.url()).pathname)&&response.request().method()==='POST');await page.getByRole('button',{name:'Send message',exact:true}).click();const receipt=await pending;assert.equal(receipt.status(),200,'the widget message is durably admitted');await receipt.finished();};
 const proof=async(name,target=page)=>{for(const viewport of Object.values(viewports)){await target.setViewportSize(viewport);await target.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await target.screenshot({path:shot(`after-${name}-${viewport.width}.png`),fullPage:true,animations:'disabled'});}await target.setViewportSize(viewports.desktop);};
 try {
  site=createServer((_request,response)=>{response.setHeader('Content-Type','text/html');response.end(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>ChargeDesk</title></head><body><h1>ChargeDesk</h1><p>Questions about your workspace? Chat with our support team.</p>${snippet}</body></html>`);});await new Promise(resolve=>site.listen(0,'127.0.0.1',resolve));const website=`http://127.0.0.1:${site.address().port}`;
  const owner={email:'synthetic-hh-widget@example.test',password:'synthetic-hh-widget-password',name:'ChargeDesk',ownerName:'Owner'};
  const {projectId,userId}=await api('/api/identity/bootstrap',{...owner,allowedOrigin:website}),{token}=await api('/api/identity/login',owner),manage=`/api/management/projects/${projectId}`;
  const initialWidget=await api(manage+'/widget-settings',undefined,token);
  assert.equal(initialWidget.previewAgent.name,owner.name+' support','a placeholder account is presented to customers as business support');
  assert.equal((await api(manage+'/widget-owner-name',undefined,token)).name,'Owner','the public fallback leaves the actual account name for onboarding');
  await runtime.presenceAwayOff(projectId);await context.addCookies([{name:'h2h_session',value:token,url:origin}]);
  await page.goto(origin+`/projects/${projectId}/activation`);await page.getByLabel('Your name',{exact:true}).waitFor();assert.equal(await page.getByLabel('Your name',{exact:true}).inputValue(),'');await page.getByTestId('setup-list').waitFor();await proof('setup-name');
  const saved=page.waitForResponse(response=>new URL(response.url()).pathname.endsWith('/widget-owner-name')&&response.request().method()==='POST');
  await page.getByLabel('Your name',{exact:true}).fill('Sam Ortiz');await page.getByRole('button',{name:'Save name',exact:true}).click();assert.equal((await saved).status(),200,'the name is saved');await page.getByTestId('setup-list').waitFor();
  assert.equal((await api(manage+'/widget-owner-name',undefined,token)).name,'Sam Ortiz');assert.equal((await api(manage+'/widget-settings',undefined,token)).previewAgent.name,'Sam Ortiz','the actual reply name is retained after onboarding');
  await page.locator('.navbar-profile-name').filter({hasText:'Sam Ortiz'}).waitFor();
  await page.locator('[data-local-trial]').click();
  const trialLink=page.getByRole('link',{name:'Open test chat',exact:true});
  await trialLink.waitFor();
  assert.equal(await page.locator('[data-skipped="widget_seen"]').count(),1);
  assert.equal(await page.locator('[data-skipped="model_key"]').count(),1);
  const trialOpened=context.waitForEvent('page');
  await trialLink.click();
  const trial=await trialOpened;
  const trialEmail=trial.getByLabel('Your email, so we can reply',{exact:true});
  await trialEmail.waitFor();
  const trialHeader=trial.locator('.happytohelp-chat-header');
  assert.equal(await trialHeader.locator('.happytohelp-agent-avatar').innerText(),'C');
  assert.doesNotMatch(await trialHeader.innerText(),/^\s*•|\n\s*•/);
  const followupProof=[];
  for(const viewport of Object.values(viewports)){
   await page.setViewportSize(viewport);await trial.setViewportSize(viewport);
   followupProof.push({width:viewport.width,trialLinkVisible:await trialLink.isVisible(),liveComposerVisible:await trial.locator('textarea[name="content"]').isVisible(),supportAvatar:await trialHeader.locator('.happytohelp-agent-avatar').innerText(),responseLines:await trialHeader.locator('.happytohelp-insight-agent-info').count()});
  }
  assert.ok(followupProof.every(seen=>seen.responseLines===0),'the header promises no answer time before the company enters one');
  await page.setViewportSize(viewports.desktop);await trial.setViewportSize(viewports.desktop);
  await trialEmail.fill('synthetic-trial-visitor@example.test');
  const trialMessage='My local test message';
  await trial.locator('textarea[name="content"]').fill(trialMessage);
  const trialDelivery=trial.waitForResponse(response=>/\/api\/conversations\/[^/]+\/messages$/.test(new URL(response.url()).pathname)&&response.request().method()==='POST');
  await trial.getByRole('button',{name:'Send message',exact:true}).click();
  const delivered=await trialDelivery;
  assert.equal(delivered.status(),200);
  const trialTicket=new URL(delivered.url()).pathname.split('/')[3];
  const inboxTicket=await api(`/api/dashboard/projects/${projectId}/conversations/${trialTicket}`,undefined,token);
  assert.equal(inboxTicket.data.project_id,projectId,'the trial creates an Inbox ticket for this workspace');
  await trial.close();
  await writeFile(shot('followup-dom.json'),JSON.stringify({observations:followupProof,testMessageAdmitted:true,workspaceInboxConfirmed:true},null,2)+'\n');
  await page.goto(origin+`/projects/${projectId}/widget-settings`);await page.locator('.widget-code').waitFor();
  const address=page.getByLabel('Your website address',{exact:true});await address.fill('https://chargedesk.example.test');
  const copy=page.getByRole('button',{name:'Copy anonymous installation code',exact:true});assert.equal(await copy.isDisabled(),true);assert.doesNotMatch(await page.locator('.widget-code__snippet').first().innerText(),/<script/);await proof('widget-code-unsaved');
  await page.getByRole('button',{name:'Save website address',exact:true}).click();await page.getByRole('status').filter({hasText:'Saved.'}).waitFor();assert.equal(await copy.isEnabled(),true);
  assert.ok(decodeURIComponent(await page.getByRole('link',{name:'Send to my developer',exact:true}).getAttribute('href')).includes('https://chargedesk.example.test'));
  await address.fill(website);await page.getByRole('button',{name:'Save website address',exact:true}).click();await page.getByRole('status').filter({hasText:'Saved.'}).waitFor();const displayedCode=await page.locator('.widget-code__snippet pre code').first().innerText();await copy.click();snippet=await page.evaluate(()=>navigator.clipboard.readText());assert.equal(snippet,displayedCode,'Copy gives the actual saved installation code');assert.match(snippet,/<script/);await proof('widget-code');
  await page.getByRole('tab',{name:'Texts',exact:true}).click();await proof('widget-texts');
  await page.getByRole('tab',{name:'Settings',exact:true}).click();
  assert.equal(await address.inputValue(),website);
  await address.fill('https://chargedesk.example.test');
  await page.getByRole('button',{name:'Save website address',exact:true}).click();
  await page.getByRole('status').filter({hasText:'Saved.'}).waitFor();
  assert.equal((await api(manage+'/widget-settings',undefined,token)).allowedOrigin,'https://chargedesk.example.test');
  await proof('widget-settings');
  await page.getByRole('tab',{name:'Code',exact:true}).click();
  assert.equal(await address.inputValue(),'https://chargedesk.example.test');
  await address.fill(website);
  await page.getByRole('button',{name:'Save website address',exact:true}).click();
  await page.getByRole('status').filter({hasText:'Saved.'}).waitFor();
  await page.goto(origin+`/projects/${projectId}/articles`);await page.getByRole('link',{name:'Open your help center',exact:true}).waitFor();assert.equal(await page.getByLabel('Your help center address',{exact:true}).inputValue(),'chargedesk');await page.getByRole('button',{name:'Save address',exact:true}).click();await page.getByText('Address saved.',{exact:true}).waitFor();
  const helpAddress=await page.getByRole('link',{name:'Open your help center',exact:true}).getAttribute('href');assert.ok(helpAddress.endsWith('/help/chargedesk'));await page.getByRole('button',{name:'Copy address',exact:true}).click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),helpAddress,'Copy address uses the actual saved public alias');assert.doesNotMatch(await page.locator('.knowledge-empty').innerText(),new RegExp(projectId));assert.equal((await fetch(origin+'/help/chargedesk')).status,200);await proof('knowledge');
  const visitor=await browser.newContext({viewport:viewports.desktop});
  try {
   const requestPage=await visitor.newPage();
   await requestPage.goto(origin+`/help/chargedesk/requests`);
   await requestPage.getByRole('heading',{name:'Contact support',exact:true}).waitFor();
   assert.equal(await requestPage.locator('#customer-request').count(),0);
   assert.doesNotMatch(await requestPage.locator('main').innerText(),/mail outbox|spam protection|hosted installation/);
   await proof('request-form',requestPage);
   await requestPage.getByRole('button',{name:'Open chat',exact:true}).waitFor();
   await requestPage.getByRole('link',{name:'chat',exact:true}).click();
   await requestPage.getByLabel('Your email, so we can reply',{exact:true}).waitFor();
  } finally {await visitor.close();}
  await page.goto(origin+`/projects/${projectId}/edit?tab=forms`);await page.getByText('Email is off on this computer, so no emails are sent or received. Chat works.',{exact:true}).waitFor();await proof('request-form-settings');
  await page.goto(origin+`/projects/${projectId}/activation`);
  for(const id of ['widget_seen','model_key']){
   await page.locator(`[data-skipped="${id}"] [data-undo]`).click();
   await page.locator(`[data-need="${id}"]`).waitFor();
  }
  const widgetPing=page.waitForResponse(response=>response.url().endsWith('/widget-events')&&response.ok()&&response.request().postDataJSON()?.action==='pingActive');
  await page.goto(website);await page.getByRole('button',{name:'Open chat',exact:true}).waitFor();await proof('widget-launcher');assert.equal(await page.locator('.happytohelp-button .happytohelp-agent-avatar').count(),0);
  await page.getByRole('button',{name:'Open chat',exact:true}).click();await page.getByLabel('Your email, so we can reply',{exact:true}).waitFor();assert.match(await page.locator('.happytohelp-chat-header').innerText(),/ChargeDesk support/);assert.doesNotMatch(await page.locator('.happytohelp-chat-header').innerText(),/Owner|Human/);assert.equal(await page.getByRole('button',{name:'Close contact details',exact:true}).count(),0);await proof('widget-first-open');
  await page.locator('textarea[name="content"]').fill('Can you help with my workspace?');await page.getByRole('button',{name:'Send message',exact:true}).click();await page.getByText('Please add an email we can reach you at.',{exact:true}).waitFor();
  await page.getByLabel('Your email, so we can reply',{exact:true}).fill('synthetic-widget-customer@example.test');await send();await page.getByText('Can you help with my workspace?',{exact:true}).waitFor();
  await widgetPing;
  const setup=await context.newPage();
  try {
   await setup.goto(origin+`/projects/${projectId}/activation`);
   await setup.locator('[data-set="widget_seen"][data-state="confirmed"]').waitFor();
   const ai=setup.locator('[data-need="model_key"]');
   await ai.getByRole('button',{name:'Show me how',exact:true}).click();
   const details=ai.locator('details');
   await details.locator('summary').click();
   const managedRestart=/rer dev --stop && rer dev\b/;
   assert.match(await details.innerText(),managedRestart);
   const handoff=await ai.getByRole('link',{name:'Send these steps to my developer',exact:true}).getAttribute('href');
   assert.match(new URL(handoff).searchParams.get('body'),managedRestart);
   await proof('setup-ai-restart',setup);
   await setup.locator('[data-need="model_key"] [data-skip]').click();
   await setup.locator('[data-setup-state="ready"]').waitFor();
   const list=setup.getByTestId('setup-list');
   assert.equal(await list.getAttribute('data-confirmed'),'3');
   assert.equal(await list.getAttribute('data-applicable'),await list.getAttribute('data-confirmed'),'every check the local trial can complete is confirmed');
   assert.equal(await list.locator('[data-set="owner_mail"]').getAttribute('data-state'),'unavailable');
   await proof('setup-local-mail',setup);
  } finally {await setup.close();}
  const session=await page.evaluate(()=>Object.entries(localStorage).filter(([key])=>key.startsWith('rer-widget:')).map(([,value])=>JSON.parse(value))[0]);
  const transcript=await api(`/api/conversations/${session.conversationId}/messages`,undefined,token);
  await api(`/api/conversations/${session.conversationId}/messages`,{localId:'synthetic-widget-owner-reply',content:'I can help with your workspace.',expectedRevision:transcript.revision,expectedLastMessageId:transcript.lastMessageId},token);
  await page.getByText('I can help with your workspace.',{exact:true}).waitFor();assert.match(await page.locator('.happytohelp-chat-header').innerText(),/Sam/);await proof('widget-replied');
  const savedWidget=(await api(manage+'/widget-settings',undefined,token)).settings;await api(manage+'/widget-settings',{...savedWidget,allowed_origin:'https://different.example'},token,'PUT');await page.evaluate(()=>localStorage.clear());await page.reload();await page.getByRole('button',{name:'Open chat',exact:true}).click();await page.getByText('Chat is unavailable right now.',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Reconnect',exact:true}).count(),0);assert.doesNotMatch(await page.locator('.happytohelp-interact').innerText(),/origin|Site owner|conversation is saved/i);await proof('widget-unavailable');
  await api(manage+'/settings',{help_center_domain:origin+'/help/chargedesk'},token,'PUT');await page.reload();await page.getByRole('button',{name:'Open chat',exact:true}).click();await page.getByRole('link',{name:'Contact support',exact:true}).waitFor();assert.ok((await page.getByRole('link',{name:'Contact support',exact:true}).getAttribute('href')).endsWith('/help/chargedesk'));await proof('widget-unavailable-contact');
  await page.goto(origin+`/projects/${projectId}/conversations`);await page.getByRole('button',{name:'Allow this address',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Allow this address',exact:true}).evaluate(element=>{const rect=element.getBoundingClientRect();return element.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));}),true,'the Inbox approval is visible and reachable above its panes');await proof('inbox-address');await page.getByRole('button',{name:'Allow this address',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();
  await page.goto(origin+`/projects/${projectId}/activation`);await page.getByRole('button',{name:'Allow this address',exact:true}).waitFor();await proof('setup-address');
  await page.getByRole('button',{name:'Allow this address',exact:true}).click();await page.getByRole('dialog').waitFor();await page.getByRole('button',{name:'Cancel',exact:true}).click();
  const widget=(await api(manage+'/widget-settings',undefined,token)).widgetKey;const denied=await fetch(origin+`/api/widget/settings?widgetKey=${widget}`,{headers:{Origin:website}});assert.equal(denied.status,403,'cancelling approval retains the denied origin');
  await page.getByRole('button',{name:'Allow this address',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Allow this address',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
  assert.equal((await fetch(origin+`/api/widget/settings?widgetKey=${widget}`,{headers:{Origin:website}})).status,200);assert.equal((await fetch(origin+`/api/widget/settings?widgetKey=${widget}`,{headers:{Origin:'https://different.example'}})).status,200,'the existing website remains allowed');
  await page.goto(website);await page.getByRole('button',{name:'Open chat',exact:true}).click();await page.getByLabel('Your email, so we can reply',{exact:true}).waitFor();await page.getByLabel('Your email, so we can reply',{exact:true}).fill('synthetic-recovered@example.test');await page.locator('textarea[name="content"]').fill('Chat works on the added address.');await send();await page.getByText('Chat works on the added address.',{exact:true}).waitFor();
  const recovered=await page.evaluate(()=>Object.entries(localStorage).filter(([key])=>key.startsWith('rer-widget:')).map(([,value])=>JSON.parse(value))[0]),recoveredTranscript=await api(`/api/conversations/${recovered.conversationId}/messages`,undefined,token);
  await api(`/api/conversations/${recovered.conversationId}/messages`,{localId:'synthetic-approved-address-reply',content:'I can see your new address.',expectedRevision:recoveredTranscript.revision,expectedLastMessageId:recoveredTranscript.lastMessageId},token);await page.getByText('I can see your new address.',{exact:true}).waitFor();
  await page.goto(origin+`/projects/${projectId}/widget-settings#settings`);await page.getByText('Other allowed addresses',{exact:true}).click();await proof('widget-allowed-addresses');
  await page.getByRole('button',{name:`Remove address ${website}`,exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Remove address',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
  assert.equal((await fetch(origin+`/api/widget/settings?widgetKey=${widget}`,{headers:{Origin:website}})).status,403,'removing an approval closes the added address');
  assert.equal((await fetch(origin+`/api/widget/settings?widgetKey=${widget}`,{headers:{Origin:'https://different.example'}})).status,200,'removal keeps the primary address');
  const audit=(await api(manage+'/audit?limit=200',undefined,token)).data;
  for(const [action,address] of [['widget.primary_address_changed','https://different.example'],['widget.address_allowed',website],['widget.address_removed',website]]){
   const events=audit.filter(row=>row.action===action&&row.detail.address===address);
   assert.equal(events.length,1,`${action} records the actual address change once`);
   assert.equal(events[0].actor_id,userId);
  }
  const article=await api(`/api/knowledge/${projectId}/articles`,{title:'Workspace help',slug:'workspace-help',content:'Find your workspace support here.',is_published:true},token);
  await page.goto(origin+`/projects/${projectId}/articles/${article.id||article.data?.id}`);await page.getByRole('link',{name:'Open published article',exact:true}).waitFor();await proof('article-editor');
  const foreign=await runtime.seedTenant({name:'Other support',email:'synthetic-widget-other@example.test',allowedOrigin:origin});
  const approve=async(body,auth)=>fetch(origin+manage+'/widget-addresses',{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:`Bearer ${auth}`}:{})},body:JSON.stringify(body)});
  assert.equal((await approve({address:'https://unapproved.example'})).status,401);
  assert.equal((await approve({address:'https://unapproved.example'},foreign.token)).status,403,'a foreign owner cannot approve an address');
  assert.equal((await approve({address:'file:///unapproved'},token)).status,400);
  for(const address of ['https://*','https://*.example.test']){
   assert.equal((await approve({address},token)).status,400);
   const refused=await fetch(origin+manage+'/widget-settings',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({...savedWidget,allowed_origin:address})});
   assert.equal(refused.status,400);
  }
  await runtime.execute(`UPDATE project_settings SET settings_json=json_set(settings_json,'$.widget_allowed_addresses',json_array('https://*.legacy.example')) WHERE project_id='${projectId}'`);
  const removedLegacy=await api(manage+'/widget-addresses',{address:'https://*.legacy.example'},token,'DELETE');
  assert.equal(removedLegacy.removed,true);
  assert.deepEqual((await api(manage+'/widget-addresses',undefined,token)).allowedAddresses,[],'older inert addresses remain removable');
  await context.clearCookies();await context.addCookies([{name:'h2h_session',value:foreign.token,url:origin}]);
  await page.goto(origin+`/projects/${foreign.projectId}/activation`);await page.getByLabel('Your name',{exact:true}).waitFor();assert.equal(await page.getByLabel('Your name',{exact:true}).inputValue(),'Other support','a real sign-in name is pre-filled');await proof('setup-prefilled');await page.getByRole('link',{name:'your profile',exact:true}).click();await page.locator('input[type=file]').waitFor({state:'attached'});
  assert.deepEqual(errors,[]);await writeFile(shot('receipt.json'),JSON.stringify({result:'passed',assertionWidth:1440,screenshotWidths:[1440,390],decisions:['D1','D2','D3','D17','D19','D23','D24'],flows:['saved address gates snippet and developer handoff','name persists before install','public slug resolves','local request uses chat','required email gates real message','header names actual reply','denied address stays denied on cancel','confirmed address admits session and socket while keeping prior address']},null,2)+'\n');passed=true;
 } finally {await browser.close();await runtime.close(passed);if(site)await new Promise(resolve=>site.close(resolve));}
}
