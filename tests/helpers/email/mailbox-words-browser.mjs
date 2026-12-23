import assert from 'node:assert/strict'
import {createRuntime} from '../emitted-runtime.mjs'
import {auditPage,evidence,launchBrowser,viewports} from '../../journeys/kit/browser.mjs'

/** Coming back from Google or Microsoft, the owner sees at once that the mailbox is connected, also where mailboxes sit
 * behind a closed heading. A mailbox that stopped says what happened and which button helps. */
export async function mailboxWordsBrowser(){
 const runtime=await createRuntime({vars:{MAIL_MODE:'rer',RER_MAILBOX_ID:'synthetic-managed',INTEGRATION_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64')}}),shot=await evidence('mailbox-words'),browser=await launchBrowser()
 let passed=false
 try{
  const owner=await runtime.seedTenant({name:'Gable office',email:'mailbox-words@example.test',allowedOrigin:runtime.origin}),now=Date.now()
  await runtime.execute(`INSERT INTO mailbox_connections(id,project_id,provider,address,display_name,status,connected_by,created_at,updated_at,cursor_json) VALUES('office-box','${owner.projectId}','gmail','office@gable.example','Office','connected','${owner.userId}',${now},${now},NULL)`)
  const context=await browser.newContext({viewport:viewports.desktop});await context.addCookies([{name:'h2h_session',value:owner.token,url:runtime.origin}])
  const page=await context.newPage();page.setDefaultTimeout(20000)
  const settings=`${runtime.origin}/projects/${owner.projectId}/email-settings`,shown=text=>page.getByText(text)
  await page.goto(settings+'?mailbox=office-box')
  const connected=shown('office@gable.example is connected.');await connected.waitFor()
  await page.waitForFunction(node=>{const box=node.getBoundingClientRect();return box.top>=0&&box.bottom<=innerHeight},await connected.elementHandle())
  await auditPage(page,shot('connected-1440.png'));await page.setViewportSize(viewports.mobile);await auditPage(page,shot('connected-390.png'));await page.setViewportSize(viewports.desktop)
  await page.goto(settings+'?mailbox=cancelled');await shown('Access was not given, so nothing was connected.').waitFor()
  for(const [code,status,words] of [['provider_authorization_rejected','reconnect_required',/no longer lets HappyToHelp in.*Press Reconnect/],['cursor_expired','needs_backfill',/no longer remembers.*Press Backfill history/],['sync_failed','connected',/did not hand over new mail.*tries again by itself/],['sign_in_refused','connected',/refused the sign-in.*press Reconnect/]]){
   await runtime.execute(`UPDATE mailbox_connections SET error_code='${code}',status='${status}' WHERE id='office-box'`)
   await page.goto(settings+'?mailbox=office-box');await shown(words).waitFor()
   const text=await page.locator('main').innerText();assert.ok(!text.includes(code),'no code is shown');if(status!=='connected')assert.ok(!/office@gable\.example is connected\./.test(text),'a stopped mailbox is not called connected')
  }
  await auditPage(page,shot('stopped-1440.png'))
  passed=true
 }finally{await browser.close();await runtime.close(passed)}
}
