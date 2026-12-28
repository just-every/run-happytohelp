import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseJsonc} from '@runeditrun/rer/jsonc';
import {mailFileAdvice,mailFileInventory,validMailFiles} from './agent-file-archive.mjs';
import {reportProjectionRebuildSql} from './reports-rebuild.mjs';
import {asyncWorkRestoreSql} from './async-work-archive.mjs';
import {refuse} from '@runeditrun/rer/errors';
import {PortabilityError} from '@runeditrun/rer/modules/portability';
import {triageRestoreSql} from './triage-archive.mjs';
import {localInstaller} from '@runeditrun/rer/local-installer';
import {developmentTarget,previewTarget} from '@runeditrun/rer/operator-installer';
import {installOperator} from '@runeditrun/rer/operator-install';
import {selectLocalState} from '@runeditrun/rer/local/state';
import {commandAdapter as createCommandAdapter} from '@runeditrun/rer/adapter';
import {ownerDeploy} from '@runeditrun/rer/deploy';
import {nativeSetupPath} from '../deployment/mail-declaration.mjs';
import {localPortability} from '@runeditrun/rer/portability';
import {nameMailMode} from './later-mail.mjs';
import {localInputDefaults,localOwner,nativeOwner,prepareNativeLocal} from './native-local.mjs';
import {ticketRestoreSql} from './ticket-archive-upgrade.mjs';
import {r4RestoreSql} from './r4-tables.mjs';
import {reportRestoreSql} from './report-archive.mjs';
import {trainingRestoreSql} from './training-archive.mjs';
import {workflowRestoreSql} from './workflow-archive-safety.mjs';
import {workflowLegacyRestoreSql} from './workflow-archive-defaults.mjs';
import {fileRecords} from '@runeditrun/rer/modules/portability/files';
import {checkArchiveSnapshot,readDurableObjects,snapshotSql} from './durable-objects.mjs';
import {nativeMigrationDecision} from './migration-ledger.mjs';
import {derivedSearchIndexes} from './search-index-sql.mjs';
import {refuseOlderThanErasure} from './restore.mjs';
import {historicalJournal,journalStops} from './journal-stops.mjs';
import {inboxRebuildSql} from './inbox-entries-sql.mjs';
import {cutoverRebuildSql} from './cutover-bounds-sql.mjs';
import {contactTallyRebuildSql} from './contact-bounds-sql.mjs';
import * as model from './ui/seed.mjs';

