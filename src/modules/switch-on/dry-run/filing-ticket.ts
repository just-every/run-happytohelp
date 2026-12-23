import {asksForNoMoreMail} from '../../customers/asks-no-mail'
import type {CustomerEvent} from '../../integrations/triggers/templates'
import {evaluateConditions} from '../../workflows/conditions'
import {customerNoticeKind} from '../../workflows/notify-template'
import {timeDue} from '../../workflows/rule-time'
import {desiredSlaAlerts} from '../../workflows/sla-alerts'
import {advanceSla,applySlaEvent,newSlaState,slaNextCheck,type SlaState} from '../../workflows/sla-clocks'
import {policyMatches,type SlaPolicy} from '../../workflows/sla-policy'
import type {WorkflowCalendar} from '../../workflows/calendars'
import type {GivenEvent} from './cases'
import {noticeKey,type FilingRules} from './filing-rules'
import type {AutomaticMail,Lands,Note} from './filing-words'

/** What HappyToHelp itself would have done with one message of the old service. `with` is the first message of the ticket it joins. */
export interface Filing {id:string;lands:Lands;with?:string;notes:Note[];mail:{kind:AutomaticMail;at:number}[];
 /** When the team would first have been warned that this message waits too long. */
 warned_at?:number}
/** Rules and promised times read the ticket's own channel. A ticket that mail opened carries the same one as a chat. */
const liveChannel='widget'
export type Status='new'|'open'|'pending'|'on_hold'|'solved'|'closed'

/** One ticket of the replay, kept in memory only. Time passes through `until`, which runs the published time rules
 * and the promised times with the functions the live clock uses. */
