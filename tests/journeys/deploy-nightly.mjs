import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {ownerWorkerName,readOwnerState,writeOwnerState} from '@runeditrun/rer/modules/deploy-kit/owner'
import {run as rer} from '../helpers/rer-command.mjs'
const scratch=name=>mkdtemp(join(tmpdir(),name))
const checkout=fileURLToPath(new URL('../../',import.meta.url))

test('a native owner whose mail provider has no key is told by the real rer deploy: the dry run still completes offline and lists EMAIL_API_KEY, and a real deploy refuses before building, naming MAIL_API_KEY',async()=>{
 const root=await scratch('h2h-native-mail-')
 try{
  // The real command and build, with every provider request refused and recorded. This un-set-up checkout holds the
  // seed's company defaults; rer's flag for deploying them on purpose (--allow-seed-defaults) keeps the mail check in view.
  const network=join(root,'network.mjs'),calls=join(root,'requests.txt')
  await writeFile(calls,'');await writeFile(network,`import {appendFileSync} from 'node:fs';globalThis.fetch=async()=>{appendFileSync(${JSON.stringify(calls)},'request\\n');throw Error('Deploy checks make no provider requests')}`)
  const inputs={OWNER_EMAIL:'owner@dry-run.example.com',MAIL_PROVIDER:'resend',EMAIL_PROVIDER:'resend',EMAIL_FROM:'Support <synthetic-happytohelp-channel@thread.tacv>',EMAIL_API_KEY:'',CLOUDFLARE_ACCOUNT_ID:'',CLOUDFLARE_API_TOKEN:'',NODE_OPTIONS:[process.env.NODE_OPTIONS,`--import=${pathToFileURL(network).href}`].filter(Boolean).join(' ')}
  // rer deploys with the credentials it is given and asks for no declared trust.
  const plain={...inputs,RER_DEPLOY_CONTROL:undefined,RER_DEPLOY_TRUST:undefined,GITHUB_ACTIONS:undefined}
  const dry=(await rer(checkout,['deploy','--dry-run','--allow-seed-defaults'],0,{env:plain})).events.at(-1)
  assert.deepEqual([dry.ok,dry.dryRun,dry.deployed,dry.providerChecked],[true,true,false,false])
  assert.match(dry.neededForRealDeploy.join('\n'),/\bEMAIL_API_KEY\b/)
  // rer's own production-mail check refuses the real deploy, naming the provider key under Base's name.
  const refused=(await rer(checkout,['deploy','--allow-seed-defaults'],4,{env:plain})).events.find(event=>event.event==='error')
  assert.match(refused.message,/\bMAIL_API_KEY\b/)
  assert.equal(await readFile(calls,'utf8'),'','neither run makes a provider request')
 }finally{await rm(root,{recursive:true,force:true})}
})

