import {businessDue} from './calendars-time'
import type {WorkflowCalendar} from './calendars'
import type {SlaPolicy} from './sla-policy'
import {advanceSla,applySlaEvent,newSlaState,type SlaEvent,type SlaState} from './sla-clocks'

/** A warning may have been issued before a pause or a later breach. Record
 * the first instant it was earned, using the saved business-time intervals. */
export function replayHistory(created:number,events:SlaEvent[],policy:SlaPolicy,calendar:WorkflowCalendar,at:number){
 const state=newSlaState(created),warnings=new Map<number,number>()
 function observe(until:number){
  if(state.pause_reason||!state.waiting)return
  const clock=state.clocks.find(c=>c.metric==='next_response'&&c.completed_at===null)
  if(!clock||warnings.has(clock.cycle))return
  const remaining=clock.target_ms-clock.spent_ms-policy.approaching_minutes*60000
  if(remaining>until-state.cursor_at)return
  const warning=businessDue(calendar,state.cursor_at,remaining)
  if(warning<=until)warnings.set(clock.cycle,warning)
 }
 for(const event of events){
  observe(event.at)
  applySlaEvent(state,policy,calendar,event)
 }
 observe(at)
 advanceSla(state,policy,calendar,at)
 return {state,warnings}
}

// A response spanning both a staff reopen and the next customer message
// becomes two cycles. Only a receipt earned by the customer belongs on the
// second one. Other receipts stay with the instant completion for audit.
type Split={cycle:number;approaching?:number;breach?:number|null;unattended?:number|null}
export function responseLinks(old:SlaState,state:SlaState,policy:SlaPolicy,warnings:Map<number,number>){
 const waits=(s:SlaState)=>s.clocks.filter(c=>c.metric===(policy.next_response_minutes===null?'unattended':'next_response'))
 const current=waits(state),moves:Record<number,number>={},finished:Record<number,number>={},splits:Record<number,Split>={}
 let index=0
 for(const prior of waits(old)){
  while(index<current.length&&current[index].started_at!==prior.started_at)index++
  const clock=current[index++]
  if(!clock)throw new Error('SLA history no longer matches the saved response starts')
  if(clock.cycle!==prior.cycle)moves[prior.cycle]=clock.cycle
  if(clock.completed_at!==clock.started_at||prior.completed_at===prior.started_at)continue
  finished[prior.cycle]=clock.completed_at
  const customer=current[index]
  if(!customer||customer.completed_at!==prior.completed_at)continue
  const cycle=customer.cycle
  splits[prior.cycle]={cycle,approaching:warnings.get(cycle),
   breach:customer.metric==='next_response'?customer.breached_at:null,
   unattended:state.clocks.find(c=>c.cycle===cycle&&c.metric==='unattended')?.breached_at}
 }
 return {moves,finished,splits,separated:index<current.length}
}
