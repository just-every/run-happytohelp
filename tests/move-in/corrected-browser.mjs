import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {browserRequest} from '../journeys/kit/browser-request.mjs'
import {correctedFile} from './corrected-file.mjs'

export async function correctedBrowser({page,runtime,project,inspect}){
 const {origin}=runtime
 const post=async(path,data)=>{
  const response=await browserRequest(page.context(),'post',origin+path,{data})
  assert.ok(response.ok(),path+' '+response.status())
  return response.json()
 }
 const workspace=await post('/api/management/projects',{name:'Synthetic file recovery',allowedOrigin:origin})
 const base=origin+'/projects/'+workspace.id,move=base+'/move-in'
 const button=name=>page.getByRole('button',{name,exact:true})
 const wait=async(state,file)=>page.getByRole('heading',{name:state+': '+file,exact:true}).waitFor({timeout:120000})
 const a='synthetic-hh-A.ndjson',b='synthetic-hh-B.ndjson',again=correctedFile(true)
 const upload=async name=>{
  await page.goto(move)
  await page.getByLabel('Export file',{exact:true}).setInputFiles({name,mimeType:'application/octet-stream',buffer:name===a?correctedFile(false):again})
  const response=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/imports?'))
  await button('Upload and review').click()
  const sent=await response
  assert.ok(sent.ok())
  return sent.json()
 }
 const approve=async name=>{
  await wait('Ready for review',name)
  await button('Approve and import').click()
  await wait('Complete',name)
 }
 const download=async()=>{
  await page.goto(base+'/reports')
  const downloading=page.waitForEvent('download')
  await button('Export workspace conversations (JSON)').click()
  return (await downloading).path()
 }
 const contents=async path=>{
  const result=JSON.parse(await readFile(path,'utf8'))
  assert.equal(result.scope,'all_workspace_conversations')
  assert.ok(Number.isFinite(Date.parse(result.exportedAt)))
  return result.conversations.map(c=>{
   // Reports pages private notes by ID. Use the timestamp for the Inbox timeline.
   const ids=c.privateNotes.map(n=>n.id)
   assert.deepEqual(ids,[...new Set(ids)].sort())
   const notes=c.privateNotes.toSorted((a,b)=>a.createdAt-b.createdAt)
   for(const n of notes)assert.equal(n.source,n.content==='Local work after recovery'?'native':'imported')
   return [c.messages.map(m=>m.content),notes.map(n=>n.content)]
  }).sort()
 }
 const search=async(number,words,notes=[],linked=false)=>{
  if(linked){
   await page.getByRole('link',{name:'Check #'+number+' in Inbox',exact:true}).click()
   await page.waitForURL(url=>url.searchParams.get('q')==='#'+number)
  }else await page.goto(base+'/conversations?q='+encodeURIComponent('#'+number))
  const list=page.locator('.conversation-list-items'),items=list.locator('.conversation-item')
  if(!words){
   await list.getByRole('status').filter({hasText:'#'+number}).waitFor()
   assert.equal(await items.count(),0)
   return
  }
  await items.first().waitFor()
  assert.equal(await items.count(),1)
  await items.click()
  await page.locator('.transcript-message-content').filter({hasText:words.at(-1)}).waitFor()
  assert.deepEqual(await page.locator('.transcript-message-content p').allTextContents(),words)
  assert.deepEqual(await page.locator('.transcript-note-content p').allTextContents(),notes)
 }
 await post('/api/identity/switch-project',{projectId:workspace.id})
 try{
  await page.setViewportSize({width:1440,height:1000})
  await upload(a)
  await approve(a)
  const saved=await download()
  const original=[[['Elm'],['Control team only']],[['Please advise','Pine'],[]]]
  assert.deepEqual(await contents(saved),original)
  const prior=await upload(b)
  await wait('Ready for review',b)
  await page.getByRole('alert').filter({hasText:/#7312\b/}).waitFor()
  await approve(b)
  const refusedReview=page.url()
  await search(7312,original[1][0],[],true)
  await page.goto(refusedReview)
  await button('Inspect import for #7312').click()
  await wait('Complete',a)
  const undo=button('Undo whole import')
  const warning=page.locator('#'+await undo.getAttribute('aria-describedby'))
  assert.ok(await warning.isVisible())
  assert.match(await warning.innerText(),/#7312\b.*#73120012\b/)
  await inspect('corrected-undo-scope')
  await undo.click()
  await wait('Undone',a)
  const repeated=await upload(b)
  assert.deepEqual([repeated.data.id,repeated.alreadyImported,repeated.writes],[prior.data.id,false,0])
  assert.deepEqual(repeated.data.ticketCheck.tickets.map(t=>[t.sourceId,t.conversationId]),[['7312',null],['73120012',null]])
  // The import finished once. A file with none of its tickets here is not headed as complete, and says where it ends.
  await wait('0 of 2 tickets in your Inbox',b)
  const ending=page.getByRole('region',{name:'Current Zendesk tickets'}).getByRole('time')
  assert.equal(await ending.getAttribute('datetime'),'2026-05-04T12:00:00.000Z');assert.match(await ending.innerText(),/2026.*(?:[A-Z]{3}|[+-]\d)/)
  const missing=page.getByRole('region',{name:'Current Zendesk tickets'}).getByRole('alert')
  await missing.waitFor()
  assert.match(await missing.innerText(),/#7312\b.*#73120012\b/)
  assert.equal(await page.getByRole('link',{name:/^Open conversation /}).count(),0)
  await page.setViewportSize({width:390,height:900})
  await inspect('corrected-unavailable-390')
  const savedReview=page.url()
  assert.equal(savedReview,refusedReview)
  await page.setViewportSize({width:1440,height:1000})
  await search(7312)
  await search(73120012)
  assert.deepEqual(await contents(await download()),[])
  await page.goto(savedReview)
  await button('Review again').click()
  await wait('Ready for review',b)
  const currentReview=page.url()
  assert.notEqual(currentReview,savedReview)
  await page.goto(move)
  await runtime.restart()
  await page.goto(currentReview)
  await wait('Ready for review',b)
  const contentsList=page.locator('details').filter({has:page.locator('summary').filter({hasText:'Ticket contents'})})
  await contentsList.locator('summary').click()
  assert.deepEqual(await contentsList.locator('li b').allTextContents(),['#7312','#73120012'])
  await approve(b)
  await page.reload()
  await wait('Complete',b)
  const corrected=['Please advise','Cedar','Ready for collection']
  const team=['Check inventory privately']
  await search(7312,corrected,team,true)
  await search(73120012,...original[0])
  const recovered=await download()
  assert.deepEqual(await contents(recovered),[original[0],[corrected,team]])
  assert.deepEqual(await contents(saved),original)
  await page.goto(savedReview)
  await button('Open latest review').click()
  await page.waitForURL(currentReview)
  await wait('Complete',b)
  const last=await upload(b)
  assert.equal(last.writes,0)
  assert.equal(last.data.id,new URL(currentReview).searchParams.get('import'))
  await inspect('corrected-recovered')
  await search(7312,corrected,team,true)
  const later='Local work after recovery'
  await button('Actions').click()
  await page.getByRole('menuitem',{name:'Internal note',exact:true}).click()
  const dialog=page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(later)
  await dialog.getByRole('button',{name:'Add',exact:true}).click()
  await page.locator('.transcript-note-content').filter({hasText:later}).waitFor()
  await page.goto(currentReview)
  const stopped=page.waitForResponse(async r=>r.request().method()==='GET'&&r.url().endsWith('/imports/'+last.data.id)&&(await r.json()).data?.error==='NATIVE_EDIT_CONFLICT',{timeout:120000})
  await undo.click()
  assert.equal((await (await stopped).json()).data.report.removed,0)
  await page.reload()
  await wait('Undoing import',b)
  await page.getByRole('alert').filter({hasText:/undo/i}).waitFor()
  await search(7312,corrected,[...team,later],true)
  await search(73120012,...original[0])
  assert.deepEqual(await contents(await download()),[original[0],[corrected,[...team,later]]])
  assert.deepEqual(await contents(recovered),[original[0],[corrected,team]])
 }finally{
  await post('/api/identity/switch-project',{projectId:project})
 }
}
