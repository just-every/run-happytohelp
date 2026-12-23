import type {Env} from '../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type JsonSchema,type JsonSchemaObject,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {emailMode} from '../../modules/integrations/email-provider'
import {ordinaryReportGuard} from '../../modules/reports/read'
import {reportRange} from '../../modules/reports/calendar'
import {givenCases,givenChannels,mostRecorded,replayCases,type Case,type GivenEvent,type Judgement} from '../../modules/switch-on/dry-run/cases'
import {examples,report} from '../../modules/switch-on/dry-run/report'
import {dryRunPath,dryRunTool,saveRun} from '../../modules/switch-on/dry-run/store'
import {askOwnerInput} from './ask-owner'
import {targetId} from './input'
import {actorFor,readClasses,readable,redacted} from './read'
import {invalidArgument} from './refusals'
import {replyPermission} from './reply-permission'
import {nativeRead,staffProject} from './support-reads'

// The replay under Reports, Before you switch on, put as one comparison with the old service over a period.
const readScope='happytohelp.conversations.read',writeScope='happytohelp.conversations.draft'
const object=(properties:Record<string,JsonSchema>,required=Object.keys(properties)):JsonSchemaObject=>({type:'object',properties,required,additionalProperties:false})
const text=(maxLength:number,description?:string)=>({type:'string' as const,maxLength,...(description?{description}:{})})
const day=(description:string)=>({type:'string' as const,pattern:'^\\d{4}-\\d{2}-\\d{2}$',description})
const moment=(description:string)=>({type:'string' as const,pattern:'^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2}(\\.\\d{1,3})?)?(Z|[+-]\\d{2}:\\d{2})$',examples:['2026-03-08T09:30:00+01:00'],description})
const judgement:Record<string,JsonSchema>={
 better:{enum:['old','new','same','unknown'],description:'Your honest judgement of the two for this customer. old: what really happened was better. new: yours is better. same: as good as each other. unknown: nobody can tell from what is known; say in note what would settle it. Judge a message nobody answered too: leaving it alone may have been right. Leave it out only when you have not judged it.'},
 note:text(500,'Why, in one sentence the owner reads.'),
 seconds:{type:'integer',minimum:0,maximum:604800,description:'How long you really took to write this answer, measured. Leave it out when you did not measure it.'},
}
const event=object({
 id:{type:'string',minLength:1,maxLength:200,description:'The old service’s own id of this customer message.'},
 conversation:{type:'string',minLength:1,maxLength:200,description:'The old service’s own id of its ticket.'},
 at:moment('When the customer wrote, with its UTC offset.'),title:text(300),customer:{...text(10000),minLength:1,description:'What the customer wrote.'},
 old:{type:['object','null'],properties:{text:text(10000,'The words that were sent to the customer. Leave it out when nothing was written to them.'),did:text(2000,'What was done without writing to the customer, such as a phone call or a change in another program.'),at:moment('When, with the UTC offset.')},additionalProperties:false,description:'What the old service’s people really did: text, did or both. null: nobody answered or did anything. Leave it out when you do not know.'},
 would:{enum:['reply','act','hold','none'],description:'As in happytohelp.switch_on.propose.'},reply:text(10000,'Your exact words. Required for reply.'),action:text(2000,'Required for act.'),needs:text(2000),...judgement,
 channel:{enum:Object.keys(givenChannels),description:'How it came in. email when left out. other: phone, social or anything else that does not reach HappyToHelp until you connect it.'},...askOwnerInput,
},['id','conversation','at','customer','would'])

const parsed=(value:string,argument:string)=>{
 const at=Date.parse(value)
 if(!Number.isFinite(at))throw invalidArgument(argument,'a real date and time with its UTC offset','2026-03-08T09:30:00+01:00')
 return at
}
type Given=Omit<GivenEvent,'at'|'old'>&{at:string;old?:{text?:string;did?:string;at?:string}|null}
function events(given:Given[]):GivenEvent[]{
 return given.map((item,index)=>{
  const path=`events[${index}]`,at=parsed(item.at,path+'.at'),answered=item.old?.at===undefined?null:parsed(item.old.at,path+'.old.at')
  if(answered!==null&&answered<at)throw invalidArgument(path+'.old.at','the moment of the answer to this message, not before the message itself')
  if(item.old&&!item.old.text?.trim()&&!item.old.did?.trim())throw invalidArgument(path+'.old','the words that were sent as text, or what was done without writing as did. null when nobody answered')
  if(item.would==='reply'&&!item.reply?.trim())throw invalidArgument(path+'.reply','required with would "reply": the exact words to the customer')
  if(item.would==='act'&&!item.action?.trim())throw invalidArgument(path+'.action','required with would "act": what you would do')
  return {...item,at,...(item.old===undefined?{}:{old:item.old&&{text:item.old.text??'',did:item.old.did??'',at:answered}})} as GivenEvent
 })
}