test('a deployed Worker switches between SendGrid and the relay in the one rer deploy --set-secret step rer names, a plain deploy never mixes them, and a sender added after set-up with email off is refused until the mode is named',async()=>{
 const root=checkout,fixture=await scratch('h2h-mail-switch-')
 const environment='mail-switch-'+process.pid,record=join(root,'.rer','deploy',environment+'.json')
 const held=join(fixture,'held.json'),inputs=join(fixture,'deploy.env'),loader=join(fixture,'loader.mjs')
 const ownerModule=import.meta.resolve('@runeditrun/rer/internal/modules/deploy-kit/owner-cli.mjs')
 const mailInputsModule=import.meta.resolve('@runeditrun/rer/internal/modules/deploy-kit/mail-inputs.mjs')
 const accountId='a1'.repeat(16)
 try{
  const {project}=JSON.parse(await readFile(join(root,'deploy.json'),'utf8'))
  const state=await readOwnerState(record,{accountId,project,environment,worker:ownerWorkerName(project,environment)})
  state.owned.worker={status:'created'}
  await writeOwnerState(record,{...state,receipt:{secrets:['MAIL_PROVIDER','MAIL_FROM','MAIL_API_KEY']},ownerClaim:{outcome:'kept'}})
  // The Worker as a SendGrid deploy left it: the only state the owner edge below reads and changes.
  await writeFile(held,JSON.stringify({live:{MAIL_PROVIDER:'sendgrid',MAIL_FROM:'support@127.0.0.1',MAIL_API_KEY:'fixture-sendgrid'},changes:0}))
  await writeFile(loader,`import {registerHooks} from 'node:module'
 globalThis.fetch=async()=>{throw Error('The mail-switch fixture has no provider transport')}
 registerHooks({resolve(specifier,context,next){
  const result=next(specifier,context)
  return result.url===${JSON.stringify(ownerModule)}?{url:new URL('./owner.mjs',import.meta.url).href,shortCircuit:true}:result
 }})
 `)
  // The Cloudflare edge of rer's owner command: what the Worker holds, and secret changes to it. Nothing here builds or uploads.
  await writeFile(join(fixture,'owner.mjs'),`import {readFile,writeFile} from 'node:fs/promises'
 import {join} from 'node:path'
 import {withMailInputs} from ${JSON.stringify(mailInputsModule)}
 export * from ${JSON.stringify(ownerModule+'?real')}
 const read=async path=>JSON.parse(await readFile(path,'utf8'))
 const record=${JSON.stringify(record)},held=${JSON.stringify(held)}
 export async function main(args,env,{cwd}){
  const state=await read(record),worker=await read(held),origin='https://mail-switch.example.invalid'
  if(args[0]==='inspect'||args[0]==='address')return {origin,liveSecrets:Object.keys(worker.live),ownerClaim:state.ownerClaim}
  if(args[0]==='health')return {ok:true}
  if(args[0]!=='secret')throw Error('Unexpected operation at the owner command edge: '+args[0])
  // As rer's owner command does: Base's mail inputs join the file's declaration, read under the names given.
  const declaration=withMailInputs(await read(join(cwd,args[args.indexOf('--declaration')+1])),env)
  for(let index=1;index<args.length;index++){
   if(args[index]==='--set'){const name=args[++index],item=declaration.secrets.find(entry=>entry.binding===name);worker.live[name]=env[item?.environment??name]??''}
   else if(args[index]==='--unset')delete worker.live[args[++index]]
  }
  worker.changes++
  await writeFile(held,JSON.stringify(worker))
  return {ok:true}
 }
 `)
  const deploy=async(choice,extra=[],expected=0)=>{
   const values={OWNER_EMAIL:'owner@127.0.0.1',CLOUDFLARE_ACCOUNT_ID:accountId,CLOUDFLARE_API_TOKEN:'fixture-token',...choice}
   await writeFile(inputs,Object.entries(values).map(([name,value])=>name+'='+value).join('\n')+'\n',{mode:0o600})
   const command=await rer(root,['deploy','--environment',environment,'--env-file',inputs,...extra],expected,{
    env:{RER_DEPLOY_CONTROL:undefined,RER_DEPLOY_TRUST:'operator-trusted',CLOUDFLARE_API_TOKEN:'',NODE_OPTIONS:[process.env.NODE_OPTIONS,`--import=${pathToFileURL(loader).href}`].filter(Boolean).join(' ')}
   })
   return {events:command.events,worker:JSON.parse(await readFile(held,'utf8'))}
  }
  // A plain deploy that would put relay mail beside the SendGrid mail the Worker holds is refused before any change,
  // naming the one step that switches it.
  const switchTo=async choice=>{
   const before=JSON.parse(await readFile(held,'utf8'))
   const refused=await deploy(choice,[],4)
   const message=refused.events.find(event=>event.event==='error').message
   assert.deepEqual(refused.worker,before,'a refused plain deploy changes nothing on the Worker')
   const names=message.match(/--set-secret ([A-Z0-9_]+(?:,[A-Z0-9_]+)*)/)?.[1]
   assert.ok(names,'the refusal names the one step that changes the mail')
   return (await deploy(choice,['--set-secret',names])).worker
  }
  // Loopback mailboxes satisfy the deploy input format in this offline journey.
  const sender='support@127.0.0.1'
  const own={MAIL_MODE:'own',MAIL_PROVIDER:'sendgrid',EMAIL_PROVIDER:'sendgrid',EMAIL_FROM:sender,EMAIL_API_KEY:'fixture-sendgrid-2',MAIL_FROM:sender,MAIL_API_KEY:''}
  const relay={MAIL_MODE:'rer',MAIL_PROVIDER:'rer',MAIL_RECIPIENTS:'owner',MAIL_FROM:sender,MAIL_RELAY_URL:'https://relay.example.invalid/api/managed-mail/send',MAIL_API_KEY:'fixture-relay'}
  const onRelay=await switchTo(relay)
  assert.equal(onRelay.live.MAIL_API_KEY,'fixture-relay');assert.equal(onRelay.live.MAIL_PROVIDER,'rer')
  // Leaving the relay is the same one step, named by the owner: the provider's settings in, the relay's URL out.
  const backOnOwn=(await deploy(own,['--set-secret','MAIL_MODE,MAIL_PROVIDER,MAIL_FROM,MAIL_API_KEY,MAIL_PROVIDER_API_KEY'])).worker
  assert.equal(backOnOwn.live.MAIL_API_KEY,'fixture-sendgrid-2');assert.equal(backOnOwn.live.MAIL_PROVIDER,'sendgrid')
  assert.ok(!('MAIL_RELAY_URL' in backOnOwn.live),'leaving the relay removes its URL')
  // Set-up with email off left MAIL_MODE=off. The sender a Business hands out names no mode: that list changes nothing,
  // and the step rer prints instead turns email on.
  const off={live:{MAIL_MODE:'off'},changes:0},{MAIL_MODE,MAIL_RECIPIENTS,...sent}=relay,names='MAIL_PROVIDER,MAIL_FROM,MAIL_RELAY_URL,MAIL_API_KEY'
  await writeFile(held,JSON.stringify(off))
  const silent=await deploy(sent,['--set-secret',names],4)
  assert.deepEqual(silent.worker,off,'a sender without its mode changes nothing')
  const complete=silent.events.find(event=>event.event==='error').message.match(/--set-secret ([A-Z0-9_]+(?:,[A-Z0-9_]+)*)\. /)?.[1]
  assert.equal((await deploy(sent,['--set-secret',complete])).worker.live.MAIL_MODE,'rer')
  // A settings file that still says off contradicts the provider beside it, and the refusal names that line.
  await writeFile(held,JSON.stringify(off))
  const contradicted=await deploy({...sent,MAIL_MODE:'off'},['--set-secret',names+',MAIL_MODE'],2)
  assert.deepEqual(contradicted.worker,off)
  assert.match(contradicted.events.find(event=>event.event==='error').message,/MAIL_MODE=off.*MAIL_MODE=rer/)
 }finally{
  await rm(record,{force:true})
  await rm(fixture,{recursive:true,force:true})
 }
})
