import {unansweredTurns} from '../../conversations/unanswered'
import {asksForNoMoreMail} from '../../customers/asks-no-mail'
import type {CustomerEvent} from '../../integrations/triggers/templates'
import type {WorkflowCalendar} from '../../workflows/calendars'
import {evaluateConditions} from '../../workflows/conditions'
import {customerNoticeKind} from '../../workflows/notify-template'
import {timeDue} from '../../workflows/rule-time'
import {desiredSlaAlerts} from '../../workflows/sla-alerts'
import {advanceSla,applySlaEvent,newSlaState,slaNextCheck,type SlaState} from '../../workflows/sla-clocks'
import {policyMatches,type SlaPolicy} from '../../workflows/sla-policy'
import {noticeKey,ticketChannel,type HandlingRules} from './rules'
import type {Handling,MailKind,ToldWhy} from './words'

export type Status='new'|'open'|'pending'|'on_hold'|'solved'|'closed'
type Timed=HandlingRules['timed'][number]
/** A customer's message in the replay, and the ticket of the old service it stood in. */
export interface Said {message_id:string;conversation_id:string;at:number;subject:string}

/** One ticket of the replay, kept in memory only. Time passes through `until`, which runs the published time rules and
 * the promised times with the functions the live clock uses. */
export class ReplayTicket{
 status:Status='new'
 readonly people:Set<string>
 /** The conversations of the old service that ended up here. */
 readonly from=new Set<string>()
 updated:number
 /** Mail that may come from a program silences every automatic mail to the customer, and so does a wish for none. */
 quiet=false
 /** Mail that may hold the customer's answer waits in Suspended: reminders pause. */
 answerHeld=false
 /** The last answer stands, and the import does not say how the team left the ticket. */
 unsure=false
 /** Who answered last, by name. The people of the old service are held to be the ones who answer here. */
 with:string|null=null
 private changed:number;private answered:number|null=null;private solvedAt:number|null=null;private lastCustomer:number
 private received=false;private toldSolved=false;private latest='';private last:Handling
 private ran=new Set<string>()
 private waiting=new Map<string,{said:Said;handling:Handling}>()
 /** The last message of each conversation of the old service that ended up here. */
 private matters=new Map<string,{id:string;handling:Handling}>()
 /** What was said since it was last solved. A `matter` came by mail that named no ticket. */
 private turns:{reply:boolean;matter:boolean}[]=[]
 private sla:{policy:SlaPolicy;calendar:WorkflowCalendar;state:SlaState}|null=null
 constructor(private rules:HandlingRules,readonly first:Said,readonly channel:'email'|'widget',readonly address:string|null,handling:Handling){
  this.people=new Set(address?[address]:[])
  this.updated=this.changed=this.lastCustomer=first.at;this.last=handling
  const policy=rules.policies.find(item=>policyMatches(item,{project_id:rules.projectId,channel:ticketChannel,priority:'normal',fields:{}},{})),calendar=policy&&rules.calendars.get(policy.calendar_id)
  if(policy&&calendar){this.sla={policy,calendar,state:newSlaState(first.at)};this.clock(first.at,'created',{status_category:'new'})}
 }
 get open(){return this.status!=='solved'&&this.status!=='closed'}
 private clock(at:number,kind:string,after:Record<string,unknown>={}){
  if(this.sla)applySlaEvent(this.sla.state,this.sla.policy,this.sla.calendar,{id:0,at,kind,after_json:JSON.stringify(after),before_json:null})
 }
 private mail(kind:MailKind,at:number|null,to=this.last){to.mail.push({kind,at})}
 private notice(event:CustomerEvent){
  return !!this.address&&this.rules.notices.has(noticeKey(event,this.channel))&&!this.quiet&&!asksForNoMoreMail(this.latest)&&!asksForNoMoreMail(this.first.subject)
 }
 /** Tells the team of a customer's message: whoever answered last, or whoever the published rules give a new ticket. */
 tell(why:ToldWhy,at:number,handling:Handling){
  const receivers=this.with?null:this.rules.receivers(this.first.subject)
  if(this.with)handling.told.push({why,at,who:[this.with]})
  else if(receivers){
   const {free,others,rule}=receivers
   handling.told.push({why,at,who:free,...free.length>1?{one_of:true as const}:{},or_else:others,...rule?{rule}:{}})
  }
 }
 customer(said:Said,words:string,handling:Handling,matter:boolean){
  this.turns.push({reply:false,matter});this.last=handling;this.latest=words;this.updated=this.lastCustomer=said.at;this.ran.clear();this.unsure=false
  this.from.add(said.conversation_id);this.waiting.set(said.message_id,{said,handling});this.matters.set(said.conversation_id,{id:said.message_id,handling})
  if(this.status!=='new'&&this.status!=='open'){this.status='open';this.changed=said.at;this.solvedAt=null}
  this.clock(said.at,'customer_reply')
  if(!this.received&&this.notice('request_received'))this.mail('received',said.at)
  this.received=true
  this.tell('new_message',said.at,handling)
 }
 answer(settles:(conversation:string)=>boolean,at:number,by:string|null,handling:Handling){
  this.mail('answer',at,handling);this.turns.push({reply:true,matter:false})
  this.updated=this.answered=at;this.with=by??this.with;this.answerHeld=false
  for(const [id,{said}] of this.waiting)if(settles(said.conversation_id))this.waiting.delete(id)
  if(this.status==='new'){this.status='open';this.changed=at}
  this.clock(at,'operator_reply')
 }
 /** The team was done with one conversation of the old service. Where another question on the ticket still waits, HappyToHelp
  * names it and solves nothing. */
 leave(conversation:string,status:Status,at:number,known:boolean,later:(conversation:string)=>boolean){
  const others=(status==='solved'||status==='closed')&&this.open&&unansweredTurns(this.turns).length?[...this.waiting.values()].filter(({said})=>said.conversation_id!==conversation):[]
  if(!others.length)return this.set(status,at,known,later)
  this.unsure=false
  for(const {handling} of others)if(!handling.notes.includes('asks_first'))handling.notes.push('asks_first')
 }
 /** `later`: whether the old service dealt with that conversation only after this moment. `known`: whether the import says when. */
 set(status:Status,at:number,known=true,later:(conversation:string)=>boolean=()=>false){
  this.unsure=false
  if(!known)for(const {handling} of this.waiting.values())for(const told of handling.told)if(told.why==='late'){told.times=1;told.if_open=true}
  if(this.status===status||this.status==='closed')return
  const before=this.open
  this.status=status;this.changed=this.updated=at;this.ran.clear()
  this.clock(at,'changed',{status_category:status})
  if(!before||this.open){if(this.open)this.solvedAt=null;return}
  this.solvedAt=at;this.turns=[]
  if(!this.toldSolved&&this.notice('ticket_solved')){this.toldSolved=true;this.mail('solved',known?at:null)}
  for(const {said,handling} of this.waiting.values())if(later(said.conversation_id)&&!handling.notes.includes('solved_early'))handling.notes.push('solved_early')
  for(const [conversation,{id,handling}] of this.matters)if(!this.waiting.has(id)&&later(conversation)&&!handling.notes.includes('solved_unfinished'))handling.notes.push('solved_unfinished')
 }
 private act({id,definition}:Timed,due:number){
  this.ran.add(id)
  for(const action of definition.actions){
   if(action.type==='notify'&&customerNoticeKind(action.kind)&&!this.quiet&&this.address)this.mail('reminder',due)
   const category=action.type==='status'&&(this.rules.categories.get(action.status_id)??action.status_id)
   // As in workflows/actions.ts: a rule never solves over a question that waits. The ticket goes back to the team.
   if(category)this.set((category==='solved'||category==='closed')&&this.open&&unansweredTurns(this.turns).length?'open':category as Status,due)
  }
 }
 /** Lets the time pass up to a moment. After the last one nobody asks the clock again. */
 until(at:number,last=false){
  for(let turn=0;turn<40;turn++){
   const next=this.rules.timed.flatMap(rule=>{const due=this.due(rule);return due!==null&&due<=at?[{rule,due}]:[]}).sort((a,b)=>a.due-b.due||a.rule.definition.position-b.rule.definition.position)[0]
   if(!next)break
   this.warn(next.due);this.act(next.rule,next.due)
  }
  this.warn(at,last)
 }
 private snapshot(status:Status){return {subject:this.first.subject,status_id:status,status_category:status,channel:ticketChannel}}
 private due(rule:Timed){
  const {id,definition}=rule
  if(this.ran.has(id)||this.status==='closed'||!evaluateConditions(this.snapshot(this.status),definition.conditions).matched)return null
  if(this.answerHeld&&this.status==='pending'&&definition.actions.some(action=>action.type==='status'||action.type==='notify'&&customerNoticeKind(action.kind)))return null
  const due=this.dueFrom(rule,{created_at:this.first.at,updated_at:this.updated,status_changed_at:this.changed,last_customer_reply_at:this.lastCustomer,last_operator_reply_at:this.answered,
   pending_at:this.status==='pending'?this.changed:null,on_hold_at:this.status==='on_hold'?this.changed:null,solved_at:this.status==='solved'?this.solvedAt:null})
  return due===null?null:Math.max(due,this.changed)
 }
 private dueFrom({definition}:Timed,anchors:Record<string,number|null>){
  const time=definition.time!,from=anchors[time.field]??null,calendar=time.calendar_id?this.rules.calendars.get(time.calendar_id):undefined
  return from===null||time.calendar_id&&!calendar?null:timeDue(time,from,calendar)
 }
 /** The reminder a rule sends if the team had set the ticket to wait for the customer with its last answer. */
 remindedIfWaiting(at:number){
  const from=this.answered
  if(from===null||!this.unsure||this.answerHeld||this.quiet||!this.address)return
  for(const rule of this.rules.timed){
   if(!rule.definition.actions.some(action=>action.type==='notify'&&customerNoticeKind(action.kind))||!evaluateConditions(this.snapshot('pending'),rule.definition.conditions).matched||evaluateConditions(this.snapshot(this.status),rule.definition.conditions).matched)continue
   const due=this.dueFrom(rule,{created_at:this.first.at,updated_at:from,status_changed_at:from,last_customer_reply_at:this.lastCustomer,last_operator_reply_at:from,pending_at:from})
   if(due!==null&&due>=from&&due<=at)this.last.mail.push({kind:'reminder',at:due,if_waiting:true})
  }
 }
 private warn(to:number,last=false){
  if(!this.sla||last&&!this.waiting.size)return
  const {policy,calendar,state}=this.sla,told=new Set<string>()
  for(let turn=0;turn<12;turn++){
   const next=slaNextCheck(state,policy,calendar)
   // Whoever acts in the same moment comes first.
   if(next===null||next>=to)break
   for(const alert of desiredSlaAlerts({project_id:'',id:''},policy,state,state.cursor_at))told.add(alert.id)
   advanceSla(state,policy,calendar,next)
   if(desiredSlaAlerts({project_id:'',id:''},policy,state,next).some(alert=>alert.resolved_at===null&&!told.has(alert.id)))for(const {handling} of this.waiting.values())this.late(handling,next,policy)
  }
  if(!last)advanceSla(state,policy,calendar,to)
 }
 private late(handling:Handling,at:number,policy:SlaPolicy){
  const first=handling.told.find(told=>told.why==='late')
  if(first){first.times!++;return}
  const backup=policy.backup_user_ids.flatMap(id=>this.rules.nameOf(id)??[]),free=this.with?[this.with]:this.rules.receivers(this.first.subject)?.free??[]
  // Whoever has the ticket and the policy's backups. Who has it is known only once somebody answered, or where one person alone can get it.
  handling.told.push({why:'late',at,times:1,who:[...new Set([...free.length===1?free:[],...backup])],...free.length===1?{}:{holder:true as const}})
 }
}
