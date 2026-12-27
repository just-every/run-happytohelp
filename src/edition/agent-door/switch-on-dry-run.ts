import type {Env} from '../../platform/env'
import {ToolRefusal,type JsonSchema,type JsonSchemaObject,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {duration} from '../../modules/switch-on/duration'
import {handlingTotals,readHandling,turnIds} from '../../modules/switch-on/handling/index'
import {holdMeasures,holdWords} from '../../modules/switch-on/holds'
import {readSwitchOn} from '../../modules/switch-on/read'
import {readSwitchedOn} from '../../modules/switch-on/switched-on'
import {readClasses,readable,redacted} from './read'
import {ruleForMentions} from './money-rule'
import {replyPermission} from './reply-permission'
import {staffProject} from './support-reads'

// The Before you switch on page in one answer, for a report that sets an old service beside HappyToHelp. It works nothing out that the
// page does not show, and keeps nothing.
const object=(properties:Record<string,JsonSchema>):JsonSchemaObject=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const day=86400000,most=12
// Where the old service did better comes first, then what nobody can tell, then what is only different, then the rest.
const order=['better_old','wrong','nobody_can_tell','different','better_new','better_same','well'] as const
const better={well:'same',different:null,wrong:'old'} as const
const happened={answered_here:'Answered by the team',answered_outside:'Answered in another place',not_answered:'Nobody answered',unknown:'No answer is known here'} as const
const sides={reply:'Would have replied',act:'Would have done something without replying',none:'Would have left it alone'} as const
const today:Record<string,string>={
 allowed:'',allowed_with_review:'A person looks at each reply after it has gone out.',
 first_reply_asks:'The first reply waits for the owner. The count of replies that go out without a yes is for the time after it.',
 each_reply_asks:'The company\'s policy asks for a yes on every reply today, so none goes out without one.',
}
const plural=(count:number,one:string,many=`${one}s`)=>`${count} ${count===1?one:many}`

export function dryRunTool(env:Env):ToolDefinition{
 const cutoffs=new WeakMap<object,number>(),decided=new WeakMap<object,Set<string>>()
 async function compare(args:Record<string,unknown>,ctx:ToolContext){
  const actor=await staffProject(env,ctx),now=cutoffs.get(args)??ctx.now(),days=Number(args.days??14)
  cutoffs.set(args,now)
  const page=(view:typeof order[number])=>readSwitchOn(env,actor.projectId,actor.id,{days,view},now,most)
  const [permission,rule,...pages]=await Promise.all([replyPermission(env,ctx),ruleForMentions(env,ctx,'known'),...order.map(page)])
  const totals=pages[0]!.totals,[on,handling,ids]=await Promise.all([readSwitchedOn(env,actor.projectId,actor.id,permission.state,!!rule,days,now),readHandling(env,actor.projectId,actor.id,days,now),turnIds(env,actor.projectId,actor.id,days,now)]),itself=handlingTotals(ids,handling)
  const url=`${env.APP_ORIGIN}/projects/${actor.projectId}/switch-on?days=${days}`,compared=totals.well+totals.different+totals.wrong,looked=totals.looked_at
  const left=totals.turns-looked-totals.left_out,open=totals.to_compare+totals.no_answer
  const {better_old:older,better_new:newer,better_same:same,nobody_can_tell:open_ended}=totals,judged=older+newer+same+open_ended
  const measures=looked?[
   ...judged?[
    {label:`Served the customer better, of ${judged} judged`,old:String(older),new:String(newer),better:older>newer?'old' as const:newer>older?'new' as const:'same' as const},
    {label:`Served the customer as well as each other, of ${judged} judged`,old:String(same),new:String(same),better:'same' as const},
    {label:`Nobody can tell who served better, of ${judged} judged`,old:String(open_ended),new:String(open_ended),better:null}]:[],
   {label:'Has an answer, from the old service or written by the manager',old:String(totals.here+totals.outside),new:String(on.by_itself+on.waits),better:null},
   {label:'Replies that go out without a yes',old:null,new:String(on.by_itself),better:null},
   {label:'Answers that wait, including held drafts',old:null,new:String(on.waits),better:null},
   {label:'Holds without a proposed reply',old:null,new:String(on.hold_without_draft),better:null},
   ...totals.hold?holdMeasures(on).map(([label,value])=>({label,old:null,new:String(value),better:null})):[],
   ...compared?[
    {label:`As good as the old answer, of ${compared}`,old:null,new:String(totals.well),better:null},
    {label:`Different from the old answer, of ${compared}`,old:null,new:String(totals.different),better:null},
    {label:`Wrong beside the old answer, of ${compared}`,old:null,new:String(totals.wrong),better:totals.wrong?'old' as const:null},
    {label:'Say something about money that the old answer did not',old:null,new:String(totals.money),better:null}]:[],
   ...on.team?[{label:'Typical time to the answer',old:duration(on.team.seconds),new:null,better:null}]:[],
   ...itself.messages?[
    {label:'Set aside by HappyToHelp, in no ticket',old:null,new:String(itself.held),better:null},
    {label:'Taken by HappyToHelp as a second copy',old:null,new:String(itself.copies),better:null},
    {label:'Put into another open ticket of the same customer',old:null,new:String(itself.together),better:null},
    {label:'Solved with that other matter before it was done',old:null,new:String(itself.solved_early),better:null},
    {label:'The team is warned that the customer waits too long',old:null,new:String(itself.late),better:null},
    {label:'Mails HappyToHelp sends customers by itself',old:null,new:String(itself.mails),better:null}]:[],
  ]:[]
  // Which case it was stands on the page. No customer's words leave it here.
  const found=new Map(pages.flatMap(({view,turns})=>turns.map(turn=>[turn.message_id,{view,turn}] as const)).reverse()),shown=pages.flatMap(({turns})=>turns.map(turn=>turn.message_id))
  const examples=[...new Set(shown)].slice(0,most).map(id=>{
   const {view,turn}=found.get(id)!,{verdict,better:served,why}=turn.compared!,at=new Date(turn.created_at).toISOString()
   return {at,title:`Customer message of ${at.slice(0,16).replace('T',' ')} (UTC)`,old:happened[turn.actual.state as keyof typeof happened],new:turn.manager!.hold?holdWords(turn.manager!.hold):sides[turn.manager!.would as keyof typeof sides],
    better:served==='unknown'?null:served as 'old'|'new'|'same'|null??better[verdict as keyof typeof better],note:`${served==='unknown'?'Nobody can tell: ':''}${why}`.slice(0,500),url:`${url}&view=${view}#turn-${encodeURIComponent(turn.message_id)}`}
  })
  const wording=`${compared} of your manager’s answers could be compared with the old one: ${totals.well} as good, ${totals.different} different and ${totals.wrong} wrong.`
  return redacted({basis:'replay' as const,period:{from:new Date(now-days*day).toISOString(),to:new Date(now).toISOString()},ran_at:new Date(now).toISOString(),cases:looked,
   headline:!looked?'Nothing is recorded for this period yet.':judged?`Of ${plural(looked,'customer message')} looked at, the old service served ${older} better, for ${open_ended} nobody can tell, HappyToHelp would have served ${newer} better, and both serve ${same} as well as each other.${looked>judged?` ${looked-judged} are not judged yet.`:''}${itself.messages?' Mail the old service had set aside as spam is not among them.':''}${compared?` By the words alone, ${wording}`:''}`
    :!compared?`Of ${plural(totals.turns,'customer message')}, ${looked} were looked at and none is compared yet.`
    :`Of ${plural(looked,'customer message')} looked at, ${compared} could be compared with the old answer: ${totals.well} as good, ${totals.different} different and ${totals.wrong} wrong.`,
   measures,examples,
   not_compared:[left?`${plural(left,'customer message was','customer messages were')} not looked at.`:'',
    totals.left_out?`${plural(totals.left_out,'message')} from people who are not customers today ${totals.left_out===1?'was':'were'} left out.`:'',
    looked&&open?`${plural(open,'answer has','answers have')} no verdict: ${totals.no_answer} because HappyToHelp has no old answer, ${totals.to_compare} because nobody has compared ${totals.to_compare===1?'it':'them'} yet.`:'',
    on.money_asked?`${plural(on.money_asked,'reply that goes','replies that go')} out without a yes ${on.money_asked===1?'speaks':'speak'} of money. HappyToHelp would ask the manager to look at ${on.money_asked===1?'it':'each'} once more, and one that it says decides about money waits.`:'',
    looked?today[permission.state]??'The company\'s policy does not let the manager send replies today, so none goes out.':'',
    looked&&!on.mail?'Outbound email is off in HappyToHelp now, so nothing would reach a customer by email today.':'',
    looked&&!judged?'Nobody has said yet which service served these customers better as a whole. The verdicts are about the words of the answers alone.':'',
    compared||judged?`The manager judged its own answers${totals.rewritten?`, and wrote ${totals.rewritten} of them again after the first try`:''}. What a customer would have written back to another answer cannot be shown.`:'',
    ...handling.limits,
   ].filter(Boolean),url})
 }
 return {
  name:'happytohelp.switch_on.dry_run',scope:'happytohelp.conversations.read',title:'Sum up what would have happened with HappyToHelp switched on',readOnly:true,untrusted:true,classes:['standard','sensitive'],clauses:['CONVERSATION-001','IDENTITY-001'],
  description:'For an owner who still runs another support service: the Before you switch on page as one comparison of the old service with HappyToHelp. It reads the answers and verdicts you recorded with happytohelp.switch_on.propose and happytohelp.switch_on.compare, and counts which replies would go out without a yes under the policy in force and which would wait. For holds it counts owner needs, other recorded reasons and proposed replies separately. For imported messages it also counts what HappyToHelp itself would have done: set aside, joined, solved, warned about and mailed. '
   +'Record and compare first. It sends nothing, saves nothing and changes no ticket. No customer\'s words are in the answer: note is your own sentence, and url opens the pair on the page.',
  inputSchema:{...object({days:{enum:[7,14,30,90],description:'How far back, default 14. The page offers the same periods.'}}),required:[]},
  outputSchema:object({basis:{enum:['replay']},period:object({from:{type:'string'},to:{type:'string'}}),ran_at:{type:'string'},cases:{type:'integer',description:'How many customer messages you looked at.'},headline:{type:'string'},
   measures:{type:'array',maxItems:24,items:object({label:{type:'string'},old:{type:['string','null']},new:{type:['string','null']},better:{enum:['old','new','same',null]}})},
   examples:{type:'array',maxItems:most,description:'Where you found the old service better or your answer wrong comes first, then what nobody can tell, then the different ones. better is your judgement of the two services as a whole, or what your verdict on the words says where you gave no other. It is null where nobody can tell, which note then says, and for an answer that is only different.',items:object({at:{type:'string'},title:{type:'string'},old:{type:['string','null']},new:{type:['string','null']},better:{enum:['old','new','same',null]},note:{type:'string'},url:{type:'string'}})},
   not_compared:{type:'array',maxItems:17,description:'What this cannot show.',items:{type:'string'}},url:{type:'string',description:'The page with every pair, for the owner.'}}),
  async classify(args,ctx){const classes=readClasses(await compare(args,ctx));decided.set(args,new Set(classes.map(item=>item.class)));return classes},
  async run(args,ctx){
   const result=await compare(args,ctx)
   if(readClasses(result).some(item=>!decided.get(args)?.has(item.class)))throw new ToolRefusal('native_evidence_changed')
   return {result:await readable(env,ctx,result)}
  },
 }
}
