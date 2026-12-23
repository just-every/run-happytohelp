import type {Env} from '../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal,type JsonSchema,type JsonSchemaObject,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {emailMode} from '../../modules/integrations/email-provider'
import {ordinaryReportGuard} from '../../modules/reports/read'
import {reportRange} from '../../modules/reports/calendar'
import {givenCases,givenChannels,mostRecorded,replayCases,type Case,type GivenEvent,type Judgement} from '../../modules/switch-on/dry-run/cases'
import {fileEvents} from '../../modules/switch-on/dry-run/filing'
import {filingRules} from '../../modules/switch-on/dry-run/filing-rules'
import {automaticMail,lands} from '../../modules/switch-on/dry-run/filing-words'
import {examples,messages,report} from '../../modules/switch-on/dry-run/report'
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
 better:{enum:['old','new','same','unknown'],description:'Your honest judgement of the two services as a whole for this customer and the people who help them, not of the words alone: where the message goes, which mails leave by themselves, and the answer. Under HappyToHelp the same people answer with the same knowledge, so a message you hand to them is not worse for that, and better words of yours alone are no better service. old: what really happened was better. new: HappyToHelp would have been better. same: no difference that matters to them. unknown: it hangs on something nobody can know, such as whether a warning or a reminder would have brought an answer sooner; say in note what. Judge a message nobody answered too: leaving it alone may have been right. Leave it out only when you have not judged it.'},
 note:text(500,'Why, in one sentence the owner reads.'),
 seconds:{type:'integer',minimum:0,maximum:604800,description:'How long you really took to write this answer, measured. Leave it out when you did not measure it.'},
}
const event=object({
 id:{type:'string',minLength:1,maxLength:200,description:'The old service’s own id of this customer message.'},
 conversation:{type:'string',minLength:1,maxLength:200,description:'The old service’s own id of its ticket.'},
 at:moment('When the customer wrote, with its UTC offset.'),title:text(300),customer:text(10000,'What the customer wrote, whole and as it came, with any quoted mail in it. Leave it empty for a mail that had only a subject or a file.'),
 old:{type:['object','null'],properties:{text:text(10000,'The words that were sent to the customer. Leave it out when nothing was written to them.'),did:text(2000,'What was done without writing to the customer, such as a phone call or a change in another program.'),at:moment('When, with the UTC offset.')},additionalProperties:false,description:'What the old service’s people really did: text, did or both. null: nobody answered or did anything. Leave it out when you do not know.'},
 would:{enum:['reply','act','hold','none'],description:'As in happytohelp.switch_on.propose.'},reply:text(10000,'Your exact words. Required for reply.'),action:text(2000,'Required for act.'),needs:text(2000),...judgement,
 channel:{enum:Object.keys(givenChannels),description:'How it came in. email when left out. other: phone, social or anything else that does not reach HappyToHelp until you connect it.'},...askOwnerInput,
 from:text(320,'The customer’s own address. HappyToHelp puts new mail into an open ticket of the same address, and sets a reply aside when its address is not in the ticket.'),
 cc:{type:'array',maxItems:20,items:text(320),description:'Addresses in copy, which may answer in the ticket too.'},
 message_id:text(998,'The Message-ID of the mail, when the old service kept it. The same one twice is one mail.'),
 headers:{type:'array',maxItems:40,items:object({name:text(100),value:text(1000)}),description:'The mail’s own headers, when the old service kept them, such as Auto-Submitted, Precedence, List-Id, X-Spam-Flag and X-Spam-Score. They decide what is set aside as spam or taken for mail from a program. An empty list says that the old service kept them and there was none of these. Never make one up.'},
 has_file:{type:'boolean',description:'True when a file came with it. A mail without words but with a file is kept.'},
 follows:{type:'string',minLength:1,maxLength:200,description:'The closed ticket this one continues, when the old service says so.'},
 no_more_mail:{type:'boolean',description:'True when the customer asks, in any language, not to be written to again.'},
 states:{type:'array',maxItems:20,items:object({status:{enum:['open','pending','on_hold','solved','closed']},at:moment('When, with the UTC offset.')}),description:'What the old service’s people set the ticket to after this message and before the next one. pending: waiting for the customer. Leave out what the old service did by itself and what a merge did. It decides the solved notice, the reminders and where a later message goes.'},
},['id','conversation','at','customer','would'])

