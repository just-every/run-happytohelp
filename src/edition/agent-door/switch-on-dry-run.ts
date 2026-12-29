import type {Env} from '../../platform/env'
import {ToolRefusal,type JsonSchema,type JsonSchemaObject,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {duration} from '../../modules/switch-on/duration'
import {handlingTotals,readHandling} from '../../modules/switch-on/handling/index'
import {holdMeasures,holdWords} from '../../modules/switch-on/holds'
import {firstProposal,moneyReview} from '../../modules/switch-on/comparison'
import {readComparison} from '../../modules/switch-on/read'
import {applyPolicy} from '../../modules/switch-on/switched-on'
import {readClasses,readable,redacted} from './read'
import {ruleForMentions} from './money-rule'
import {replyPermission} from './reply-permission'
import {staffProject} from './support-reads'

// The Before you switch on page in one answer, for a report that sets an old service beside HappyToHelp. It works nothing out that the
// page does not show, and keeps nothing.
const object=(properties:Record<string,JsonSchema>):JsonSchemaObject=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const day=86400000,most=12
// Where the old service did better comes first, then what nobody can tell, then what is only different, then the rest.
const order=['better_old','wrong','nobody_can_tell','money','different','better_new','better_same','well'] as const
// Older readers use better for either kind of grade. Always identify its basis
// and give the actual service judgment separately, including when it is absent.
const wording={well:'same',different:null,wrong:'old'} as const
const happened={answered_here:'Reply saved here',answered_outside:'Outside answer recorded',not_answered:'Nobody answered',unknown:'No answer is known here'} as const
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
  const [permission,rule,report,handling]=await Promise.all([replyPermission(env,ctx),ruleForMentions(env,ctx,'known'),
   readComparison(env,actor.projectId,actor.id,days,now,'replay'),readHandling(env,actor.projectId,actor.id,days,now)])
  const {totals,rows,comparison}=report,{first,revised,latest,team}=comparison
  const on=await applyPolicy(env,actor.projectId,permission.state,!!rule,rows,comparison),itself=handlingTotals(rows.map(row=>row.message_id),handling)
  const url=`${env.APP_ORIGIN}/projects/${actor.projectId}/switch-on?days=${days}`,compared=latest.graded,looked=totals.looked_at
  const left=totals.turns-looked-totals.left_out,open=totals.to_compare+totals.no_answer
  const {better_old:older,better_new:newer,better_same:same,nobody_can_tell:open_ended}=totals,judged=older+newer+same+open_ended
  const measures=looked?[
   ...judged?[
    {label:`Served the customer better, of ${judged} judged`,old:String(older),new:String(newer),better:older>newer?'old' as const:newer>older?'new' as const:null},
    {label:`Served the customer as well as each other, of ${judged} judged`,old:String(same),new:String(same),better:same?'same' as const:null},
    {label:`Nobody can tell who served better, of ${judged} judged`,old:String(open_ended),new:String(open_ended),better:null}]:[],
   {label:'Has an answer recorded or proposed, including held drafts (rows)',old:String(comparison.answered),new:String(on.by_itself+on.waits),better:null},
   {label:'Replies that go out without a yes',old:null,new:String(on.by_itself),better:null},
   {label:'Answers that wait, including held drafts',old:null,new:String(on.waits),better:null},
   {label:'Holds without a proposed reply',old:null,new:String(on.hold_without_draft),better:null},
   ...totals.hold?holdMeasures(on).map(([label,value])=>({label,old:null,new:String(value),better:null})):[],
   {label:'Possible overlap with an outside answer (rows)',old:null,new:String(comparison.overlap),better:null},
   {label:'Latest replies held by a money rule',old:null,new:String(on.money),better:null},
   ...compared?[
    {label:`As good as the old answer, of ${compared} latest grades`,old:null,new:String(totals.well),better:null},
    {label:`Different from the old answer, of ${compared} latest grades`,old:null,new:String(totals.different),better:null},
    {label:`Wrong beside the old answer, of ${compared} latest grades`,old:null,new:String(totals.wrong),better:null}]:[],
   {label:'Check money in first or latest proposals (rows)',old:null,new:String(comparison.money_review),better:null},
   {label:team?`Median from customer turn to recorded reply over ${plural(team.answers,'timed row')}`:'No reply times available',old:team?duration(team.seconds):null,new:null,better:null},
   ...itself.messages?[
    {label:'Set aside by HappyToHelp, in no ticket',old:null,new:String(itself.held),better:null},
    {label:'Taken by HappyToHelp as a second copy',old:null,new:String(itself.copies),better:null},
    {label:'Put into another open ticket of the same customer',old:null,new:String(itself.together),better:null},
    {label:'Solved with that other matter before it was done',old:null,new:String(itself.solved_early),better:null},
    {label:'The team is warned that the customer waits too long',old:null,new:String(itself.late),better:null},
    {label:'Mails HappyToHelp sends customers by itself',old:null,new:String(itself.mails),better:null}]:[],
  ]:[]
  // Rank one snapshot, so a correction cannot combine the old and new sets
  // of examples. Only the owner's link identifies the row. No transcript here.
  const flagged=new Set(report.flagged)
  const ranked=rows.flatMap(row=>{
   const view=order.find(key=>key==='money'?flagged.has(row.message_id):key==='nobody_can_tell'?row.better==='unknown'
    :key===row.verdict||key==='better_'+row.better)
   return view?[{row,view}]:[]
  }).sort((a,b)=>order.indexOf(a.view)-order.indexOf(b.view))
  const examples=ranked.slice(0,most).map(({row,view})=>{
   const {verdict,better:service,verdict_why:why}=row,at=new Date(row.created_at).toISOString(),original=firstProposal(row)
   const state=row.reply_id?'answered_here':row.outside==='answered'?'answered_outside':row.outside==='not_answered'?'not_answered':'unknown'
   const basis=service?'service':verdict?'words':'ungraded'
   return {at,title:`Customer row from ${at.slice(0,16).replace('T',' ')} (UTC) · ${row.rewritten?'revised · ':''}${basis}`,
    old:happened[state],new:row.would==='hold'?holdWords({owner:!!row.hold_owner,action:!!row.hold_action,draft:!!row.hold_draft}):sides[row.would as keyof typeof sides],
    basis,service,verdict,rewritten:!!row.rewritten,money_review:moneyReview(row,row.real,row.verdict),
    first:original?{would:original.would,verdict:original.compared?.verdict??null,service:original.compared?.better??null,money_review:original.money_review}:null,
    better:service==='unknown'?null:service??(verdict?wording[verdict]:null),
    note:`${service==='unknown'?'Nobody can tell: ':''}${why??'Check the money in this proposal. No grade is recorded.'}`.slice(0,500),
    url:`${url}&view=${view}#turn-${encodeURIComponent(row.message_id)}`}
  })
  const grades=(part:typeof latest)=>part.graded?`${part.well} of ${part.graded} as good, ${part.different} different and ${part.wrong} wrong`:'no word grades'
  const headline=[`The manager reviewed ${looked} of ${totals.turns} saved rows.`,
   judged?`Of ${judged} service judgments, the old service served ${older} better, for ${open_ended} nobody can tell, HappyToHelp would have served ${newer} better, and both serve ${same} as well as each other.`:'',
   totals.not_judged?`${plural(totals.not_judged,'row')} still awaiting a service judgment.`:'',
   looked?`Latest proposals · ${grades(latest)}.`:'',
   revised.recorded?`First attempts on file · ${grades(first)}. Latest revisions only · ${grades(revised)}. A rewrite may follow a look at the answer.`:'',
   comparison.money_review?`Check money on ${plural(comparison.money_review,'row')}, including ${plural(latest.ungraded_money,'ungraded latest proposal')}.`:'',
   itself.messages?'Mail the old service had set aside as spam is not among them.':''].filter(Boolean).join(' ')
  return redacted({basis:'replay' as const,period:{from:new Date(now-days*day).toISOString(),to:new Date(now).toISOString()},ran_at:new Date(now).toISOString(),cases:looked,
   headline,comparison,measures,examples,
   not_compared:[comparison.scope,
    left?`${plural(left,'row was','rows were')} not looked at.`:'',
    totals.left_out?`${plural(totals.left_out,'row')} left out because the writer is no longer a customer.`:'',
    open?`${plural(open,'row has','rows have')} no word grade. Missing answer text on ${totals.no_answer}. Awaiting comparison on ${totals.to_compare}.`:'',
    comparison.unknown?`No outcome on file for ${plural(comparison.unknown,'reviewed row')}. Check the original ticket.`:'',
    comparison.not_answered?`${plural(comparison.not_answered,'row marked unanswered','rows marked unanswered')} may need follow-up.`:'',
    comparison.missing_first?`The first proposal is unavailable for ${plural(comparison.missing_first,'rewrite')}.`:'',
    comparison.missing_time?`${plural(comparison.missing_time,'answered row')} excluded from the median for missing or inconsistent times.`:'',
    looked?comparison.clock:'',
    on.money_asked?`${plural(on.money_asked,'reply that goes','replies that go')} out without a yes ${on.money_asked===1?'speaks':'speak'} of money. HappyToHelp would ask the manager to look at ${on.money_asked===1?'it':'each'} once more, and one that it says decides about money waits.`:'',
    looked?today[permission.state]??'The company\'s policy does not let the manager send replies today, so none goes out.':'',
    looked&&!on.mail?'Outbound email is off in HappyToHelp now, so nothing would reach a customer by email today.':'',
    looked&&!judged?'Nobody has said yet which service served these customers better as a whole. The verdicts are about the words of the answers alone.':'',
    looked?'The manager grades its own work. The records cannot prove it worked blind. Neither a grade nor a hold is approval to send.':'',
    ...handling.limits,
   ].filter(Boolean),url})
 }
 return {
  name:'happytohelp.switch_on.dry_run',scope:'happytohelp.conversations.read',title:'Sum up what would have happened with HappyToHelp switched on',readOnly:true,untrusted:true,classes:['standard','sensitive'],clauses:['CONVERSATION-001','IDENTITY-001'],
  description:'For an owner who still runs another support service: the Before you switch on page as one comparison of the old service with HappyToHelp. It reads the answers and verdicts you recorded with happytohelp.switch_on.propose and happytohelp.switch_on.compare, and counts which replies would go out without a yes under the policy in force and which would wait. For holds it counts owner needs, other recorded reasons and proposed replies separately. For imported messages it also counts what HappyToHelp itself would have done: set aside, joined, solved, warned about and mailed. '
   +'Count saved rows, including possible copies. Report first and revised evidence separately, with ungraded money for human review. It sends nothing, saves nothing and changes no ticket. No customer\'s words are in the answer: note is your own sentence, and url opens the pair on the page.',
  inputSchema:{...object({days:{enum:[7,14,30,90],description:'How far back, default 14. The page offers the same periods.'}}),required:[]},
  outputSchema:object({basis:{enum:['replay']},period:object({from:{type:'string'},to:{type:'string'}}),ran_at:{type:'string'},cases:{type:'integer',description:'How many saved rows you looked at, including possible copies.'},comparison:{type:'object',description:'Row coverage, outside overlap, median and sample size, missing evidence, current service judgments and separate word grades for first, revised and latest proposals. Approval rules apply to the latest proposals only.'},headline:{type:'string'},
   measures:{type:'array',maxItems:26,items:object({label:{type:'string'},old:{type:['string','null']},new:{type:['string','null']},better:{enum:['old','new','same',null]}})},
   examples:{type:'array',maxItems:most,description:'Use service for whole-service judgments and verdict for words. basis identifies which the compatibility field better describes. When rewritten, first is null if the original is unavailable.',items:object({at:{type:'string'},title:{type:'string'},old:{type:['string','null']},new:{type:['string','null']},basis:{enum:['service','words','ungraded']},service:{enum:['old','new','same','unknown',null]},verdict:{enum:['well','different','wrong',null]},rewritten:{type:'boolean'},first:{type:['object','null']},money_review:{enum:['different','unverified','ungraded',null]},better:{enum:['old','new','same',null]},note:{type:'string'},url:{type:'string'}})},
   not_compared:{type:'array',maxItems:26,description:'What this cannot show.',items:{type:'string'}},url:{type:'string',description:'The page with every pair, for the owner.'}}),
  async classify(args,ctx){const classes=readClasses(await compare(args,ctx));decided.set(args,new Set(classes.map(item=>item.class)));return classes},
  async run(args,ctx){
   const result=await compare(args,ctx)
   if(readClasses(result).some(item=>!decided.get(args)?.has(item.class)))throw new ToolRefusal('native_evidence_changed')
   return {result:await readable(env,ctx,result)}
  },
 }
}
