import {spawn} from 'node:child_process'
import {isolatedQueues} from './isolated-queues.mjs'
import {appendFileSync} from 'node:fs'
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve,dirname} from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
// The port defaults to H2H_RUNTIME_PORT (or H2H_TEST_PORT) when set, otherwise OS-assigned. An inspector opens only when the caller or H2H_RUNTIME_INSPECTOR_PORT gives its port:
// workerd that cannot bind its inspector socket never reports ready (Miniflare's waitForPorts hangs with no error and no exit), so a port is never implied.
// `vars` become Worker environment variables (for example REGISTRATION_ENABLED); none are set by default.
// `upstreamOrigin` gives the Worker a synthetic public origin while HTTP stays on loopback.
// `persist` serves an existing local D1/R2/DO state (an upgraded installation) after applying this source's migrations to it.
// Server start to a healthy /health took 1.5-3.6 s (6 local rounds, load 33-46, 20 Oct 2026); migrations (24-57 s) run before this window.
// A failed start exits and ends the wait at once; the bound only ends a start that neither reports ready nor exits.
const WORKER_READY_MS=40_000
const WORKER_STOP_MS=10_000
export async function createRuntime({port=Number(process.env.H2H_RUNTIME_PORT||process.env.H2H_TEST_PORT)||0,inspectorPort=process.env.H2H_RUNTIME_INSPECTOR_PORT?Number(process.env.H2H_RUNTIME_INSPECTOR_PORT):undefined,vars={},workerFirst=false,outboundFixture,upstreamOrigin,persist:existing,databaseId='isolated-test-only',bucketName='isolated-files',queueConsumers}={}){
 const root=resolve(new URL('../..',import.meta.url).pathname),directory=await mkdtemp(join(tmpdir(),'h2h-native-runtime-')),persist=existing||join(directory,'state'),migrations=join(directory,'migrations'),configPath=join(directory,'wrangler.json');await mkdir(migrations)
 const emitted=JSON.parse(await readFile(join(root,'dist/server/wrangler.json'),'utf8'));const moduleDirs=(await readdir(join(root,'src/modules'),{withFileTypes:true})).filter(d=>d.isDirectory()).map(d=>join(root,'src/modules',d.name,'migrations'));const names=new Set();for(const dir of[join(root,'migrations'),...moduleDirs]){let files;try{files=await readdir(dir)}catch(error){if(error.code==='ENOENT')continue;throw error}for(const name of files.filter(f=>f.endsWith('.sql'))){if(names.has(name))throw new Error('Duplicate migration '+name);names.add(name);await writeFile(join(migrations,name),await readFile(join(dir,name)))}}
 const server=dirname(join(root,'dist/server/wrangler.json'));const config={name:'happytohelp-native-isolated-test',main:resolve(server,emitted.main),compatibility_date:emitted.compatibility_date,compatibility_flags:emitted.compatibility_flags,no_bundle:true,rules:emitted.rules,assets:{directory:resolve(server,emitted.assets.directory)},d1_databases:[{binding:'DB',database_name:'isolated-test',database_id:databaseId,migrations_dir:migrations}],r2_buckets:[{binding:'FILES',bucket_name:bucketName}],durable_objects:emitted.durable_objects,migrations:emitted.migrations,queues:isolatedQueues({consumers:queueConsumers})}
 if(workerFirst)Object.assign(config.assets,{binding:'ASSETS',run_worker_first:true})
 await writeFile(configPath,JSON.stringify(config,null,2));const wrangler=join(root,'node_modules/wrangler/bin/wrangler.js'),env={PATH:process.env.PATH,TMPDIR:process.env.TMPDIR,WRANGLER_LOG_PATH:process.env.WRANGLER_LOG_PATH,H2H_TEST_BINDINGS:JSON.stringify(vars),H2H_TEST_UPSTREAM_ORIGIN:upstreamOrigin,...(outboundFixture?{H2H_TEST_OUTBOUND_FIXTURE:outboundFixture}:{}),CI:'1',WRANGLER_SEND_METRICS:'false',CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false'};let logs='';const run=async args=>new Promise((resolveRun,reject)=>{const processRun=spawn(process.execPath,[wrangler,...args],{cwd:directory,env,stdio:['ignore','pipe','pipe']});let output='';processRun.stdout.on('data',b=>output+=b);processRun.stderr.on('data',b=>output+=b);processRun.on('error',reject);processRun.on('exit',async code=>{logs+=output;if(code===0)resolveRun(output);else{await writeFile(join(directory,'runtime.log'),logs);reject(Object.assign(new Error(`Wrangler command failed (${code}); preserved logs: ${directory}/runtime.log`),{output}))}})});
 // Preserve native runtime diagnostics even when a browser step is terminated.
 const record=bytes=>{logs+=bytes;appendFileSync(join(directory,'runtime.log'),bytes)}
 const spawnServer=serverPort=>{
  const child=spawn(process.execPath,[join(root,'tests/helpers/emitted-runtime-server.mjs'),configPath,persist,String(serverPort),...(inspectorPort!==undefined?[String(inspectorPort)]:[])],{cwd:directory,env,stdio:['ignore','pipe','pipe','ipc']})
  const server={child,disposed:false,closed:new Promise(resolveClose=>child.once('close',resolveClose))}
  child.stdout.on('data',record)
  child.stderr.on('data',record)
  child.on('error',error=>record(`Native runtime controller error: ${error.message}\n`))
  child.on('message',message=>{if(message?.type==='h2h-emitted-runtime-disposed')server.disposed=true})
  return server
 }
 const running=child=>child.exitCode===null&&child.signalCode===null
 // Miniflare's own signal hook can exit Node before asynchronous disposal.
 const stopServer=async server=>{
  const {child,closed}=server
  if(child.connected&&running(child))child.send({type:'h2h-emitted-runtime-dispose'},error=>{
   if(error)record(`Native runtime disposal request failed: ${error.message}\n`)
  })
  let deadline,completed
  try{completed=await Promise.race([closed.then(()=>true),new Promise(resolveWait=>{deadline=setTimeout(()=>resolveWait(false),WORKER_STOP_MS)})])}
  finally{clearTimeout(deadline)}
  if(!completed&&running(child)){child.kill('SIGKILL');await closed}
  return completed&&server.disposed&&child.exitCode===0
 }
 const disposalError=({child})=>new Error(`Native runtime did not confirm disposal (${child.signalCode??child.exitCode}); preserved logs: ${directory}/runtime.log`)
 await run(['d1','migrations','apply','DB','--local','--config',configPath,'--persist-to',persist]);await writeFile(join(directory,'runtime.log'),logs)
 let serverProcess=spawnServer(port)
 let origin;let ready=false;const readyBy=Date.now()+WORKER_READY_MS;while(Date.now()<readyBy){if(!running(serverProcess.child))break;const match=logs.match(/Ready on (http:\/\/(?:localhost|127\.0\.0\.1):\d+)/);if(match){const candidate=`http://127.0.0.1:${match[1].split(':').pop()}`;try{const response=await fetch(candidate+'/health');const health=await response.json();ready=response.ok&&health?.status==='ok'&&health?.runtime==='native-rer'&&health?.database==='reachable'&&health?.files==='reachable';if(ready)origin=candidate}catch{}}if(ready)break;await new Promise(r=>setTimeout(r,250))}
 const close=async(success)=>{
  const disposed=await stopServer(serverProcess)
  await writeFile(join(directory,'runtime.log'),logs)
  if(success&&disposed)await rm(directory,{recursive:true,force:true})
  else console.error('Native runtime failure artifacts retained:',directory)
  if(success&&!disposed)throw disposalError(serverProcess)
 }
 if(!ready){await close(false);throw new Error('Emitted Worker did not start:\n'+logs)}
 // Runs SQL against the isolated test database, for states the public APIs cannot produce (an expired link, a pending sign-up).
 // The running Worker can hold the database for a moment. One command is one transaction, so a busy answer wrote
 // nothing: wait for the Worker's write, as busy_timeout does. Every other failure ends the test at once.
 const execute=async command=>{for(const until=Date.now()+10_000;;)try{return await run(['d1','execute','DB','--local','--config',configPath,'--persist-to',persist,'--command',command])}catch(error){if(!error.output?.includes('SQLITE_BUSY')||Date.now()>until)throw error;await new Promise(r=>setTimeout(r,250))}}
 // Seed a separate tenant directly in the isolated test database; public setup is first-owner only.
 const seedTenant=async({name,email,allowedOrigin,platformAdmin=false})=>{
  const projectId=randomUUID(),userId=randomUUID(),token=randomUUID(),widgetKey=randomUUID(),now=Date.now();const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
  const sql=`INSERT INTO projects(id,name,widget_key,allowed_origin,created_at) VALUES(${[projectId,name,widgetKey,allowedOrigin,now].map(quote).join(',')}); INSERT INTO users(id,email,name,created_at) VALUES(${[userId,email,name,now].map(quote).join(',')}); INSERT INTO memberships(project_id,user_id,role) VALUES(${[projectId,userId,'owner'].map(quote).join(',')}); INSERT INTO sessions(token_hash,actor_id,project_id,role,expires_at) VALUES(${[createHash('sha256').update(token).digest('hex'),userId,projectId,'owner',now+3600000].map(quote).join(',')}); INSERT INTO session_factors(token_hash,user_id,method,verified_at) VALUES(${[createHash('sha256').update(token).digest('hex'),userId,'password',now].map(quote).join(',')});${platformAdmin?` INSERT INTO platform_admins(user_id) VALUES(${quote(userId)});`:''}`;
  await execute(sql);return {projectId,userId,token};
 }
 // A lead turned presence-based away off: the schedule and switch alone decide availability, as for a team that answers
 // without the dashboard open. Presence itself: tests/helpers/widget/presence-browser.mjs.
 const presenceAwayOff=projectId=>execute(`INSERT INTO project_settings(project_id,settings_json,updated_at) VALUES('${String(projectId).replaceAll("'","''")}',json_object('is_presence_away_enabled',json('false')),${Date.now()}) ON CONFLICT(project_id) DO UPDATE SET settings_json=json_set(settings_json,'$.is_presence_away_enabled',json('false'))`)
 const restart=async(beforeStart)=>{
  if(!await stopServer(serverProcess))throw disposalError(serverProcess)
  // Historical fixture mutations use a separate D1 owner only while the
  // application is fully stopped, then return through the emitted Worker.
  if(beforeStart)await beforeStart();
  serverProcess=spawnServer(new URL(origin).port)
  const deadline=Date.now()+60000;
  while(Date.now()<deadline&&running(serverProcess.child)){try{const response=await fetch(origin+'/health',{signal:AbortSignal.timeout(2000)});if(response.ok)return}catch{}await new Promise(resolveWait=>setTimeout(resolveWait,500))}
  throw Error('Restarted native Worker did not become healthy');
 }
 return {origin,close,restart,directory,seedTenant,execute,presenceAwayOff,migrationCount:names.size,get logs(){return logs}}
}