const parsed=(value:string,argument:string)=>{
 const at=Date.parse(value)
 if(!Number.isFinite(at))throw invalidArgument(argument,'a real date and time with its UTC offset','2026-03-08T09:30:00+01:00')
 return at
}
type Given=Omit<GivenEvent,'at'|'old'|'states'>&{at:string;old?:{text?:string;did?:string;at?:string}|null;states?:{status:string;at:string}[]}
function events(given:Given[]):GivenEvent[]{
 return given.map((item,index)=>{
  const path=`events[${index}]`,at=parsed(item.at,path+'.at'),answered=item.old?.at===undefined?null:parsed(item.old.at,path+'.old.at')
  if(answered!==null&&answered<at)throw invalidArgument(path+'.old.at','the moment of the answer to this message, not before the message itself')
  if(item.old&&!item.old.text?.trim()&&!item.old.did?.trim())throw invalidArgument(path+'.old','the words that were sent as text, or what was done without writing as did. null when nobody answered')
  const states=item.states?.map(({status,at:when},step)=>({status,at:parsed(when,`${path}.states[${step}].at`)}))
  if(states?.some(state=>state.at<at))throw invalidArgument(path+'.states','only what the ticket was set to after this message')
  if(item.would==='reply'&&!item.reply?.trim())throw invalidArgument(path+'.reply','required with would "reply": the exact words to the customer')
  if(item.would==='act'&&!item.action?.trim())throw invalidArgument(path+'.action','required with would "act": what you would do')
  return {...item,at,...(item.old===undefined?{}:{old:item.old&&{text:item.old.text??'',did:item.old.did??'',at:answered}}),...(states?{states}:{})} as GivenEvent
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
  const verdicts=(args.verdicts??[]) as (Judgement&{message_id:string})[],given=events((args.events??[]) as Given[]),brought=redacted(given)
  const rules=await filingRules(env,actor.projectId),filings=fileEvents(given,rules,Math.min(endAt,ctx.now()))
  const [replay,pairs,permission]=await Promise.all([replayCases(env,actor.projectId,actor.id,period,verdicts),givenCases(env,actor.projectId,period,brought,filings),replyPermission(env,ctx)])
  if(!replay.cases)throw invalidArgument('to',`an earlier day. This period holds ${replay.recorded} messages you recorded, and one dry run takes ${mostRecorded}`)
  const tickets=new Map(replay.cases.map(item=>[item.key,item.conversation_id!]))
  if(new Set(verdicts.map(item=>item.message_id)).size<verdicts.length||verdicts.some(item=>!tickets.has(item.message_id)))
   throw invalidArgument('verdicts','each message_id once, and only messages of this period that you recorded with happytohelp.switch_on.propose')
  const cases=[...replay.cases,...pairs].sort((a,b)=>b.at-a.at)
  return {actor,period,cases,brought,filings:[...filings.values()],verdicts:redacted(verdicts.map(item=>({...item,conversation_id:tickets.get(item.message_id)!}))),
   report:report(cases,replay.notRecorded,{from,to,timezone,now:ctx.now(),rules,live:{replies:permission.state,mail:emailMode(env)!=='unavailable'}})}
 }
 // A pair is found on the page by its own key. The ticket stands beside it, so erasing the customer finds this answer.
 const link=(url:string)=>(item:Case)=>`${url}${item.conversation_id?`&ticket=${encodeURIComponent(item.conversation_id)}`:''}#case-${encodeURIComponent(item.key)}`
 return [{
  name:dryRunTool,scope:writeScope,title:'Compare a past period with what the old service really did',readOnly:false,classes:['standard','sensitive'],clauses:['CONVERSATION-001','IDENTITY-001','REPORTS-001'],
  description:'For an owner who still runs another support service: what HappyToHelp would have done with its customer messages, pair by pair beside what was really sent. '
   +'First record your answers. For messages already here, for example through an import, use happytohelp.switch_on.read with message_id and then happytohelp.switch_on.propose, before you look at the real answer. Then compare the two and give your judgement of each under verdicts. Messages that are not here go under events with your own answer in each. Give every message customers sent in the period, also a thank-you, an automatic reply and what the old service filed as spam, because each one can move the next. The answer says under messages where HappyToHelp puts each one, what it would show to nobody and which mails leave by themselves. '
   +'The reply permission in force today says which answers would go out by themselves. Nothing is sent, no ticket, draft, queue or notification changes and no report counts it. The run is kept for the owner at url, with every pair. Needs both the conversations.read and conversations.draft grants.',
  inputSchema:object({from:day('First day, included, in the workspace time zone.'),to:day('First day left out, at most 366 days after from.'),
   verdicts:{type:'array',maxItems:mostRecorded,items:object({message_id:targetId,...judgement},['message_id']),description:'Your judgement of messages you recorded with propose. One without a judgement is listed as not compared.'},
   events:{type:'array',maxItems:mostRecorded,items:event,description:'Messages of the old service that are not in HappyToHelp. Only for this comparison: no ticket or customer is created.'}},['from','to']),
  outputSchema:object({basis:{enum:['replay','side_by_side'],description:'side_by_side when both really answered every message compared.'},period:object({from:{type:'string'},to:{type:'string'}}),ran_at:{type:'string'},cases:{type:'integer',description:'How many messages were judged, also those where nobody can tell. The measures count these unless they say otherwise.'},
   headline:{type:'string'},measures:{type:'array',maxItems:14,items:object({label:{type:'string'},old:{type:['string','integer','null']},new:{type:['string','integer','null']},better:{enum:['old','new','same',null]}})},
   examples:{type:'array',maxItems:12,description:'Those where the old service did better come first.',items:object({at:{type:'string'},title:{type:'string'},old:{type:['string','null']},new:{type:'string'},better:{enum:['old','new','same','unknown']},note:{type:'string'},url:{type:'string'}},['at','title','old','new','better'])},
   messages:{type:'array',maxItems:mostRecorded,description:'What HappyToHelp itself does with each of your events, by its live rules and today’s settings, with the old service’s people answering when they did. Judge with it: call once without judgements, read this, then judge.',items:object({id:{type:'string'},lands:{enum:Object.keys(lands),description:'joined: the ticket that the message in with opened. held: set aside for review, nobody is told. refused: not kept. cannot_tell: why says what it hangs on, and mail is what leaves when it opens a ticket.'},with:{type:'string'},mail:{type:'array',items:object({kind:{enum:Object.keys(automaticMail)},at:{type:'string'}}),description:'Mails that leave to the customer by themselves, beside any answer.'},team_warned_at:{type:'string',description:'When your team would first be warned that it waits too long.'},why:{type:'string'}},['id','lands','mail'])},
   not_compared:{type:'array',maxItems:16,items:{type:'string'}},url:{type:'string',description:'The page with every pair, for the owner.'}}),
  async classify(args,ctx){
   const result=await compare(args,ctx)
   prepared.set(args,result)
   return readClasses(examples(result.cases,()=>''))
  },
  async summary(args){return {items:['Compare a past period with what the old service really did',`From ${args.from} up to ${args.to}`]}},
  async run(args,ctx){
   const compared=prepared.get(args)
   if(!compared)throw new ToolRefusal('native_evidence_changed')
   const {actor,cases,brought,filings,verdicts,period,report:{live:_live,timezone:_timezone,looked_through:_all,...answer}}=compared
   const authority=await agentAuthority(env,actor,ctx,dryRunTool,'reports.view')
   if(!await saveRun(env,authority,{report:compared.report,verdicts,events:brought,filings,period}))throw new ToolRefusal('not_recorded')
   const url=ctx.origin+dryRunPath(actor.projectId,authority[nativeAgentAuthority].operationId)
   return {result:{...answer,examples:await readable(env,ctx,redacted(examples(cases,link(url)))),messages:messages(cases),url}}
  },
 }]
}
