import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const load=path=>import(pathToFileURL(resolve(path)).href)
const {createRuntime}=await load('tests/helpers/emitted-runtime.mjs')
const {launchBrowser}=await load('tests/journeys/kit/browser.mjs')
const {generate}=await load('tests/move-in/generator.mjs')
const out=resolve(process.env.H2H_EVIDENCE_DIR,'move-in')
await mkdir(out,{recursive:true})
const runtime=await createRuntime({queueConsumers:true})
let browser,passed=false
try{
 const owner={email:'lina@northstar.example.test',password:randomBytes(24).toString('base64url')}
 const bootstrap=await fetch(runtime.origin+'/api/identity/bootstrap',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...owner,name:'Lina Davis',allowedOrigin:runtime.origin})})
 assert.ok(bootstrap.ok)
 const {projectId}=await bootstrap.json(),path='/projects/'+projectId
 browser=await launchBrowser()
 for(const [width,height] of [[1440,900],[390,844]]){
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(runtime.origin+'/login?returnTo='+encodeURIComponent(path+'/move-in'))
  await page.getByLabel('Email',{exact:true}).fill(owner.email)
  await page.getByLabel('Password',{exact:true}).fill(owner.password)
  await page.getByRole('button',{name:'Login',exact:true}).click()
  await page.getByLabel('Export file',{exact:true}).waitFor()
  const filename='Northstar support export '+width+'.jsonl'
  await page.getByLabel('Export format',{exact:true}).selectOption('zendesk')
  await page.getByLabel('Export file',{exact:true}).setInputFiles({name:filename,mimeType:'application/octet-stream',buffer:Buffer.from(generate('zendesk',3,width))})
  await page.getByRole('button',{name:'Upload and review',exact:true}).click()
  await page.getByRole('heading',{name:'Ready for review: '+filename}).waitFor({timeout:120000})
  const discard=page.getByRole('button',{name:'Discard review',exact:true})
  await discard.scrollIntoViewIfNeeded()
  assert.ok(await page.getByRole('button',{name:'Approve and import',exact:true}).isVisible())
  await page.screenshot({path:out+'/review-'+width+'.png'})
  await discard.click()
  await page.getByRole('heading',{name:'Your imports'}).waitFor()
  await page.getByText('No imports yet.',{exact:true}).waitFor()
  assert.equal(await page.getByText(filename,{exact:false}).count(),0)
  await page.getByRole('heading',{name:'Your imports'}).scrollIntoViewIfNeeded()
  await page.screenshot({path:out+'/discarded-'+width+'.png'})
  await page.goto(runtime.origin+path+'/security-log')
  const event=page.getByText('Import review discarded',{exact:true}).first()
  await event.waitFor()
  await event.scrollIntoViewIfNeeded()
  await page.screenshot({path:out+'/security-log-'+width+'.png'})
  assert.deepEqual(errors,[])
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await page.close()
  console.log(width+' px: uploaded, reviewed, discarded, then saw the Security log entry')
 }
 passed=true
}finally{await browser?.close();await runtime.close(passed)}
