import {createRequire} from 'node:module'
import {rmSync} from 'node:fs'
import {mkdtemp,readdir,readFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {randomBytes,createHash} from 'node:crypto'
import {build} from 'esbuild'

// The real application router (src/app) in workerd over real D1, R2, Durable
// Objects and a queue, with every migration applied. Network is the only fake:
// `outbound` answers the application's provider requests, which are recorded.
const require=createRequire(import.meta.url)
const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[require.resolve('wrangler')]}))
const root=resolve(new URL('../../..',import.meta.url).pathname)
const bundles=new Map()
const bundle=(entry='tests/journeys/kit/app-worker.ts',socketModule)=>{const key=entry+(socketModule||'');return bundles.get(key)??bundles.set(key,build({entryPoints:[join(root,entry)],bundle:true,write:false,format:'esm',platform:'node',conditions:['workerd'],banner:{js:"import {createRequire as kitRequire} from 'node:module';const require=kitRequire('/');"},target:'es2022',external:['node:*','cloudflare:*'],loader:{'.sql':'text'},logLevel:'silent',...(socketModule?{plugins:[{name:'mail-tls-edge',setup(build){build.onResolve({filter:/^cloudflare:sockets$/},()=>({path:'socket',namespace:'mail-tls-edge'}));build.onLoad({filter:/.*/,namespace:'mail-tls-edge'},()=>({contents:socketModule,loader:'js'}))}}]}:{})}).then(result=>result.outputFiles[0].text)).get(key)}
let migrationSql
const migrations=()=>migrationSql??=(async()=>{const files=(await readdir(join(root,'migrations'))).filter(name=>name.endsWith('.sql')).sort();return Promise.all(files.map(async name=>{const source=(await readFile(join(root,'migrations',name),'utf8')).replace(/^\s*--[^\n]*$/gm,'');return {name,statements:[...source.matchAll(/\s*(CREATE TRIGGER[\s\S]*?END;|[^;]+;)/g)].map(match=>match[1]).filter(sql=>sql.trim()!==';')}}))})()
export const sha=value=>createHash('sha256').update(value).digest('hex')
// Every migration whose file name `select` accepts, in one atomic batch (a single D1 round trip).
export const applyMigrations=async(db,select=()=>true)=>db.batch((await migrations()).filter(migration=>select(migration.name)).flatMap(migration=>migration.statements).map(sql=>db.prepare(sql)))

// Folders whose app never reached close(): a throw, a failed start, or a run ended early. Miniflare turns
// SIGINT, SIGTERM and SIGHUP into an exit after it stops workerd. A hard kill skips exit hooks.
const open=new Set()
const sweep=()=>{for(const directory of open)try{rmSync(directory,{recursive:true,force:true,maxRetries:5,retryDelay:100})}catch{}}
async function discard(directory){
 await rm(directory,{recursive:true,force:true,maxRetries:5})
 open.delete(directory)
 if(!open.size)process.off('exit',sweep)
}

