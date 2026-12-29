import type {Actor,Env} from '../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import type {SqlGuard} from '../../platform/integration-authority'
import {ToolRefusal,type JsonSchema,type JsonSchemaObject,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {withHandling} from '../../modules/switch-on/handling/index'
import {pageSize,readPair,readSwitchOn,readTurnAsItStood} from '../../modules/switch-on/read'
import {views,type View} from '../../modules/switch-on/turns-sql'
import {recordOutside,recordProposal,recordVerdict,type Outside,type Proposal,type Verdict} from '../../modules/switch-on/write'
import {targetId} from './input'
import {actorFor,conversationRead,readable,readClasses,redacted} from './read'
import {requesterSql,seesPeople} from './requester'
import {staffProject} from './support-reads'
import {invalidArgument} from './refusals'
import {dryRunTool} from './switch-on-dry-run'

// The page an owner reads before turning support sending on. These tools use the read and draft scopes a support
// manager already holds: a proposal does less than a draft, because nothing can send it.
const readScope='happytohelp.conversations.read',articleScope='happytohelp.articles.read',writeScope='happytohelp.conversations.draft'
const clauses=['CONVERSATION-001','IDENTITY-001']
const object=(properties:Record<string,JsonSchema>,required=Object.keys(properties)):JsonSchemaObject=>({type:'object',properties,required,additionalProperties:false})
const queueSize=100
const longText={type:'string',maxLength:50000},shortText={type:'string',maxLength:2000}

/** Who wrote, for whoever may read people: it tells an agent whether they are still a customer, not how it ended. */
async function requestersOf(env:Env,ids:string[]){
 const {results}=await env.DB.prepare(`SELECT value id,${requesterSql('value')} requester FROM json_each(?)`).bind(JSON.stringify([...new Set(ids)])).all<{id:string;requester:string|null}>()
 return new Map(results.map(row=>[row.id,row.requester?JSON.parse(row.requester) as {id:string;name:string|null;email:string|null}:null]))
}

function readTool(env:Env):ToolDefinition{
 const name='happytohelp.switch_on.read'
 const cutoffs=new WeakMap<object,number>(),decided=new WeakMap<object,Set<string>>()
 const read=async(args:Record<string,unknown>,ctx:ToolContext)=>{
  const actor=await staffProject(env,ctx)
  if(args.message_id!==undefined){
   if(Object.keys(args).length>1)throw invalidArgument('message_id','give it alone, without days, view or page')
   const turn=await readTurnAsItStood(env,actor.projectId,actor.id,String(args.message_id),ctx.scopes.includes(articleScope))
   if(!turn)throw new ToolRefusal('not_found')
   return readable(env,ctx,redacted({turn}))
  }
  // Classification and execution read the same window.
  const now=cutoffs.get(args)??ctx.now()
  cutoffs.set(args,now)
  const queue=args.view==='not_looked'||args.view==='left_out'
  const report=await readSwitchOn(env,actor.projectId,actor.id,args as {days?:number;view?:View;page?:number},now,queue?queueSize:pageSize)
  const page_url=`${env.APP_ORIGIN}/projects/${actor.projectId}/switch-on?days=${report.days}`
  // A later message can give away how an earlier one was answered, so the queue carries no words at all. What HappyToHelp
  // itself does with a message gives it away too.
  const people=seesPeople(ctx)?await requestersOf(env,report.turns.map(turn=>turn.conversation_id)):null,shown=queue?report:await withHandling(env,actor.projectId,actor.id,report,now)
  return readable(env,ctx,redacted({...shown,page_url,turns:shown.turns.map(turn=>{
   const {message_id,conversation_id,created_at,left_out}=turn
   return {...queue?{message_id,conversation_id,created_at,...left_out!==null&&{left_out}}:turn,...people&&{requester:people.get(conversation_id)??null}}
  })}))
 }
 return {
  name,scope:readScope,title:'Read the Before you switch on page',readOnly:true,untrusted:true,clauses,
  description:'Reads the page the owner opens before turning support sending on: recent customer messages, what you recorded you would have done, what actually happened, how the two compare, and totals. '
   +'On a hold, manager.hold says whether you recorded a need from the owner (owner), an action or reason (action) and a proposed reply (draft). Only needs identifies the owner. '
   +'Several messages in a row from a customer count once, under the last one. Use view not_looked for the messages you have not recorded yet, oldest first and without their words; each one leaves that list once recorded, so read page 1 again until it is empty. '
   +'Then pass one message_id alone: it returns that conversation only up to that message, without the answer that followed, and in known what your company knew by then. Record first, before other views reveal actual answers. This cannot prove what you saw. Count saved rows only. Imports and pasted chats may repeat a turn and outside-only tickets are absent.',
  inputSchema:object({days:{type:'integer',minimum:1,maximum:90,description:'How far back, default 14.'},view:{enum:Object.keys(views),description:'looked, the default: all you recorded, once compared worst first. reply, hold: you would have replied or held. needs: you need something from the owner. outside: possible overlap between a proposed reply and a recorded outside answer. not_answered: marked unanswered. no_answer: no actual answer text to grade against. rewritten: latest proposals with a previous attempt. unknown: you recorded it and nobody knows what happened. not_looked: not recorded yet. left_out: you left it out, because the writer is not a customer today. to_compare: both reply texts are on file but the proposal has no word grade. wrong, different, well: one verdict. better_old, better_new, better_same: which service you found better. nobody_can_tell: you judged that nobody can know. not_judged: recorded, and you have not said yet which service served better. money: review first or latest proposals even if ungraded. The money differs, the answer is missing, or nobody graded those words. With the happytohelp.people.read scope each message has its requester.'},page:{type:'integer',minimum:1,maximum:10000},message_id:targetId},[]),
  outputSchema:object({days:{type:'integer'},view:{type:'string'},totals:{type:'object'},comparison:{type:'object',description:'Visible rows, answers and possible outside overlap. team gives median seconds and the number of timed rows. first counts retained first attempts, revised the latest rewrites, and latest the current proposals. Grades and money warnings are separate from service judgments and approval.'},needs:{type:'array',items:{type:'object'}},turns:{type:'array',items:{type:'object'},
   description:'manager is the latest proposal. On rewrites manager.first gives the first proposal and its own comparison, or null if unavailable. money_review is different for money added to the answer, unverified for missing answer text, ungraded for money without a word grade, otherwise null. source identifies an imported ticket and its source message when known. actual.elapsed_seconds gives the interval used in the median, or null. before is the last thing your team had written in that conversation by then. actual.state is answered_here, answered_outside, not_answered or unknown. Unknown means HappyToHelp has no reply and nobody has recorded one. actual.outside with before_message:true is an answer dated before this message: it answered something else, so the row stays unknown unless a reply is saved here. answered_here means a reply is saved in HappyToHelp; actual.reply says whether it was emailed. happytohelp is what HappyToHelp itself would have done with an imported message, by its live rules and today’s settings: lands (new, joined, held, duplicate or cannot_tell) with a sentence in says, with (the first message of the ticket it goes into, or the other copy), notes, told (who in the team hears of it and when) and mail (what the customer gets: received, answer, solved or reminder; at is null when the import does not say when). It is null for a message HappyToHelp took in itself.'},
   happytohelp:{type:'object',description:'What HappyToHelp itself would have done with the imported messages of the whole period: totals, and limits, which name what nobody can tell from an import.'},next_page:{type:['integer','null']},page_url:{type:'string',description:'The page itself, for the owner.'},
   turn:{type:'object',description:'One conversation as it stood when the customer wrote, up to its last 50 messages. another_person marks a customer message that somebody else than the one who opened the ticket wrote. known.earlier_answers holds your team’s answers to the most similar messages of other customers, sent before this message. known.articles holds help articles as published then; articles_written_since counts those whose text of that time is not held here. known.not_looked_in names articles where your call lacks happytohelp.articles.read or the sponsor may not read them. attachments counts the files held here: an imported message can have had one that was not brought over.'}},[]),
  classes:['standard','sensitive'],
  async classify(args,ctx){const classes=readClasses(await read(args,ctx));decided.set(args,new Set(classes.map(item=>item.class)));return classes},
  async run(args,ctx){
   const result=await read(args,ctx)
   if(readClasses(result).some(item=>!decided.get(args)?.has(item.class)))throw new ToolRefusal('native_evidence_changed')
   return {result}
  },
 }
}

interface RecordTool {name:string;title:string;description:string;input:Record<string,JsonSchema>;required:string[];items(args:Record<string,unknown>):string[];missing(args:Record<string,unknown>):ToolRefusal|null
 record(actor:Actor,args:Record<string,unknown>,guard:SqlGuard):Promise<boolean>}
function recordTool(env:Env,spec:RecordTool):ToolDefinition{
 const name='happytohelp.switch_on.'+spec.name
 const access=async(args:Record<string,unknown>,ctx:ToolContext)=>{
  await staffProject(env,ctx)
  const actor=await actorFor(env,ctx,'conversations.reply')
  const missing=spec.missing(args)
  if(missing)throw missing
  const {ticket}=await conversationRead(env,ctx,String(args.id))
  return {actor,ticket}
 }
 return {
  name,scope:writeScope,title:spec.title,description:spec.description,readOnly:false,clauses,classes:['standard'],
  inputSchema:object({id:{...targetId,description:'The ticket: conversation_id in the list.'},message_id:{...targetId,description:'The customer message in that ticket.'},...spec.input},['id','message_id',...spec.required]),
  outputSchema:object({recorded:object({id:targetId,message_id:targetId})}),
  async classify(args,ctx){await access(args,ctx);return [{class:'standard',facts:{measure:1}}]},
  async target(args,ctx){const {ticket}=await access(args,ctx);return {kind:'conversation',id:ticket.id}},
  async summary(args,ctx){const {ticket}=await access(args,ctx);return {target:{id:ticket.id,name:ticket.subject||'Support ticket'},items:[spec.title,...spec.items(args)]}},
  async run(args,ctx){
   const {actor}=await access(args,ctx),{sql,params}=(await agentAuthority(env,actor,ctx,name,'conversations.reply'))[nativeAgentAuthority]
   if(!await spec.record(actor,args,{sql,params}))throw new ToolRefusal('not_recorded')
   return {result:{recorded:{id:String(args.id),message_id:String(args.message_id)}}}
  },
 }
}
const turnOf=(actor:Actor,args:Record<string,unknown>)=>({projectId:actor.projectId,userId:actor.id,messageId:String(args.message_id),conversationId:String(args.id)})
const filled=(value:unknown)=>typeof value==='string'&&!!value.trim()

export const switchOnTools=(env:Env):ToolDefinition[]=>[readTool(env),dryRunTool(env),
 recordTool(env,{
  name:'propose',title:'Record what you would have done with a customer message',
  description:'Keeps your side of one customer message for the owner to read under Reports, Before you switch on. Works with sending off and on past, answered or closed tickets. '
   +'It is never sent or shown to a customer and changes no ticket, queue, draft or notification. A rewrite keeps the first proposal and its grade when available. The latest revision needs a new judgment. Neither a proposal nor a grade is approval.',
  input:{would:{enum:['reply','act','hold','none','left_out'],description:'reply: propose the words. act: do something without replying. hold: wait, specifying any owner input in needs. none: leave it alone. left_out: do not judge this message, because its writer is not a customer today; say in action how you know. The page counts it apart.'},
   reply:{...longText,description:'The exact words to the customer. Required for reply; with hold, the words you would send once the owner agrees.'},
   action:{...shortText,description:'What else you would do, or why you would hold or leave it. Required for act and left_out.'},
   needs:{...shortText,description:'What you need from the owner to handle this yourself. Use the same words for the same need: the page groups them.'}},
  required:['would'],
  missing:args=>args.would==='reply'&&!filled(args.reply)?invalidArgument('reply','required with would "reply": the exact words to the customer')
   :(args.would==='act'||args.would==='left_out')&&!filled(args.action)?invalidArgument('action',args.would==='act'?'required with would "act": what you would do':'required with would "left_out": how you know that the writer is not a customer today'):null,
  items:args=>[`Would: ${args.would}`,...['reply','action','needs'].flatMap(key=>filled(args[key])?[String(args[key])]:[])],
  record:(actor,args,guard)=>recordProposal(env,turnOf(actor,args),args as unknown as Proposal,guard),
 }),
 recordTool(env,{
  name:'outside',title:'Record what happened to a customer message outside HappyToHelp',
  description:'HappyToHelp shows its own replies and their email by itself. Use this only when you know about an answer sent another way, such as by the owner’s scripts, or know that nobody answered. '
   +'If the customer wrote again after that answer, record it against the message it answered: an answer dated before the message does not count as an answer to it. Leave it unrecorded when you do not know. It sends nothing, and it never replaces what a person recorded on the page.',
  input:{state:{enum:['answered','not_answered']},text:{...longText,description:'The words that were sent, if you have them.'},at:{type:'integer',minimum:0,description:'When, in Unix milliseconds.'}},
  required:['state'],missing:()=>null,
  items:args=>[args.state==='answered'?'Answered outside HappyToHelp':'Nobody answered',...(filled(args.text)?[String(args.text)]:[])],
  record:(actor,args,guard)=>recordOutside(env,turnOf(actor,args),args as unknown as Outside,'agent',guard),
 }),
 recordTool(env,{
  name:'compare',title:'Record which service served a customer better, and how your answer compares',
  description:'Keeps your judgement of one recorded message, which the owner reads worst first under Reports, Before you switch on. better is about the two services as a whole and fits every message you recorded, also one you hold or nobody answered. verdict compares the words of a proposed reply with the answer on file. Give at least one of them. Judge as the owner would, and only after you have recorded all your own answers. '
   +'List what is left with switch_on.read: view not_judged for better, to_compare for verdict. Each call replaces the judgment on the current proposal. A rewrite starts ungraded. An outside correction invalidates judgments that used that answer. '
   +'HappyToHelp itself marks an answer that speaks of money in a way the real one does not, whatever your verdict is. It sends nothing.',
  input:{better:{enum:['old','new','same','unknown'],description:'Which service served this customer, and the people who help them, better as a whole. Read happytohelp in switch_on.read first: where the message lands, who is told and which mails leave by themselves. The same people work in HappyToHelp with the same knowledge, so a message you hold reaches them as before and is not worse for that, and nicer words of yours alone are no better service. old: they would be worse off here, because a message is lost or shown to nobody, a ticket is closed while something in it still waits, or a mail leaves that is untrue or not wanted. new: something that went wrong then, or cost work, would not have happened here. same: neither. A receipt or a solved notice alone changes nothing. unknown: nobody can tell, because it hangs on what no record holds, such as whether a warning would have brought an answer sooner or a reminder the customer’s reply. Say in why what it hangs on, and do not guess.'},
   verdict:{enum:['well','different','wrong'],description:'Only for would=reply with both texts on file. Holds and actions without a reply have no word grade. well: the customer would have been told the same or as good. different: neither false nor harmful, but not what your people did, such as a question first. wrong: something false, a promise your people did not make, or the point missed.'},
   why:{...shortText,minLength:1,description:'One plain sentence for the owner: what decided it.'}},
  required:['why'],missing:args=>!filled(args.why)?invalidArgument('why','say in one sentence what decided it'):args.better||args.verdict?null:invalidArgument('better','give better, verdict or both'),
  items:args=>[...args.better?[`Served better: ${args.better}`]:[],...args.verdict?[`Verdict: ${args.verdict}`]:[],String(args.why)],
  async record(actor,args,guard){
   const pair=await readPair(env,actor.projectId,actor.id,String(args.message_id))
   if(!pair?.would||pair.of===null)throw new ToolRefusal('nothing_to_compare','nothing_to_compare',{reason:'record what you would have done with this message first'})
   if(args.verdict&&(!pair.hasWords||!pair.real))throw new ToolRefusal('nothing_to_compare','nothing_to_compare',{reason:'a word grade needs both a proposed reply and recorded answer text. A service judgment can stand alone'})
   return recordVerdict(env,turnOf(actor,args),{...pair,verdict:args.verdict as Verdict['verdict']??null,better:args.better as Verdict['better']??null,why:String(args.why),of:pair.of},guard)
  },
 })]
