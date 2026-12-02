#!/usr/bin/env node
import {readFile,stat} from 'node:fs/promises'
import {basename} from 'node:path'
import {parseArgs} from 'node:util'
import {chromium} from 'playwright'

const {values,positionals}=parseArgs({allowPositionals:true,options:{apply:{type:'string'}}})
if(positionals.length!==1||(values.apply!==undefined&&!/^[a-f0-9]{64}$/.test(values.apply))){
 console.error('Usage: node scripts/move-zendesk-local.mjs EXPORT [--apply REVIEW_FINGERPRINT]')
 process.exit(2)
}
const start=Date.now(),file=positionals[0],size=(await stat(file)).size
if(size>2*1024*1024)throw new Error('Move in accepts up to 2 MiB per upload.')
const entry=new URL((await readFile('.rer/local/open-url','utf8')).trim())
if(entry.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(entry.hostname)||entry.pathname!=='/__dev/key')throw new Error('Expected a local rer dev owner entry.')
const browser=await chromium.launch()
let phase='local owner entry'
try{
 const context=await browser.newContext({serviceWorkers:'block'})
 await context.route('**/*',route=>new URL(route.request().url()).origin===entry.origin?route.continue():route.abort())
 const page=await context.newPage()
 await page.goto(entry.href)
 await page.waitForURL(url=>url.origin===entry.origin&&!url.pathname.startsWith('/__dev/'))
 await page.goto(entry.origin+'/app/move-in')
 await page.getByLabel('Export format',{exact:true}).selectOption('zendesk')
 await page.getByLabel('Export file',{exact:true}).setInputFiles(file)
 phase='file admission'
 const [accepted]=await Promise.all([
  page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname.endsWith('/imports')),
  page.getByRole('button',{name:'Upload and review',exact:true}).click()
 ])
 if(!accepted.ok())throw new Error('Upload HTTP '+accepted.status())
 const endpoint=accepted.headers().location,base=new URL(accepted.url()).pathname
 if(!endpoint?.startsWith(base+'/')||!/^[-a-zA-Z0-9_]+$/.test(endpoint.slice(base.length+1)))throw new Error('Missing import receipt location.')
 const id=endpoint.slice(base.length+1),repeated=accepted.status()===200
 async function waitFor(states){
  const limit=Date.now()+10*60_000
  while(Date.now()<limit){
   const response=await page.request.get(entry.origin+endpoint)
   if(!response.ok())throw new Error('Review HTTP '+response.status())
   const {data}=await response.json()
   if(data.error||['failed','erased','undone','undoing'].includes(data.state))throw new Error('Import stopped in '+data.state+'; open the import row for its reason.')
   if(states.includes(data.state))return data
   await new Promise(resolve=>setTimeout(resolve,1000))
  }
  throw new Error('Timed out waiting for '+states.join(' or '))
 }
 phase='review'
 let run=await waitFor(['ready','completed'])
 const plan=run.plan
 if(values.apply!==undefined&&plan?.fingerprint!==values.apply)throw new Error('Review fingerprint changed. Read the new review.')
 if(values.apply&&run.state==='ready'){
  phase='apply'
  await page.getByRole('heading',{name:'Ready for review: '+run.filename,exact:true}).waitFor()
  const [response]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname===endpoint+'/apply'),page.getByRole('button',{name:'Approve and import',exact:true}).click()])
  if(!response.ok())throw new Error('Apply HTTP '+response.status())
  run=await waitFor(['completed'])
 }
 if(run.state==='completed')await page.getByRole('button',{name:run.filename+' — Complete',exact:true}).waitFor()
 const byKind={}
 for(const decision of plan.decisions){
  const count=byKind[decision.kind]??={carried:0,retained:0,rejected:0}
  if(decision.rejection)count.rejected++
  else if(decision.targets.length||decision.carriedWith)count.carried++
  else count.retained++
 }
 const issues=plan.decisions.filter(d=>d.rejection||d.omissions.length).map(d=>({kind:d.kind,id:d.sourceId,...(d.rejection?{rejected:d.rejection}:{}),reasons:d.omissions.map(o=>o.reason)}))
 console.log(JSON.stringify({file:basename(file),run:id,state:run.state,fingerprint:plan.fingerprint,repeated,elapsedSeconds:(Date.now()-start)/1000,counts:plan.counts,byKind,issues},null,2))
}catch(error){
 // Playwright navigation errors can include the private owner entry address.
 console.error('Zendesk move stopped during '+phase+'. '+(error.name==='Error'&&!String(error.message).includes('://')?error.message:'Inspect the running local app.'))
 process.exitCode=1
}finally{await browser.close()}