export async function startApp({bindings={},outbound,origin='https://app.example',captureQueue=false,migrate=true,listen=false,entry,cf,socketModule,persist,databaseId='h2h-app',bucketName='FILES'}={}){
 const script=await bundle(entry,socketModule),directory=await mkdtemp(join(tmpdir(),'h2h-app-')),requests=[]
 if(!open.size)process.on('exit',sweep)
 open.add(directory)
 let current={...bindings},mf,db,url,port=0,ahead=0
 const outboundService=async request=>{const body=request.method==='GET'||request.method==='HEAD'?'':await request.clone().text();const entry={url:request.url,method:request.method,headers:Object.fromEntries(request.headers),body};requests.push(entry);if(!outbound)throw new Error('External calls prohibited: '+request.url);return outbound(request,entry)}
 const start=async()=>{
  mf=new Miniflare(convertV4MiniflareOptions({name:'h2h-app',...(cf?{cf}:{}),...(listen?{host:'127.0.0.1',port}:{}),modules:true,script,unsafeTriggerHandlers:true,compatibilityDate:'2026-09-14',compatibilityFlags:['nodejs_compat'],bindings:{...(captureQueue?{H2H_TEST_CAPTURE_QUEUE:'1'}:{}),...Object.fromEntries(Object.entries(current).filter(([,value])=>value!==undefined))},d1Databases:{DB:databaseId},r2Buckets:{FILES:bucketName},durableObjects:{CONVERSATIONS:'ConversationSocket'},queueProducers:{JOBS:'h2h-app-jobs'},queueConsumers:{'h2h-app-jobs':{maxBatchSize:1,maxRetries:0}},resourcePersistencePath:persist||join(directory,'state'),resourceTmpPath:join(directory,'tmp'),outboundService}))
  db=await mf.getD1Database('DB')
  if(listen){url=String(await mf.ready).replace(/\/$/,'');port=Number(new URL(url).port)}
 }
 const close=async()=>{try{await mf?.dispose()}finally{await discard(directory)}}
 try{
  await start()
  // `migrate` may name the migrations to apply, so a test can stage prior state between them.
  if(migrate)await applyMigrations(db,typeof migrate==='function'?migrate:undefined)
 }catch(error){await close();throw error}
 // A CF-IPCountry header is mirrored into request.cf, as Cloudflare's edge sets both.
 const request=(path,{body,token,method=body===undefined?'GET':'POST',headers={},raw=false,base=origin}={})=>mf.dispatchFetch(base+path,{method,redirect:'manual',...(headers['CF-IPCountry']?{cf:{country:headers['CF-IPCountry']}}:{}),headers:{...(body!==undefined&&!raw?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`}:{}),...(ahead?{'x-test-ahead':String(ahead)}:{}),...headers},body:body===undefined?undefined:raw?body:JSON.stringify(body)})
 const call=async(path,options={})=>{const response=await request(path,options),text=await response.text();let data;try{data=text?JSON.parse(text):null}catch{data=text}if(options.status!==undefined&&response.status!==options.status)throw new Error(`${options.method||(options.body===undefined?'GET':'POST')} ${path}: expected ${options.status}, got ${response.status}: ${text.slice(0,500)}`);return {status:response.status,headers:response.headers,data}}
 const sql=async(statement,...args)=>(await db.prepare(statement).bind(...args).all()).results
 const first=async(statement,...args)=>(await db.prepare(statement).bind(...args).first())
 // A workspace with an owner, admin and operator, each holding a live session token signed in just now.
 const seedWorkspace=async(key,{name='Workspace '+key,allowedOrigin=`https://${key}.example`,roles=['owner','admin','operator']}={})=>{
  const projectId='p-'+key,now=Date.now(),tokens={},users={}
  await db.prepare('INSERT INTO projects(id,name,widget_key,allowed_origin,created_at,verification_secret) VALUES(?,?,?,?,?,?)').bind(projectId,name,'widget-'+key,allowedOrigin,now,randomBytes(32).toString('hex')).run()
  for(const role of roles){const userId=`${role}-${key}`;users[role]=userId;tokens[role]=`${role}-token-${key}`;await db.batch([db.prepare('INSERT INTO users(id,email,name,created_at) VALUES(?,?,?,?)').bind(userId,`${role}-${key}@example.test`,`${role} ${key}`,now),db.prepare('INSERT INTO memberships VALUES(?,?,?)').bind(projectId,userId,role),db.prepare('INSERT INTO sessions(token_hash,actor_id,project_id,role,expires_at) VALUES(?,?,?,?,?)').bind(sha(tokens[role]),userId,projectId,role,now+3600000),db.prepare("INSERT INTO session_factors(token_hash,user_id,method,verified_at) VALUES(?,?,'password',?)").bind(sha(tokens[role]),userId,now)])}
  return {projectId,name,tokens,users,widgetKey:'widget-'+key,allowedOrigin}
 }
 return {
  origin,request,call,sql,first,seedWorkspace,requests,directory,
  // The loopback HTTP origin when started with `listen`, for clients such as the local connector CLI.
  get url(){return url},
  async ok(path,options={}){const {status,data}=await call(path,options);if(status<200||status>299)throw new Error(`${path}: ${status} ${JSON.stringify(data).slice(0,500)}`);return data},
  get db(){return db},
  get files(){return mf.getR2Bucket('FILES')},
  get bindings(){return current},
  // Milliseconds every later request arrives after now, on the Worker's clock and in its SQL.
  set ahead(milliseconds){ahead=milliseconds},
  // Restart the same stored state with changed configuration, as a redeploy would.
  async withStopped(visit,stop=dispose=>dispose()){await stop(()=>mf.dispose());try{return await visit()}finally{await start()}},
  async configure(changes){await mf.dispose();current={...current,...changes};await start()},
  async takeJobs(){return (await call('/_test/queue/take')).data},
  async runJobs(jobs,headers){return (await call('/_test/queue/run',{body:jobs,status:200,headers})).data},
  async drainJobs(limit=200){let ran=0;for(;;){const jobs=await this.takeJobs();if(!jobs.length)return ran;if((ran+=jobs.length)>limit)throw new Error('queue did not settle');for(const job of jobs){const result=await this.runJobs([job]);if(result.retried.length)throw new Error('job retried: '+JSON.stringify(job))}}},
  // Inbound mail through the Worker's email entry, as Email Routing delivers it.
  async email(raw,{from,to,direct=false}){if(direct){const response=await mf.dispatchFetch(`http://localhost/_test/email?${new URLSearchParams({from,to})}`,{method:'POST',body:raw});const text=await response.text();return {status:response.status,text,...(response.ok?JSON.parse(text):{})}}const response=await mf.dispatchFetch(`http://localhost/cdn-cgi/local/email?${new URLSearchParams({from,to})}`,{method:'POST',body:raw});const text=await response.text();try{return {status:response.status,...JSON.parse(text)}}catch{return {status:response.status,text}}},
  async scheduled(headers,{after=0}={}){return (await call('/_test/scheduled',{body:{after},status:200,headers})).data},
  // The deployed minute tick through Miniflare's Cron trigger: it has the Durable Object run the due work.
  async tick(){const result=await (await mf.getWorker()).scheduled({cron:'* * * * *',scheduledTime:new Date()});if(result.outcome!=='ok')throw new Error('scheduled tick: '+result.outcome)},
  // A lead turned presence-based away off: the schedule and switch alone decide availability, as for a team that
  // answers without the dashboard open. Presence itself: tests/helpers/widget/presence.mjs.
  async presenceAwayOff(projectId){await db.prepare(`INSERT INTO project_settings(project_id,settings_json,updated_at) VALUES(?,json_object('is_presence_away_enabled',json('false')),?) ON CONFLICT(project_id) DO UPDATE SET settings_json=json_set(settings_json,'$.is_presence_away_enabled',json('false'))`).bind(projectId,Date.now()).run()},
  async until(check,{timeout=10000,interval=25,message='condition'}={}){const deadline=Date.now()+timeout;for(;;){const value=await check();if(value)return value;if(Date.now()>deadline)throw new Error('Timed out waiting for '+message);await new Promise(done=>setTimeout(done,interval))}},
  close,
 }
}