export class ReplayTicket{
 status:Status='new'
 readonly people:Set<string>
 updated:number;answered:number|null=null
 /** Mail that may come from a program silences every notice of its ticket. */
 machine=false;noMoreMail=false
 private changed:number;private solvedAt:number|null=null;private lastCustomer:number
 private received=false;private toldSolved=false;private latest='';private last:Filing
 private ran=new Set<string>()
 private waiting=new Map<string,{event:GivenEvent;filing:Filing}>()
 private sla:{policy:SlaPolicy;calendar:WorkflowCalendar;state:SlaState}|null=null
 constructor(private rules:FilingRules,readonly first:GivenEvent,readonly channel:string,readonly from:string|null,filing:Filing){
  this.people=new Set(from?[from]:[])
  this.updated=this.changed=this.lastCustomer=first.at;this.last=filing
  const policy=rules.policies.find(item=>policyMatches(item,{project_id:rules.projectId,channel:liveChannel,priority:'normal',fields:{}},{})),calendar=policy&&rules.calendars.get(policy.calendar_id)
  if(policy&&calendar){this.sla={policy,calendar,state:newSlaState(first.at)};this.clock(first.at,'created',{status_category:'new'})}
 }
 get open(){return this.status!=='solved'&&this.status!=='closed'}
 private clock(at:number,kind:string,after:Record<string,unknown>={}){
  if(this.sla)applySlaEvent(this.sla.state,this.sla.policy,this.sla.calendar,{id:0,at,kind,after_json:JSON.stringify(after),before_json:null})
 }
 private mail(kind:AutomaticMail,at:number){this.last.mail.push({kind,at})}
 private notice(event:CustomerEvent){
  return this.rules.notices.has(noticeKey(event,this.channel))&&!this.machine&&!this.noMoreMail&&(this.channel==='email'||!!this.from)
   &&!asksForNoMoreMail(this.latest)&&!asksForNoMoreMail(this.first.title)
 }
 customer(event:GivenEvent,words:string,filing:Filing){
  this.last=filing;this.latest=words;this.updated=this.lastCustomer=event.at;this.ran.clear()
  this.waiting.set(event.id,{event,filing})
  if(this.status!=='new'&&this.status!=='open'){this.status='open';this.changed=event.at;this.solvedAt=null}
  this.clock(event.at,'customer_reply')
  if(!this.received&&this.notice('request_received'))this.mail('received',event.at)
  this.received=true
 }
 answer(event:GivenEvent,at:number){
  this.updated=this.answered=at;this.settle(event)
  if(this.status==='new'){this.status='open';this.changed=at}
  this.clock(at,'operator_reply')
 }
 private settle(event:GivenEvent){for(const [id,item] of this.waiting)if(item.event.conversation===event.conversation)this.waiting.delete(id)}
 set(status:Status,at:number,by?:GivenEvent){
  if(by)this.settle(by)
  if(this.status===status||this.status==='closed')return
  const before=this.open
  this.status=status;this.changed=this.updated=at;this.ran.clear()
  this.clock(at,'changed',{status_category:status})
  if(!before||this.open){if(this.open)this.solvedAt=null;return}
  this.solvedAt=at
  if(!this.toldSolved&&this.notice('ticket_solved')){this.toldSolved=true;this.mail('solved',at)}
  // Another message in this ticket, dealt with only later, is closed with it.
  for(const {event,filing} of this.waiting.values())if(later(event,at)&&!filing.notes.includes('solved_early'))filing.notes.push('solved_early')
 }
 /** Lets the time pass up to a moment. */
 until(at:number){
  for(let turn=0;turn<40;turn++){
   const next=this.rules.timed.flatMap(rule=>{const due=this.due(rule);return due!==null&&due<=at?[{rule,due}]:[]}).sort((a,b)=>a.due-b.due||a.rule.definition.position-b.rule.definition.position)[0]
   if(!next)break
   this.warn(next.due)
   this.ran.add(next.rule.id)
   for(const action of next.rule.definition.actions){
    if(action.type==='notify'&&customerNoticeKind(action.kind)&&!this.machine&&!this.noMoreMail)this.mail('reminder',next.due)
    const category=action.type==='status'&&(this.rules.categories.get(action.status_id)??action.status_id)
    if(category)this.set(category as Status,next.due)
   }
  }
  this.warn(at)
 }
 private due({id,definition}:FilingRules['timed'][number]){
  if(this.ran.has(id)||this.status==='closed')return null
  const snapshot={subject:this.first.title??'',status_id:this.status,status_category:this.status,channel:liveChannel}
  if(!evaluateConditions(snapshot,definition.conditions).matched)return null
  const time=definition.time!,anchor:Record<string,number|null>={created_at:this.first.at,updated_at:this.updated,status_changed_at:this.changed,last_customer_reply_at:this.lastCustomer,last_operator_reply_at:this.answered,
   pending_at:this.status==='pending'?this.changed:null,on_hold_at:this.status==='on_hold'?this.changed:null,solved_at:this.status==='solved'?this.solvedAt:null}
  const from=anchor[time.field]??null,calendar=time.calendar_id?this.rules.calendars.get(time.calendar_id):undefined
  return from===null||time.calendar_id&&!calendar?null:Math.max(timeDue(time,from,calendar),this.changed)
 }
 private warn(to:number){
  if(!this.sla)return
  const {policy,calendar,state}=this.sla
  for(let turn=0;turn<12;turn++){
   const next=slaNextCheck(state,policy,calendar)
   // Whoever acts in the same moment comes first.
   if(next===null||next>=to)break
   advanceSla(state,policy,calendar,next)
   const late=desiredSlaAlerts({project_id:'',id:''},policy,state,next).some(alert=>alert.resolved_at===null&&alert.metric!=='resolution')
   if(late&&!this.machine)for(const {filing} of this.waiting.values())filing.warned_at??=next
  }
  advanceSla(state,policy,calendar,to)
 }
}
/** Whether the old service dealt with this message only after a moment. */
const later=(event:GivenEvent,at:number)=>[event.old?.at,...(event.states??[]).map(state=>state.at)].some(moment=>typeof moment==='number'&&moment>at)
