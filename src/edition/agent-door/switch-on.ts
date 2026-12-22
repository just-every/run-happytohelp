import type {Actor,Env} from '../../platform/env'
import {agentAuthority,nativeAgentAuthority} from '../../platform/agent-authority'
import type {SqlGuard} from '../../platform/integration-authority'
import {ToolRefusal,type JsonSchema,type JsonSchemaObject,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {readSwitchOn,readTurnAsItStood} from '../../modules/switch-on/read'
import {views,type View} from '../../modules/switch-on/turns-sql'
import {recordOutside,recordProposal,type Outside,type Proposal} from '../../modules/switch-on/write'
import {targetId} from './input'
import {actorFor,conversationRead,readable,readClasses,redacted} from './read'
import {staffProject} from './support-reads'
import {invalidArgument} from './refusals'

// The page an owner reads before turning support sending on. These tools use the read and draft scopes a support
// manager already holds: a proposal does less than a draft, because nothing can send it.
const readScope='happytohelp.conversations.read',writeScope='happytohelp.conversations.draft'
const clauses=['CONVERSATION-001','IDENTITY-001']
const object=(properties:Record<string,JsonSchema>,required=Object.keys(properties)):JsonSchemaObject=>({type:'object',properties,required,additionalProperties:false})
const longText={type:'string',maxLength:50000},shortText={type:'string',maxLength:2000}

function readTool(env:Env):ToolDefinition{
 const name='happytohelp.switch_on.read'
 const cutoffs=new WeakMap<object,number>(),decided=new WeakMap<object,Set<string>>()
 const read=async(args:Record<string,unknown>,ctx:ToolContext)=>{
  const actor=await staffProject(env,ctx)
  if(args.message_id!==undefined){
   if(Object.keys(args).length>1)throw invalidArgument('message_id','give it alone, without days, view or page')
   const turn=await readTurnAsItStood(env,actor.projectId,actor.id,String(args.message_id))
   if(!turn)throw new ToolRefusal('not_found')
   return readable(env,ctx,redacted({turn}))
  }
  // Classification and execution read the same window.
  const now=cutoffs.get(args)??ctx.now()
  cutoffs.set(args,now)
  const report=await readSwitchOn(env,actor.projectId,actor.id,args as {days?:number;view?:View;page?:number},now)
  return readable(env,ctx,redacted(report.view==='not_looked'?{...report,turns:report.turns.map(({actual:_actual,...turn})=>turn)}:report))
 }
 return {
  name,scope:readScope,title:'Read the Before you switch on page',readOnly:true,untrusted:true,clauses,
  description:'Reads the page the owner opens before turning support sending on: recent customer messages, what you recorded you would have done, what actually happened, and totals. '
   +'Several messages in a row from a customer count once, under the last one. Use view not_looked to list the messages you have not recorded yet; each one leaves that list once recorded, so read page 1 again until it is empty. Pass one message_id alone to read that conversation only up to that message, without the answer that followed, so your proposal is your own.',
  inputSchema:object({days:{type:'integer',minimum:1,maximum:90,description:'How far back, default 14.'},view:{enum:Object.keys(views),description:'looked, the default: all you recorded. reply, hold: you would have replied or held. needs: you need something from the owner. outside: you would have replied and it was answered another way. unknown: you recorded it and nobody knows what happened. not_looked: not recorded yet.'},page:{type:'integer',minimum:1,maximum:10000},message_id:targetId},[]),
  outputSchema:object({days:{type:'integer'},view:{type:'string'},totals:{type:'object'},needs:{type:'array',items:{type:'object'}},turns:{type:'array',items:{type:'object'},
   description:'actual.state is answered_here, answered_outside, not_answered or unknown. Unknown means HappyToHelp has no reply and nobody has recorded one. answered_here means a reply is saved in HappyToHelp; actual.reply says whether it was emailed.'},next_page:{type:['integer','null']},
   turn:{type:'object',description:'One conversation as it stood when the customer wrote, up to its last 50 messages.'}},[]),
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

export const switchOnTools=(env:Env):ToolDefinition[]=>[readTool(env),
 recordTool(env,{
  name:'propose',title:'Record what you would have done with a customer message',
  description:'Keeps your side of one customer message for the owner to read under Reports, Before you switch on. Works with sending off and on past, answered or closed tickets. '
   +'It is never sent or shown to a customer and changes no ticket, queue, draft or notification. Recording the same message again replaces it.',
  input:{would:{enum:['reply','act','hold','none'],description:'reply: send the reply. act: do something without replying. hold: wait for the owner. none: leave it alone.'},
   reply:{...longText,description:'The exact words to the customer. Required for reply; with hold, the words you would send once the owner agrees.'},
   action:{...shortText,description:'What else you would do, or why you would hold or leave it. Required for act.'},
   needs:{...shortText,description:'What you need from the owner to handle this yourself. Use the same words for the same need: the page groups them.'}},
  required:['would'],
  missing:args=>args.would==='reply'&&!filled(args.reply)?invalidArgument('reply','required with would "reply": the exact words to the customer')
   :args.would==='act'&&!filled(args.action)?invalidArgument('action','required with would "act": what you would do'):null,
  items:args=>[`Would: ${args.would}`,...['reply','action','needs'].flatMap(key=>filled(args[key])?[String(args[key])]:[])],
  record:(actor,args,guard)=>recordProposal(env,turnOf(actor,args),args as unknown as Proposal,guard),
 }),
 recordTool(env,{
  name:'outside',title:'Record what happened to a customer message outside HappyToHelp',
  description:'HappyToHelp shows its own replies and their email by itself. Use this only when you know about an answer sent another way, such as by the owner’s scripts, or know that nobody answered. '
   +'If the customer wrote again after that answer, record it against the message it answered. Leave it unrecorded when you do not know. It sends nothing, and it never replaces what a person recorded on the page.',
  input:{state:{enum:['answered','not_answered']},text:{...longText,description:'The words that were sent, if you have them.'},at:{type:'integer',minimum:0,description:'When, in Unix milliseconds.'}},
  required:['state'],missing:()=>null,
  items:args=>[args.state==='answered'?'Answered outside HappyToHelp':'Nobody answered',...(filled(args.text)?[String(args.text)]:[])],
  record:(actor,args,guard)=>recordOutside(env,turnOf(actor,args),args as unknown as Outside,'agent',guard),
 })]
