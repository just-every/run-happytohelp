import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,mkdir,readdir,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes,createHash} from 'node:crypto';
import {build} from 'esbuild';
import {generateCapacity as generate} from './generator.mjs';
import {snapshotDatabase} from './snapshot.mjs';
import {assertBusinessEquality,businessSnapshot,journalAccounting} from './business-equality.mjs';
import {children as processChildren,identifyWorkerd,assertWorkerdStopped} from './owned-workerd.mjs';
import {heapSampler} from './inspector.mjs';

// Live isolate memory (inspector.mjs). Today's import holds about 30 MB; twice that is a real working-set regression.
const LIVE_LIMIT=64*1024*1024;

// One vendor's seeded export through upload, review, apply, inbox counts, exact repeat and undo business equality, within D1/heap bounds.
export async function capacityJourney(vendor,count){
const require=createRequire(import.meta.url),{Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[require.resolve('wrangler')]}));
const directory=await mkdtemp(join(tmpdir(),'move-in-native-'));let mf,sampler,heap,workerdPid;const queued=[];let maxStatements=0,outbound=0,lastWrites=0,lastStatements=0,lastRequestMs=0,maxRequestMs=0;const limits={maxSqlBytes:0,maxBindings:0,maxValueBytes:0,maxParameterBytes:0,maxDurationMs:0};function recordLimits(result){for(const key of Object.keys(limits))limits[key]=Math.max(limits[key],result[key]||0)}
try{
 await build({entryPoints:['tests/move-in/worker.ts'],bundle:true,format:'esm',platform:'node',external:['node:*','cloudflare:*'],outfile:join(directory,'worker.mjs'),logLevel:'silent'});
 const beforeChildren=await processChildren();mf=new Miniflare(convertV4MiniflareOptions({name:'move-in-native',inspectorPort:0,modules:true,script:await readFile(join(directory,'worker.mjs'),'utf8'),compatibilityDate:'2026-09-14',compatibilityFlags:['nodejs_compat'],bindings:{EMAIL_PROVIDER:'sendgrid',EMAIL_API_KEY:randomBytes(32).toString('hex'),EMAIL_FROM:'test@example.test',OPENAI_API_KEY:randomBytes(32).toString('hex')},d1Databases:{DB:'move-in-native'},r2Buckets:['FILES'],durableObjects:{CONVERSATIONS:{className:'ConversationSocket',useSQLite:true}},resourcePersistencePath:join(directory,'state'),resourceTmpPath:join(directory,'tmp'),outboundService:async()=>{outbound++;throw new Error('External request forbidden')}}));
 const db=await mf.getD1Database('DB');workerdPid=await identifyWorkerd(beforeChildren);sampler=await heapSampler(mf,{limit:LIVE_LIMIT});
 for(const file of (await readdir('migrations')).filter(f=>f.endsWith('.sql')).sort()){const source=(await readFile(join('migrations',file),'utf8')).replace(/^\s*--[^\n]*$/gm,'');for(const [,sql] of source.matchAll(/\s*(CREATE TRIGGER[\s\S]*?END;|[^;]+;)/g))await db.prepare(sql).run()}
 const token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
 await db.batch([db.prepare("INSERT INTO projects(id,name,widget_key,allowed_origin,created_at) VALUES('p','Import test','fixture','https://example.test',1)"),db.prepare("INSERT INTO users(id,email,name,created_at) VALUES('owner','owner@example.test','Owner',1)"),db.prepare("INSERT INTO memberships VALUES('p','owner','owner')"),db.prepare("INSERT INTO sessions(token_hash,actor_id,project_id,role,expires_at) VALUES(?,'owner','p','owner',?)").bind(hash,Date.now()+86400000),db.prepare("INSERT INTO session_factors(token_hash,user_id,method,verified_at) VALUES(?,'owner','password',?)").bind(hash,Date.now())]);
 await db.batch([db.prepare("INSERT INTO contacts(id,project_id,name,email,created_at) VALUES('native-contact','p','Native','native@example.test',5)"),db.prepare("INSERT INTO conversations(id,project_id,contact_id,revision,last_message_id,created_at,updated_at) VALUES('native-conversation','p','native-contact',1,'native-message',6,7)"),db.prepare("INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES('native-message','p','native-conversation','native-local','native-contact','contact','Native message',1,7)")]);
 const protectedTables=[];async function snapshot(){const result=await snapshotDatabase(directory,db);for(const row of result.protectedTables)if(!protectedTables.some(existing=>existing.name===row.name))protectedTables.push(row);return result.tables}
 await db.prepare("INSERT INTO conversation_reads VALUES('native-conversation','owner',1)").run();
 const before=await snapshot();
 async function call(path,method='GET',body,headers={}){const started=performance.now();const response=await mf.dispatchFetch('https://app.example'+path,{method,headers:{Authorization:`Bearer ${token}`,...headers},body}),data=await response.json();lastRequestMs=performance.now()-started;maxRequestMs=Math.max(maxRequestMs,lastRequestMs);maxStatements=Math.max(maxStatements,Number(response.headers.get('X-Test-Statements')||0));lastWrites=Number(response.headers.get('X-Test-Writes')||0);lastStatements=Number(response.headers.get('X-Test-Statements')||0);recordLimits(JSON.parse(response.headers.get('X-Test-Limits')||'{}'));if(path.startsWith('/api/move-in/'))assert.equal(response.headers.get('X-Test-Widget-Effects'),'0','history imports never publish widget activity');queued.push(...JSON.parse(response.headers.get('X-Test-Queued')||'[]'));assert.ok(response.ok,JSON.stringify({status:response.status,data}));return data}
 assert.deepEqual(await call('/_test/configured'),{mail:true,model:true});
 const base='/api/move-in/projects/p/imports';
 let run=(await call(`${base}?vendor=${vendor}`,'POST',generate(vendor,count),{'X-Import-Filename':`${vendor}.jsonl`,'X-Import-Schema':'2.16','Content-Type':'application/octet-stream'})).data;
 const uploadRequestMs=lastRequestMs;console.log(JSON.stringify({vendor,count,phase:'uploaded',uploadRequestMs,heap:await sampler.snapshot()}));
 async function drain(){let iterations=0;while(queued.length){assert.ok(iterations++<2000);const job=queued.shift(),result=await call('/_test/queue','POST',JSON.stringify([job]),{'Content-Type':'application/json'});maxStatements=Math.max(maxStatements,result.statements);recordLimits(result);assert.deepEqual(result.effects,{widget:0});assert.deepEqual(result.retried,[]);queued.push(...result.queue)}run=(await call(`${base}/${run.id}`)).data;assert.equal(run.error,null)}
 await drain();assert.equal(run.state,'ready');assert.equal(run.plan.counts.rejected,0,JSON.stringify(run.plan));console.log(JSON.stringify({vendor,count,phase:'reviewed',heap:await sampler.snapshot()}));
 await call(`${base}/${run.id}/apply`,'POST',JSON.stringify({fingerprint:run.plan.fingerprint}),{'Content-Type':'application/json'});await drain();assert.equal(run.state,'completed');assert.equal(run.cursor,run.plan.counts.unique);
 const children=(await db.prepare('SELECT total,plan_key FROM move_in_batches WHERE run_id=? ORDER BY ordinal').bind(run.id).all()).results;
 assert.ok(children.length>=(count>=100?2:1));
 let maxPlanBytes=0;
 for(const child of children){
  assert.ok(child.total<=100,'a stored review child contains at most 100 entries');
  const object=await (await mf.getR2Bucket('FILES')).get(child.plan_key);
  assert.ok(object.size<=4*1024*1024,'a serialized review child fits the plan budget');
  assert.ok(object.size<=1024*1024,'small fixture records fit in sub-megabyte plans');
  maxPlanBytes=Math.max(maxPlanBytes,object.size);
 }
 const applied=await db.prepare(`SELECT MIN(end_position-position) AS smallest,
   MAX(end_position-position) AS largest, SUM(end_position-position) AS entries
   FROM ik_batches JOIN move_in_batches ON ik_batches.job_id=move_in_batches.kit_job_id
   WHERE run_id=? AND action='apply'`).bind(run.id).first();
 assert.equal(applied.entries,run.cursor,'the transaction journal covers every applied entry');
 assert.ok(applied.smallest>0 && applied.largest<=20,'each apply transaction commits 1 to 20 entries');
 console.log(JSON.stringify({vendor,count,phase:'applied',heap:await sampler.snapshot()}));
 assert.equal((await db.prepare('SELECT count(*) n FROM conversations').first()).n,count+1);assert.equal((await db.prepare('SELECT count(*) n FROM messages').first()).n,count*2+1);assert.equal((await db.prepare('SELECT count(*) n FROM move_in_notes').first()).n,count);assert.equal((await db.prepare('SELECT count(*) n FROM knowledge_articles').first()).n,2);
 if(vendor==='zendesk'){const history=(await db.prepare("SELECT source_json FROM move_in_origins WHERE target_kind='conversation' LIMIT 1").first());assert.equal(JSON.parse(history.source_json).history.events.length,1);assert.equal((await db.prepare('SELECT count(*) n FROM ticket_sla_state').first()).n,0)}
 const counts=await call('/api/dashboard/projects/p/conversations/counts'),closed=vendor==='helpscout'?count:vendor==='zendesk'?Array.from({length:count},(_,i)=>i%6).filter(i=>i>=4).length:Math.floor(count/2);assert.deepEqual(counts.data,{mine:0,open:count-closed+1,unassigned:count-closed+1,ai:0,closed,unread:0,snoozed:0,suspended:0},'source-closed history lands closed and imports are never unread');
 const inbox=await call('/api/dashboard/projects/p/conversations');assert.ok(inbox.data.length>0);const importedId=(await db.prepare("SELECT conversation_id FROM move_in_conversations ORDER BY source_id LIMIT 1").first()).conversation_id;const detail=await call(`/api/dashboard/projects/p/conversations/${importedId}`);assert.ok(detail.data.imported);assert.equal(detail.data.tags.length,2);assert.equal((await db.prepare("SELECT COUNT(*) n FROM knowledge_articles WHERE status='published'").first()).n,1);assert.equal((await db.prepare("SELECT COUNT(*) n FROM knowledge_articles WHERE status='draft'").first()).n,1);
 await call(`/api/dashboard/projects/p/conversations/${importedId}/actions`,'POST',JSON.stringify({action:'markAsRead'}),{'Content-Type':'application/json'});
 const after=await snapshot();const repeated=await call(`${base}?vendor=${vendor}`,'POST',generate(vendor,count),{'X-Import-Filename':`${vendor}.jsonl`,'X-Import-Schema':'2.16','Content-Type':'application/octet-stream'});assert.equal(repeated.alreadyImported,true);assert.equal(repeated.writes,0);assert.equal(lastWrites,0,'no mutating D1 statement on identical repeat');const repeatReadStatements=lastStatements,repeatedSnapshot=await snapshot();assertBusinessEquality(after,repeatedSnapshot);
 const evidence=process.env.H2H_EVIDENCE_DIR||join(directory,'evidence');await mkdir(evidence,{recursive:true});console.log(JSON.stringify({vendor,count,phase:'repeat-equality',heap:await sampler.snapshot()}));
 for(const table of ['conversation_outbox','email_deliveries','ai_generations','context_jobs','conversation_ai'])assert.deepEqual(after[table],before[table],`${table} has no import effects`);
 await call(`${base}/${run.id}/undo`,'POST','{}',{'Content-Type':'application/json'});await drain();assert.equal(run.state,'undone');assert.equal((await db.prepare('SELECT count(*) n FROM contacts').first()).n,1);assert.equal((await db.prepare('SELECT count(*) n FROM context_subjects').first()).n,1);assert.equal((await db.prepare('SELECT count(*) n FROM conversations').first()).n,1);
 const undone=await snapshot();assertBusinessEquality(before,undone);assert.equal(outbound,0);assert.ok(maxStatements<=1000);assert.ok(limits.maxSqlBytes<=100000);assert.ok(limits.maxBindings<=100);assert.ok(limits.maxValueBytes<=2000000);assert.ok(limits.maxParameterBytes<=2000000);assert.ok(limits.maxDurationMs<30000);assert.ok(maxRequestMs<30000,'each local invocation finishes within 30 seconds including D1/R2 waits');heap=await sampler.close();sampler=null;console.log(JSON.stringify({vendor,count,phase:'undone',heap,maxStatements,maxRequestMs,limits}));assert.ok(heap.livePeak<LIVE_LIMIT,'live application isolate memory (heap and buffers after a full collection) stays below 64 MiB');
 const retainedJournals=journalAccounting(before,undone);assert.ok(retainedJournals.some(row=>!row.identical&&row.afterRows>0),'undo retains explicit private import journals');
 const digest=value=>createHash('sha256').update(JSON.stringify(businessSnapshot(value))).digest('hex');
 const receipt={vendor,count,maxStatements,maxRequestMs,limits,heap,businessRepeatEquality:'FULFILLED',businessUndoEquality:'FULFILLED',businessTables:Object.keys(businessSnapshot(after)),beforeRepeatHash:digest(after),afterRepeatHash:digest(repeatedSnapshot),beforeImportHash:digest(before),afterUndoHash:digest(undone),retainedJournals,repeatReadStatements,uploadRequestMs,childJobs:children.length,maxChildEntries:Math.max(...children.map(child=>child.total)),maxApplyEntries:applied.largest,maxPlanBytes,importAndUndo:'passed',outbound};
 await writeFile(join(evidence,`${vendor}-${count}-business-equality.json`),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}finally{try{await sampler?.close()}finally{await mf?.dispose();if(workerdPid)await assertWorkerdStopped(workerdPid);await rm(directory,{recursive:true,force:true})}}

}