export function dryRunTools(env:Env):ToolDefinition[]{
 const prepared=new WeakMap<Record<string,unknown>,Awaited<ReturnType<typeof compare>>>()
 const access=async(ctx:ToolContext)=>{
  await staffProject(env,ctx)
  // The answer quotes customers, so the read grant is needed beside the one that records.
  if(!ctx.scopes.includes(readScope))throw new ToolRefusal('insufficient_scope')
  const actor=await actorFor(env,ctx,'reports.view')
  if((await ordinaryReportGuard(env,actor.projectId,actor.id)).scoped)throw new ToolRefusal('permission_denied')
  return actor
 }
 async function compare(args:Record<string,unknown>,ctx:ToolContext){
  const actor=await access(ctx),from=String(args.from),to=String(args.to)
  const settings=await env.DB.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(actor.projectId).first<{settings_json:string}>()
  const timezone=JSON.parse(settings?.settings_json??'{}').timezone??'UTC'
  const {startAt,endAt}=await nativeRead(async()=>reportRange({period:'custom',start:from,end:to},timezone)),period={startAt,endAt}
  const verdicts=(args.verdicts??[]) as (Judgement&{message_id:string})[],brought=redacted(events((args.events??[]) as Given[]))
  const [replay,given,permission]=await Promise.all([replayCases(env,actor.projectId,actor.id,period,verdicts),givenCases(env,actor.projectId,period,brought),replyPermission(env,ctx)])
  if(!replay.cases)throw invalidArgument('to',`an earlier day. This period holds ${replay.recorded} messages you recorded, and one dry run takes ${mostRecorded}`)
  const tickets=new Map(replay.cases.map(item=>[item.key,item.conversation_id!]))
  if(new Set(verdicts.map(item=>item.message_id)).size<verdicts.length||verdicts.some(item=>!tickets.has(item.message_id)))
   throw invalidArgument('verdicts','each message_id once, and only messages of this period that you recorded with happytohelp.switch_on.propose')
  const cases=[...replay.cases,...given].sort((a,b)=>b.at-a.at)
  return {actor,period,cases,brought,verdicts:redacted(verdicts.map(item=>({...item,conversation_id:tickets.get(item.message_id)!}))),
   report:report(cases,replay.notRecorded,{from,to,timezone,now:ctx.now(),live:{replies:permission.state,mail:emailMode(env)!=='unavailable'}})}
 }
 // A pair is found on the page by its own key. The ticket stands beside it, so erasing the customer finds this answer.
 const link=(url:string)=>(item:Case)=>`${url}${item.conversation_id?`&ticket=${encodeURIComponent(item.conversation_id)}`:''}#case-${encodeURIComponent(item.key)}`
 return [{
  name:dryRunTool,scope:writeScope,title:'Compare a past period with what the old service really did',readOnly:false,classes:['standard','sensitive'],clauses:['CONVERSATION-001','IDENTITY-001','REPORTS-001'],
  description:'For an owner who still runs another support service: what HappyToHelp would have done with its customer messages, pair by pair beside what was really sent. '
   +'First record your answers. For messages already here, for example through an import, use happytohelp.switch_on.read with message_id and then happytohelp.switch_on.propose, before you look at the real answer. Then compare the two and give your judgement of each under verdicts. Messages that are not here go under events, one entry for each time a customer waited for an answer, with your own answer in it. '
   +'The reply permission in force today says which answers would go out by themselves. Nothing is sent, no ticket, draft, queue or notification changes and no report counts it. The run is kept for the owner at url, with every pair. Needs both the conversations.read and conversations.draft grants.',
  inputSchema:object({from:day('First day, included, in the workspace time zone.'),to:day('First day left out, at most 366 days after from.'),
   verdicts:{type:'array',maxItems:mostRecorded,items:object({message_id:targetId,...judgement},['message_id']),description:'Your judgement of messages you recorded with propose. One without a judgement is listed as not compared.'},
   events:{type:'array',maxItems:mostRecorded,items:event,description:'Messages of the old service that are not in HappyToHelp. Only for this comparison: no ticket or customer is created.'}},['from','to']),
  outputSchema:object({basis:{enum:['replay','side_by_side'],description:'side_by_side when both really answered every message compared.'},period:object({from:{type:'string'},to:{type:'string'}}),ran_at:{type:'string'},cases:{type:'integer',description:'How many messages were a fair comparison. The measures count these.'},
   headline:{type:'string'},measures:{type:'array',maxItems:12,items:object({label:{type:'string'},old:{type:['string','integer','null']},new:{type:['string','integer','null']},better:{enum:['old','new','same',null]}})},
   examples:{type:'array',maxItems:12,description:'Those where the old service did better come first.',items:object({at:{type:'string'},title:{type:'string'},old:{type:['string','null']},new:{type:'string'},better:{enum:['old','new','same','unknown']},note:{type:'string'},url:{type:'string'}},['at','title','old','new','better'])},
   not_compared:{type:'array',maxItems:6,items:{type:'string'}},url:{type:'string',description:'The page with every pair, for the owner.'}}),
  async classify(args,ctx){
   const result=await compare(args,ctx)
   prepared.set(args,result)
   return readClasses(examples(result.cases,()=>''))
  },
  async summary(args){return {items:['Compare a past period with what the old service really did',`From ${args.from} up to ${args.to}`]}},
  async run(args,ctx){
   const compared=prepared.get(args)
   if(!compared)throw new ToolRefusal('native_evidence_changed')
   const {actor,cases,brought,verdicts,period,report:{live:_live,timezone:_timezone,looked_through:_all,...answer}}=compared
   const authority=await agentAuthority(env,actor,ctx,dryRunTool,'reports.view')
   if(!await saveRun(env,authority,{report:compared.report,verdicts,events:brought,period}))throw new ToolRefusal('not_recorded')
   const url=ctx.origin+dryRunPath(actor.projectId,authority[nativeAgentAuthority].operationId)
   return {result:{...answer,examples:await readable(env,ctx,redacted(examples(cases,link(url)))),url}}
  },
 }]
}