const environment=context=>({...process.env,...context.vars,APP_ORIGIN:context.origin,WRANGLER_SEND_METRICS:'false',CLOUDFLARE_INCLUDE_PROCESS_ENV:'false',CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false',X_LOCAL_EXPLORER:'false'});
const preview=context=>{
 const [command,args,options]=previewTarget(context);
 return [command,args,{...options,env:{...environment(context),...options.env,APP_ORIGIN:context.origin,RER_ORIGIN_KEY:'APP_ORIGIN'}}];
};
const dev=async context=>{
 const env={...environment(context),RER_DEV_ORIGIN:context.origin};
 await context.run('Building development assets','pnpm',['run','build:assets'],{step:'build',cwd:context.root,signal:context.signal,env});
 const [command,args,options]=developmentTarget(context);
 return [command,args,{...options,env:{...env,...options.env,APP_ORIGIN:context.origin}}];
};
export const adapter=localInstaller({
 node:'22.20.0',features:{...model.features,hosting:false,github:false},
 guard:async({root})=>{await selectLocalState(root);},prepare:prepareNativeLocal,
 migrate:async context=>{
  // Existing dev installs reuse their build. Collect newly added source SQL
  // before the migration phase, including an upgrade started with rer dev.
  // Copying SQL is lightweight filesystem work, not a second heavy job.
  await context.run('Collecting local migrations',process.execPath,['scripts/migrations.mjs'],{step:'setup',cwd:context.root,signal:context.signal,heavy:false});
  return ['pnpm',['exec','wrangler','d1','migrations','apply','DB','--local','--persist-to',context.demo?.state??'.wrangler/state','--config','wrangler.jsonc']];
 },
 // Add only missing keys: settings saved by 0.3 (setup token, local mail, optional
 // provider settings) are kept byte-for-byte while this release's local keys are added.
 secrets:{originKey:'APP_ORIGIN',values:context=>({APP_ORIGIN:context.origin,H2H_LOCAL:'true',EMAIL_PROVIDER:'development',EMAIL_FROM:'support@localhost.test'})},
 build:['pnpm',['run','build:app']],
 start:preview,owner:nativeOwner,localOwner,signIn:{returnTo:'/conversations'},
});
export const install=(root,input,store,onApp,signal)=>installOperator(root,input,store,onApp,signal,adapter.hooks);
const transfer=policyModule=>localPortability({database:'DB',buckets:{FILES:'FILES'},policyModule,transient:['ConversationSocket connections (messages are in D1)','live teammate presence (who has the dashboard open)','queue execution leases','active sessions and one-use sign-in links','GitHub and integration credentials','local computer pairing, grants and job execution records','local workflow clock overrides; queued workflow sends are cancelled and claimed sends remain uncertain']});
// With MAIL_PROVIDER=none a hosted install sends nothing; its owner signs in with this command instead.
const mailOffSignIn='node scripts/hosted-signin.mjs';
const d1=(context,label,sql)=>context.store.run(label,'pnpm',['exec','wrangler','d1','execute','DB','--local','--persist-to','.wrangler/state','--config','wrangler.jsonc','--command',sql],{cwd:context.root,signal:context.signal});
async function checkSource({DB,FILES}){
 const {results}=await DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('agent_files','agent_door_approvals','api_upload_disposals','media','messages')").all();
 const tables=Object.fromEntries(results.map(({name})=>[name,name]));
 const inventory=mailFileInventory();
 let cursor;
 do{
  const page=await FILES.list({prefix:'agent-files/',cursor});
  for(const object of page.objects)inventory.object(object);
  cursor=page.truncated?page.cursor:undefined;
 }while(cursor);
 if(!await validMailFiles(DB,tables,inventory))throw refuse('Export refused: unresolved mail files or a waiting file approval. '+mailFileAdvice);
}

// Under rer's stopped-writer lock, open only the same local data bindings as
// the transfer. No Worker, queue, local secrets or remote bindings are needed.
async function checkLocalMailFiles(root){
 const {getPlatformProxy}=await import('wrangler');
 const {name,compatibility_date,compatibility_flags,d1_databases,r2_buckets}=parseJsonc(await readFile(join(root,'wrangler.jsonc'),'utf8'));
 const scratch=await mkdtemp(join(tmpdir(),'h2h-mail-files-'));
 const previous=process.env.CLOUDFLARE_CF_FETCH_ENABLED;
 try{
  process.env.CLOUDFLARE_CF_FETCH_ENABLED='false';
  const configPath=join(scratch,'wrangler.json');
  await writeFile(configPath,JSON.stringify({name,compatibility_date,compatibility_flags,d1_databases,r2_buckets}),{mode:0o600});
  const proxy=await getPlatformProxy({configPath,envFiles:[],remoteBindings:false,persist:{path:join(root,'.wrangler/state/v3')}});
  try{await checkSource(proxy.env);}finally{await proxy.dispose();}
 }finally{
  if(previous===undefined)delete process.env.CLOUDFLARE_CF_FETCH_ENABLED;else process.env.CLOUDFLARE_CF_FETCH_ENABLED=previous;
  await rm(scratch,{recursive:true,force:true});
 }
}

async function archiveInput({path,journal,store}){
 const files=mailFileInventory();
 try{
  if(journal)await store.step('Checking later contact and AI stops');
  const stops=journal?await journalStops(journal):null;
  const snapshots=await checkArchiveSnapshot(path,record=>{
   if(record.kind==='manifest'){
    stops?.manifest(record);
    for(const object of record.objects)if(object.bucket==='FILES')files.object(object);
   }
   for(const item of record.items??[])if(item.kind==='row'){
    stops?.input(item.table,item.row);
    if(item.table==='media')files.media(item.row);
    if(item.table==='agent_door_approvals')files.approval(item.row);
   }
  });
  await stops?.check();
  if(!files.complete())throw refuse('Import refused: unresolved mail files or a waiting file approval. '+mailFileAdvice);
  return snapshots;
 }catch(error){
  // Only validator failures become public refusals. Never echo archive values,
  // filesystem errors or private captures in the command's safe diagnostic.
  const message=error instanceof Error?error.message:'';
  const reason=error instanceof PortabilityError
   ? new Set(['content_checksum','part_checksum','archive_checksum','payload_checksum']).has(error.code)?'archive integrity check failed':'invalid archive structure'
   : message==='An archive line exceeds the supported size.'?'an archive record exceeds the supported size'
   : message.startsWith('Restore refused:')?'unsupported or damaged Durable Object snapshot':null;
  if(reason)throw refuse('Import refused before restore: '+reason+'.');
  throw error;
 }
}

const portability=Object.fromEntries(['export','import'].map(verb=>[verb,async context=>{
 if(verb==='import')await refuseOlderThanErasure(context);
 await context.store.run('Collecting local migrations',process.execPath,['scripts/migrations.mjs'],{cwd:context.root,signal:context.signal,heavy:false});
 let snapshots;
 if(verb==='export'){
  // Durable Object storage enters the archive as a D1 table with its schema and digest.
  snapshots=await readDurableObjects(context.root);
  await checkLocalMailFiles(context.root);
  if(await nativeMigrationDecision(context))await context.store.run('Applying local data migrations','pnpm',['exec','wrangler','d1','migrations','apply','DB','--local','--persist-to','.wrangler/state','--config','wrangler.jsonc'],{cwd:context.root,signal:context.signal});
  await d1(context,'Recording Durable Object storage',snapshotSql(snapshots));
 }else snapshots=await archiveInput(context);
 // Never fall back to a policy without the later stops, even on an older dispatcher.
 let selected=transfer(context.journal?'scripts/installer/journal-archive-policy.mjs':'scripts/installer/portability-policy.mjs'),upgradeWorkflows=false;
 if(verb==='import'){
  const historical=await Promise.all(['./triage-archive-policy.mjs','./triage-historical-report-policy.mjs','./ticket-archive-policy.mjs','./r4-archive-policy.mjs','./email-archive-policy.mjs','./workflow-archive-policy.mjs','./workflow-archive-ticket-policy.mjs'].map(async module=>({module,policy:(await import(module)).default})));
  // Metadata can select this explicitly supported schema transition, never an
  // executable path supplied by the archive. Base verifies the complete archive.
  for await(const record of fileRecords(context.path))if(record.kind==='manifest'){
   const previous=historical.find(item=>Object.hasOwn(item.policy.acceptedSchemas,record.schema));
   if(previous&&context.journal)historicalJournal();
   if(previous){selected=localPortability({database:'DB',buckets:{FILES:'FILES'},policyModule:new URL(previous.module,import.meta.url),transient:[]});upgradeWorkflows=previous.policy.excludeTables.includes('workflow_rules');}
   break;
  }
 }
 const result=await selected[verb](context);
 // Restore deliberately suspends business triggers. Rebuild derived search
 // before reporting a completed import, including a resumed import.
 if(verb==='import'){
  if(upgradeWorkflows)await d1(context,'Preparing restored workflow defaults',workflowLegacyRestoreSql);
  await d1(context,'Preparing restored ticket statuses',ticketRestoreSql);
  await d1(context,'Preparing restored saved replies',r4RestoreSql);
  // Ticket normalization can journal a restored conversation through live
  // triggers. Fence that work as well as the archived commands before completion.
  await d1(context,'Fencing archived triage work',triageRestoreSql);
  await d1(context,'Fencing archived workflow actions',workflowRestoreSql);
  await d1(context,'Fencing restored report schedules and bulk replies',reportRestoreSql);
  await d1(context,'Fencing restored evaluations',trainingRestoreSql);
  await d1(context,'Fencing restored background work',asyncWorkRestoreSql);
  await d1(context,'Indexing restored native sign-in accounts',
   'INSERT INTO oa_operators SELECT * FROM h2h_signin_projection WHERE 1 ON CONFLICT(id) DO NOTHING');
  for(const {table} of derivedSearchIndexes)await d1(context,'Rebuilding conversation search',`INSERT INTO ${table}(${table}) VALUES('rebuild')`);
  await d1(context,'Rebuilding the inbox',inboxRebuildSql);
  await d1(context,'Rebuilding the cutover counts',cutoverRebuildSql);
  await d1(context,'Counting contacts',contactTallyRebuildSql);
  await d1(context,'Rebuilding report cohorts and workload',reportProjectionRebuildSql);
 }
 // The receipt names the Durable Object storage the archive carries (exported) or carried (restored).
 return {...result,durableObjects:snapshots.map(({namespace,className,records,digest})=>({namespace,className,records:Array.isArray(records)?records.length:records,digest}))};
} ]));
// Local setup keeps the entered-password hook (adapter.run); hosted deploy has no installer input.
// Give rer its standard claim contract so it observes 303/409 and retires the token.
const hostedLifecycle={...adapter,mailOffSignIn,hooks:{...adapter.hooks,owner:{path:'/auth/bootstrap',tokenKey:'H2H_SETUP_TOKEN',returnTo:'/conversations'}}};
// Deploy is rer's own ownerDeploy. Mail, the owner-only relay and a
// custom public origin are declared settings in deploy.json that the Worker applies at start (docs/INSTALLER.md).
// A fresh local install binds localhost: passkeys need a domain name as their
// relying party, and 127.0.0.1 cannot hold one. A saved origin keeps its host.
export const commandAdapter=createCommandAdapter(hostedLifecycle,{
 host:'localhost',
 generatedOutputs:['.generated','migrations/core','delivery-artifact','management/integration/deployment-spec.json','management/integration/recipe.json','management/integration/managed-deploy.json',nativeSetupPath,'public/downloads','public/widget.js'],
 site:{entry:'src/site/pages.ts',config:'vite.site.config.ts',output:'.rer/site',declaration:'deploy-site.json'},
 product:model.product.name,dev,preview,signInPath:'/login',mailOffSignIn,devIdentity:{entry:'src/dev/server.ts',output:['dist','delivery-artifact'],emailLinkTest:'tests/first-run/cli-sign-in.mjs'},verify:['pnpm',['run','verify:app']],deploy:ownerDeploy('deploy.json',hostedLifecycle),
 portability:{...portability,hostedExport:['node','scripts/installer/hosted-export.mjs']},
 // rer reads this once per command, with the settings of --env-file in place and before it checks a change of them.
 setup:{get manifestFile(){nameMailMode();return (process.env.MAIL_MODE==='rer'||!process.env.MAIL_MODE&&process.env.MAIL_PROVIDER==='rer')?'rer-setup.json':nativeSetupPath;}},browserModule:'scripts/installer/ui/seed.mjs',input:{names:{email:'OWNER_EMAIL',name:'OWNER_NAME'},defaults:localInputDefaults},
 localPrerequisites:async({vars})=>vars.H2H_LOCAL==='true'&&vars.EMAIL_PROVIDER==='development',
});
