import assert from 'node:assert/strict'

/** The emitted dashboard and real failed authorization: a different signed-in
 * account cannot save this workspace. No route or response interception. */
export async function replyModeBrowserJourney({runtime,browser,shot}){
 const owner=await runtime.seedTenant({name:'AI reply modes',email:'modes@example.test',allowedOrigin:runtime.origin})
 const other=await runtime.seedTenant({name:'Other workspace',email:'other-modes@example.test',allowedOrigin:runtime.origin})
 const context=await browser.newContext({viewport:{width:1440,height:1000}})
 try{
  await context.addCookies([{name:'h2h_session',value:owner.token,url:runtime.origin}])
  const page=await context.newPage();page.setDefaultTimeout(20000)
  await page.goto(`${runtime.origin}/projects/${owner.projectId}/ais`)
  const select=page.getByLabel('AI replies',{exact:true}),path=`/api/management/projects/${owner.projectId}/ai`
  await select.waitFor();assert.equal(await select.inputValue(),'auto')
  const saved=page.waitForResponse(response=>new URL(response.url()).pathname===path&&response.request().method()==='PUT')
  await select.selectOption('draft');assert.equal((await saved).status(),200)
  await page.waitForFunction(()=>!document.querySelector('#ai_reply_mode').disabled)
  assert.equal(await select.inputValue(),'draft')
  await page.getByText('Draft, because that was chosen here.',{exact:true}).waitFor()
  await page.reload();await select.waitFor();assert.equal(await select.inputValue(),'draft','the successful choice persists')
  // Beside the choice stands what still goes to customers by itself, until the owner answers.
  const still=page.getByTestId('still-by-themselves'),automatic=async()=>Object.fromEntries((await (await fetch(runtime.origin+path.replace(/ai$/,'automatic-messages'),{headers:{Authorization:`Bearer ${owner.token}`}})).json()).data.messages.map(message=>[message.id,message.on]))
  await still.waitFor();assert.equal((await automatic()).away_reply,true,'nothing goes off before he answers')
  for(const width of [390,1440]){await page.setViewportSize({width,height:1000});await page.screenshot({path:shot(`still-by-themselves-${width}.png`),fullPage:true})}
  await still.getByLabel('Keep: “Request solved” email').check()
  await still.getByRole('button',{name:'Turn off 3, keep 1'}).click()
  await page.getByText(/^Turned off: Away message in chat, “Request received” email, Rating request in chat\./).waitFor()
  assert.deepEqual(await automatic(),{away_reply:false,request_received:false,ticket_solved:true,chat_rating:false,survey:false})
  await page.reload();await select.waitFor();await page.getByText('Draft, because that was chosen here.',{exact:true}).waitFor();assert.equal(await still.count(),0,'answered once')
  await context.addCookies([{name:'h2h_session',value:other.token,url:runtime.origin}])
  const refused=page.waitForResponse(response=>new URL(response.url()).pathname===path&&response.request().method()==='PUT')
  await select.selectOption('off');assert.equal((await refused).status(),403)
  await page.locator('#ai_reply_mode-error').waitFor()
  assert.equal(await select.inputValue(),'draft','a failed save shows the stored mode again')
  assert.match(await page.locator('#ai_reply_mode-error').innerText(),/access|permission|member/i)
  const read=await fetch(runtime.origin+path,{headers:{Authorization:`Bearer ${owner.token}`}})
  assert.equal(read.status,200);assert.equal((await read.json()).data.ai_reply_mode,'draft')
  // Assertions use one width; the changed screen is captured once at each proof width.
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:1000})
   await page.screenshot({path:shot(`ai-reply-mode-failed-${width}.png`),fullPage:true})
  }
 }finally{await context.close()}
}
