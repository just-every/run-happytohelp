import {build} from 'esbuild'
import {mkdtemp,writeFile,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {agentContracts} from './agent-contracts.mjs'
// --check compares the generated files with the checkout instead of writing them.
const check=process.argv.includes('--check')
const outputs={}
const directory=await mkdtemp(join(tmpdir(),'h2h-agent-registry-'))
try{
 const output=join(directory,'registry.mjs')
 await build({stdin:{contents:`import {happyTools,notTools} from './src/edition/agent-door/tools.ts';import {happyResources} from './src/edition/agent-door/resources.ts';import {happyInstaller} from './src/edition/agent-door/installer.ts';const registry={tools:happyTools({}).map(({name,scope,readOnly,classes,clauses,inputSchema,outputSchema})=>({name,scope,readOnly,classes,clauses,inputSchema,outputSchema})),notTools,resources:happyResources({}).map(r=>r.uriTemplate),installerJobs:happyInstaller({}).jobs.map(({id,scopes})=>({id,scopes})),discoveryResources:happyResources({}).filter(r=>r.localDiscoveryScope).map(r=>({uriTemplate:r.uriTemplate,scope:r.localDiscoveryScope}))};export default {fetch(){return Response.json(registry)}};`,resolveDir:process.cwd()},outfile:output,bundle:true,format:'esm',platform:'node',target:'es2022',logLevel:'silent',external:['node:*','cloudflare:*']})
 const require=createRequire(import.meta.url),{Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[require.resolve('wrangler')]}))
 const script=await readFile(output,'utf8'),mf=new Miniflare(convertV4MiniflareOptions({modules:true,script,compatibilityDate:'2026-09-14',compatibilityFlags:['nodejs_compat'],outboundService:()=>new Response(null,{status:502})}))
 let registered
 try{registered=await (await mf.dispatchFetch('https://registry.invalid')).json()}finally{await mf.dispose()}
 // The installer job and its discovery resource feed the contract, not the surface.
 const {installerJobs,discoveryResources,...registry}=registered
 outputs['agent-contracts.json']=JSON.stringify(agentContracts(registered,JSON.parse(await readFile('deploy.json','utf8'))),null,2)+'\n'
 const journey=JSON.parse(await readFile('tests/helpers/agent-door/surface-journey.json','utf8'))
 const support=JSON.parse(await readFile('tests/helpers/agent-door/support-surface-journey.json','utf8'))
 const external=JSON.parse(await readFile('tests/helpers/agent-door/external-surface-journey.json','utf8'))
 const moveIn=JSON.parse(await readFile('tests/helpers/agent-door/import-surface-journey.json','utf8'))
 const outside=JSON.parse(await readFile('tests/helpers/agent-door/outside-desk-surface-journey.json','utf8'))
 const history=JSON.parse(await readFile('tests/helpers/agent-door/catchup-surface-journey.json','utf8'))
 journey.journey=[...journey.journey,...support.journey,...external.journey,...moveIn.journey,...outside.journey,
  {id:'prepare-next-draft',tool:'happytohelp.drafts.prepare',client:'draft',args:{},
   eventWitness:{type:'draft.prepared',resourceScope:'happytohelp.operations.read'},
   expect:[{class:'standard',facts:{measure:1}},{class:'sensitive',facts:{measure:1,kind:'support-content'}}]},
  {id:'specialist-context',tool:'happytohelp.drafts.context',client:'specialist',args:{wake_key:{$fixture:'specialist',pointer:'/wake_key'}},
   target:{kind:'conversation',id:{$fixture:'specialist',pointer:'/conversation_id'}},
   expect:[{class:'standard',facts:{measure:1}},{class:'sensitive',facts:{measure:1,kind:'support-content'}}]},
  {id:'specialist-write',tool:'happytohelp.drafts.write',client:'specialist',
   args:{wake_key:{$fixture:'specialist',pointer:'/wake_key'},content:{$fixture:'specialist',pointer:'/reply'}},
   eventWitness:{type:'draft.prepared',resourceScope:'happytohelp.operations.read'},
   expect:[{class:'standard',facts:{measure:1}},{class:'sensitive',facts:{measure:1,kind:'support-content'}}]},
  ...[['read','happytohelp.switch_on.read',{}],['propose','happytohelp.switch_on.propose',{would:'hold',needs:'Say whether an address may change after payment.'}],
   ['outside','happytohelp.switch_on.outside',{state:'not_answered'}],['compare','happytohelp.switch_on.compare',{verdict:'well',why:'It names the same day as synthetic record 321-54-6789.'},'switchOnPair']].map(([id,tool,args,$fixture='switchOn'])=>({id:'switch-on-'+id,tool,
   args:{...(id==='read'?{}:{id:{$fixture,pointer:'/conversation_id'}}),message_id:{$fixture,pointer:'/message_id'},...args},
   ...(id==='read'?{}:{target:{kind:'conversation',id:{$fixture,pointer:'/conversation_id'}}}),
   expect:[{class:'standard',facts:{measure:1}},...(id==='read'?[{class:'sensitive',facts:{measure:1,kind:'protected-content'}}]:[])]})),
  // After the comparison, whose sentence it repeats.
  {id:'switch-on-dry-run',tool:'happytohelp.switch_on.dry_run',args:{days:90},expect:[{class:'standard',facts:{measure:1}},{class:'sensitive',facts:{measure:1,kind:'protected-content'}}]}]
 journey.verification.owner.bindings.RER_IMPORT_DOOR={module:'tests/helpers/agent-door/import-door-binding.mjs'}
 for(const [name,file] of [['EMAIL_API_KEY','mail-key'],['EMAIL_FROM','mail-from'],['INTEGRATION_ENCRYPTION_KEY','integration-key']])journey.verification.owner.bindings[name]={module:`tests/helpers/agent-door/${file}-binding.mjs`}
 journey.verification.network=outside.network
 journey.verification.fixtures={module:'tests/helpers/agent-door/draft-phase-fixtures.mjs'}
 journey.verification.journey='tests/helpers/agent-door/native-journey.mjs'
 // Staff grants cannot exceed the sponsor's native invitation permissions.
 // The same predicate runs at review and inside every staff write.
 const apply=registry.tools.find(tool=>tool.name==='happytohelp.import.apply')
 apply.sponsorEscalation=false
 // The shared /1 conformance runner uses an unbound Business token. History
 // uses its own enrolled /2 receiver and its public MCP journey.
 const historyTools=registry.tools.filter(tool=>tool.scope===history.scope)
 const historyCases=new Set(history.journey.map(step=>step.tool))
 if(!historyTools.length||historyTools.length!==historyCases.size||historyTools.some(tool=>!historyCases.has(tool.name)))throw Error('History registry and public receiver journey differ')
 history.tools=historyTools.map(({classes,...tool})=>({...tool,nativeClasses:classes,surface:tool.name+'.history',
  ...(tool.name==='happytohelp.import.catchup.apply'?{sponsorEscalation:false}:{})}))
 const legacyTools=registry.tools.filter(tool=>tool.scope!==history.scope)
 const surface={schema:'rer-agent-surface/1',seed:'happytohelp',specialist:'support agent',...registry,tools:[...legacyTools,{name:'happytohelp.events.list',scope:'events:read',readOnly:true,classes:['standard'],clauses:['BASE-AGENT-010']}],...journey,receiverSurfaces:[history]}
 outputs['agent-surface.json']=JSON.stringify(surface,null,2)+'\n'
 const tools=['| Tool | Scope | Access | Policy classes |','| --- | --- | --- | --- |']
 for(const tool of surface.tools)tools.push(`| \`${tool.name}\` | \`${tool.scope}\` | ${tool.readOnly?'Read':'Write'} | ${tool.classes.join(', ')} |`)
 outputs['docs/agents.md']=[
  '<!-- Generated by pnpm run agent-surface:generate. -->','# HappyToHelp agent tools',
  'An agent gets in through a Run Edit Run Business, which is by invitation for now, or with a key that the owner makes: see [Let your own agent in with a key](AGENT-DOOR.md#let-your-own-agent-in-with-a-key) for what a key opens. An agent that does not speak MCP can still leave replies for you to send: see [Let your own agent draft replies](connected-applications.md#let-your-own-agent-draft-replies).',
  'Connect through the shared MCP endpoint at `/mcp`. Grant the scopes for the tools the agent needs. The policy of the Business, or of the owner where there is none, decides which calls run, stay pending for a person, or are refused.',
  'Every write requires an `idempotency_key`. Use [Support agent access](AGENT-DOOR.md) for the reply and publication workflow and [agent-surface.json](https://github.com/just-every/run-happytohelp/blob/main/agent-surface.json) for the full input and output schemas.',
  tools.join('\n'),
  '## When to start',
  'A program that starts you reads `happytohelp.outside.list` every few minutes. A program that takes only the tickets and mail from the conversation and held mail lists never hears of a message in a desk the company keeps. It needs this list, or `kept_waiting` in the waiting queue. This list names each customer who wrote and waits, on tickets kept here and in the [Zendesk or Freshdesk the company keeps](keep-your-desk.md), with the read that shows the ticket. A ticket kept here is listed at once. A kept desk is looked at every minute, or within seconds of a message with its webhook. See [Hear when somebody outside writes](AGENT-DOOR.md#hear-when-somebody-outside-writes).',
  '## When the owner is mailed',
  'While you answer customers, a new message in a conversation you look after does not mail the owner at once. Your answer, once sent, settles it. If you do not open the conversation within 1 hour, or it has no answer after 8 hours, the owner is mailed once for that wait. The mail says which of the two it was, or that your reply still waits for approval.',
  'Opening means a call that ran on that conversation, such as `happytohelp.conversations.read`, after the customer wrote. `happytohelp.conversations.list` and a refused call do not count. So open each conversation you will answer, even if the answer comes later.',
  'You count as answering customers once you have used `happytohelp.conversations.reply`, sent or waiting for approval. It lasts while your access stands, agents are not paused, and you have made a call on conversations in the last 7 days. An agent that only reads and drafts does not count. To hand a conversation to a person, use `happytohelp.conversations.assign`: that person is then mailed about what the customer writes. A note or a status alone hands nothing over.',
  '## Signed Zendesk history',
  'The nine `happytohelp.import.catchup.*` tools require an enrolled catalogue 2 receiver and a signed `zendesk-catchup/1` order. The `receiverSurfaces` section of [agent-surface.json](https://github.com/just-every/run-happytohelp/blob/main/agent-surface.json) lists each tool’s schema, scope, and tested effects.',
 ].join('\n\n')+'\n'
}finally{await rm(directory,{recursive:true,force:true})}
const drifted=[]
for(const [path,content] of Object.entries(outputs)){
 if(!check)await writeFile(path,content)
 else if(await readFile(path,'utf8').catch(()=>null)!==content)drifted.push(path)
}
if(drifted.length){
 console.error(`Generated agent files differ from the tool registry: ${drifted.join(', ')}. Run pnpm run agent-surface:generate and commit the result.`)
 process.exitCode=1
}
