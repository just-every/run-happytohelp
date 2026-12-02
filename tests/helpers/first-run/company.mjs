import assert from 'node:assert/strict'
import {excludedTable} from '@runeditrun/rer/modules/portability/catalogue'
import {archivePolicy} from '../../../scripts/installer/portability-policy.mjs'
import {build} from 'esbuild'
import {startApp} from '../../journeys/kit/app.mjs'

export async function companyContentJourney() {
 const bundle = await build({entryPoints:['src/edition/first-run/index.ts'],bundle:true,write:false,format:'esm',platform:'browser',external:['cloudflare:*']})
 const {withCompany} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
 const origin = 'http://127.0.0.1:8787'
 const helpHost = 'help.willow.example.com'
 const app = await startApp({origin,captureQueue:true,bindings:{APP_ORIGIN:origin,H2H_LOCAL:'true',EMAIL_PROVIDER:'development',PUBLIC_HELP_HOSTS:JSON.stringify({[helpHost]:'willow-help'})}})
 const worker = {fetch: async () => new Response('ready')}
 const company = {name:'Willow Cycles', about:'Bicycle servicing', email:'shop@willow.example',
  hours:{mon:['09:00-12:00','13:00-17:00'],sun:[]}, timeZone:'Europe/London',
  offers:[{name:'Wheel truing',price:25,description:'We balance spoke tension. ![Sample](https://example.com/photo.png)'},{name:'Brake fitting',minutes:45}],currency:'GBP',locale:'en-GB'}
 const env = {DB:app.db}
 const run = async (select,bindings=env) => (await select(bindings)).fetch(new Request('https://local.test'),bindings,{})
 try {
  const first = withCompany(worker, company)
  await run(first)
  assert.equal(await app.first("SELECT 1 FROM sqlite_master WHERE name='rer_first_run'"), null)
  const {projectId:project,token:ownerToken} = (await app.call('/api/identity/bootstrap',{body:{
   name:'Willow Cycles',email:'first@willow.example',password:crypto.randomUUID(),allowedOrigin:app.origin,
  },status:201})).data
  const other = await app.seedWorkspace('unrelated')
  await app.db.prepare("UPDATE project_settings SET settings_json=json_set(settings_json,'$.welcome_message',?,'$.support_phone','') WHERE project_id=?").bind('Owned greeting',project).run()
  await run(first,{...env,RER_DEMO:'1'})
  assert.equal(await app.first("SELECT 1 FROM audit_events WHERE action='first_run.applied'"),null)
  assert.ok(excludedTable('rer_first_run',archivePolicy))
  const profile = withCompany(worker,{address:'8 Bridge Street'})
  await run(profile)
  assert.equal((await app.first('SELECT published_host FROM knowledge_experience WHERE project_id=?',project)).published_host,'')
  // The deployment adds its approved name after contact-only setup.
  await app.db.prepare('INSERT INTO public_project_aliases(slug,project_id) VALUES(?,?)').bind('willow-help',project).run()
  const published = await app.call('/',{base:'https://'+helpHost,headers:{'x-test-door':'public'},status:200})
  assert.match(published.data,/8 Bridge Street/)
  const experience = '/api/knowledge/'+project+'/experience'
  const preferences = await app.call(experience,{token:ownerToken,status:200})
  assert.equal(preferences.data.publishedHost,null)
  await app.call(experience,{token:ownerToken,method:'PUT',body:{locales:['en'],defaultLocale:'en',publishedHost:''},status:200})
  await app.call('/',{base:'https://'+helpHost,headers:{'x-test-door':'public'},status:404})

  await Promise.all([run(first),run(withCompany(worker,company))])
  const page = (path,status=200) => app.call(path,{status,headers:{'x-test-door':'public'}})
  const home = () => page('/help/'+project).then(r=>r.data)
  const html = await home()
  for(const expected of ['Owned greeting','shop@willow.example','Monday 09:00-12:00, 13:00-17:00','Sunday closed','Europe/London','Wheel truing','Brake fitting']) assert.ok(html.includes(expected),expected)
  assert.doesNotMatch((await page('/help/'+other.projectId)).data,/Willow|Wheel truing|shop@willow/)
  const rows = await app.sql('SELECT * FROM knowledge_articles WHERE project_id=? ORDER BY slug',project)
  assert.equal(rows.length,2)
  assert.match((await page('/help/'+project+'/requests')).data,/shop@willow.example/)
  const {data:mailbox} = await app.call('/api/management/projects/'+project+'/email-settings',{token:ownerToken,status:200})
  assert.equal(mailbox.publicSupportEmail,company.email)
  assert.notEqual(mailbox.data.inbound_address,company.email)
  const article = (await page('/help/'+project+'/'+rows[0].slug)).data
  assert.match(article,/£25.00/)
  assert.doesNotMatch(article,/<img[^>]+example[.]com\/photo/)
  assert.equal((await page('/help?locale=en',303)).headers.get('location'),'/help/'+project+'?locale=en')
  assert.equal((await page('/help',303)).headers.get('location'),'/help/'+project)
  assert.equal((await app.first("SELECT count(*) n FROM audit_events WHERE action='first_run.applied'")).n,2)
  await app.db.prepare("UPDATE knowledge_articles SET title='Owner guide',status='draft' WHERE id=?").bind(rows[0].id).run()
  await app.db.prepare('DELETE FROM knowledge_articles WHERE id=?').bind(rows[1].id).run()
  await run(withCompany(worker,company))
  await run(withCompany(worker,{...company,email:'changed@willow.example',phone:'555 0000',address:'New address',website:'https://willow.example'}))
  const settings = JSON.parse((await app.first('SELECT settings_json FROM project_settings WHERE project_id=?',project)).settings_json)
  assert.equal(settings.support_address,'8 Bridge Street')
  assert.equal(settings.support_website,'https://willow.example')
  assert.equal(settings.support_email,company.email)
  assert.equal(settings.support_phone,'')
  assert.deepEqual(await app.sql('SELECT title,status FROM knowledge_articles WHERE project_id=?',project),[{title:'Owner guide',status:'draft'}])
  assert.equal((await app.first("SELECT count(*) n FROM audit_events WHERE action='first_run.applied'")).n,3)
  assert.equal((await app.first('SELECT count(*) n FROM rer_first_run')).n,3)
  await app.db.prepare("UPDATE project_settings SET settings_json=json_set(settings_json,'$.suspended_at',?) WHERE project_id=?").bind(Date.now(),project).run()
  for (const path of ['/help/'+project, '/help/'+project+'/requests']) {
   const closed = await page(path,404)
   assert.doesNotMatch(String(closed.data??''),/shop@willow|Owned greeting/)
  }
  assert.equal(app.requests.length,0)
 } finally {await app.close()}
}

export async function companyContactHostJourney() {
 const host = 'https://help.cedar.example.com'
 const origin = 'http://127.0.0.1:8787'
 const app = await startApp({origin,bindings:{H2H_LOCAL:'true',APP_ORIGIN:origin,PUBLIC_HELP_HOSTS:JSON.stringify({'help.cedar.example.com':'cedar-help'})}})
 try {
  await app.call('/api/identity/bootstrap',{body:{name:'Installation owner',email:'owner@alder.example',password:crypto.randomUUID(),allowedOrigin:app.origin},status:201})
  const cedar = await app.seedWorkspace('cedar')
  await app.db.prepare('INSERT INTO public_project_aliases(slug,project_id) VALUES(?,?)').bind('cedar-help',cedar.projectId).run()
  const visit = path => app.call(path,{base:host,headers:{'x-test-door':'public'},status:303})
  assert.equal((await visit('/help?locale=en')).headers.get('location'),'/?locale=en')
  assert.equal((await visit('/contact')).headers.get('location'),'/help/'+cedar.projectId+'/requests#launch-chat')
 } finally {await app.close()}
}
