import assert from 'node:assert/strict'
import {browserRequest} from '../../journeys/kit/browser-request.mjs'

/** A local reply goes back to the mailbox by hand. A stale Send cannot turn it into an answer. */
export async function mailboxReplyBrowser(origin,page,project){
 const context=page.context(),boxes=`/api/management/projects/${project}/mailboxes`,address='orders@bindery.example'
 const request=(path,data)=>browserRequest(context,data?'post':'get',origin+path,{data,maxRedirects:0})
 const read=async(path,data)=>{const result=await request(path,data);assert.ok(result.ok(),path);return result.json()}
 const auth=new URL((await read(boxes+'/connect',{provider:'microsoft',mode:'follow',sharedMailbox:address})).url)
 assert.equal((await request('/api/management/mailboxes/oauth/microsoft/callback?code=synthetic&state='+auth.searchParams.get('state'))).status(),302)
 const box=(await read(boxes)).data.find(row=>row.address===address)
 await read(`${boxes}/${box.id}/poll`,{})
 const deadline=Date.now()+60000
 while(!(await read('/api/conversations')).conversations.some(row=>row.subject==='Saturday class')){
  assert.ok(Date.now()<deadline,'the read brought the shared mailbox ticket into Inbox')
  await new Promise(resolve=>setTimeout(resolve,250))
 }
 await page.goto(`${origin}/projects/${project}/conversations?view=open`)
 await page.getByText('Saturday class',{exact:true}).first().click({timeout:60000})
 const editor=page.getByRole('textbox',{name:'Reply to conversation'}),text='Hi Tara,\n\nWe can move just one seat. Please confirm.'
 await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Reply to conversation"]:enabled'))
 await editor.fill('Hi Tara,')
 await editor.fill(text)
 page.once('dialog',dialog=>dialog.accept())
 await page.reload()
 const copy=page.getByRole('button',{name:'Copy reply'})
 await page.waitForFunction(value=>document.querySelector('textarea[aria-label="Reply to conversation"]')?.value===value,text)
 const footer=page.locator('.chat-footer')
 assert.ok((await footer.innerText()).includes(address))
 assert.ok((await footer.innerText()).includes('Saturday class'))
 const id=new URL(page.url()).pathname.split('/').pop(),path='/api/conversations/'+id+'/messages'
 const before=await read(path)
 await context.grantPermissions(['clipboard-read','clipboard-write'],{origin})
 await editor.press('Control+Enter')
 await copy.click()
 await page.waitForFunction(async value=>await navigator.clipboard.readText()===value,text)
 assert.equal(await editor.inputValue(),text)
 const stale=await request(path,{localId:crypto.randomUUID(),expectedRevision:before.revision,content:text,resolve:true})
 assert.equal(stale.status(),409)
 assert.deepEqual((await read(path)).messages,before.messages)
 assert.equal((await read('/api/conversations/'+id)).resolved_at,null)
 await context.clearPermissions()
}
