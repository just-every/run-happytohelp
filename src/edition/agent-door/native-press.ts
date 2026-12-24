import {admitYes} from '../../vendor/agent-base/modules/agent-door/approval-execution'
import {admitEffect,type ApprovalRecord} from '../../vendor/agent-base/modules/agent-door/approvals'
import {error,json,ToolRefusal} from '../../vendor/agent-base/modules/agent-door/errors'
import {eventsTool} from '../../vendor/agent-base/modules/agent-door/events'
import {keepUnused} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {matchingRefs} from '../../vendor/agent-base/modules/agent-door/people'
import {registry} from '../../vendor/agent-base/modules/agent-door/registry'
import {standingYes} from '../../vendor/agent-base/modules/agent-door/standing'
import type {AgentDoorOptions,PolicyState,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {ownerPressGuard} from '../../platform/agent-authority'
import type {Env} from '../../platform/env'
import {reviewPress,type PressReview} from './press-review'
import {combine,reservePress} from './press-authority'
import {givenYes} from './given-yes'
import {BATCH_HEADER,pressResult,sameRequest,verifyPress,type OwnerPress} from './native-press-wire'
import {publicationGuard} from './publication'
import {decideOwner} from './owner-decision'
import {outcome} from './press-state'
import {markDeclined} from './answer-kinds'

async function actual(rt:Runtime,c:OwnerPress,review:PressReview,won=false){
 const row=await rt.options.db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(c.approval).first<ApprovalRecord>()
 if(!row||JSON.parse(row.saved).decision_id!==c.decision)return pressResult(c,'uncertain')
 const given=await givenYes(rt,review.record.saved)
 return pressResult(c,outcome(row,won),given?.granted_by_approval===row.id)
}

async function answer(env:Env,rt:Runtime,c:OwnerPress,lease:string,state:PolicyState,unused:boolean){
 if(rt.now()>=c.exp*1000)return pressResult(c,'expired')
 const review=await reviewPress(env,rt,c,false)
 if(!review){
  // A local decline can win during the read. Query only a terminal decision, under the
  // same owner and policy checks. A missed comparison can never reopen admission.
  const final=await reviewPress(env,rt,c,false,true)
  return final&&sameRequest(c,final.projection)?actual(rt,c,final):pressResult(c,'blocked')
 }
 const {projection,record,person,row}=review,{saved}=record
 if(!sameRequest(c,projection))return pressResult(c,'changed')
 if(row.state!=='pending')return actual(rt,c,review)
 if(!unused)return pressResult(c,'blocked')
 if(rt.now()>=Date.parse(saved.expires_at))return pressResult(c,'expired')
 if(!('offer' in review)||!review.offer)return pressResult(c,'changed')
 const {gate,write,until,tool,press,given}=review.offer
 if(press.version!==c.version||c.standing!==projection.standing||c.exp*1000>Date.parse(projection.act_by)||
    state.seq!==projection.decided_under?.sequence)return pressResult(c,'changed')
 const refs=await matchingRefs(rt,person,saved.principal.person.id,saved.approvers)
 if(!refs.length||refs.length!==saved.approvers.length)return pressResult(c,'blocked')
 const clock={sql:"unixepoch()<? AND julianday('now')<julianday(?)",params:[c.exp,saved.expires_at]}
 const mark=combine(gate,clock,{sql:`EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND decision_lock=?
  AND decision_until>(julianday('now')-2440587.5)*86400000)`,params:[lease]})
 const guard={sql:mark.sql,values:mark.params}
 if(c.answer==='no'){
  const decided=await decideOwner(rt,{row,saved,person,marks:[],guard,note:c.note})
  if(decided&&saved.args.kind_id)await markDeclined(env,row.id)
  return actual(rt,c,review,!!decided)
 }
 // The policy still lets the kind stand beside a yes already given. This one covers these words alone and writes none.
 const shown=c.standing||given?'standing':'once'
 const marked=await admitEffect(rt,row,saved,person,state,shown)
 if(marked instanceof Response||marked.yes!==shown)return pressResult(c,'changed')
 const standing=given?null:await standingYes(rt,saved,person,state)
 if(!!standing!==c.standing||standing&&standing.kind.surface!==saved.standing?.surface)return pressResult(c,'changed')
 const marks=refs.map(ref=>({ref,person:person.id,name:person.name,at:new Date(rt.now()).toISOString(),run:lease,...until?{until}:{}}))
 const commit=combine(write,clock,{sql:`EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=? AND state='executing'
  AND version=? AND saved=? AND result IS NULL)`,params:[row.id,row.version+1,row.saved]})
 const execution={...rt,tools:rt.tools.map(t=>t.name!==tool.name?t:{...tool,run(args,ctx){
  const guarded=Object.freeze({...ctx,[tool.name==='happytohelp.articles.publish'?publicationGuard:ownerPressGuard]:commit})
  return tool.run(args,guarded)
 }})} satisfies Runtime
 const decided=await decideOwner(execution,{row,saved,person,marks,guard,yes:{lease,marked,standing}})
 return actual(rt,c,review,!!decided)
}

/** His yes was not used and the request may wait on. A changed offer needs no mark: he answers one he has not read. */
async function stillWaits(rt:Runtime,c:OwnerPress,code?:string){
 const row=c.answer==='yes'&&await rt.options.db.prepare("SELECT id,version FROM agent_door_approvals WHERE id=? AND state='pending' AND json_extract(saved,'$.decision_id')=?")
  .bind(c.approval,c.decision).first<{id:string;version:number}>()
 if(row)await keepUnused(rt,row,code)
}

export async function nativePress(env:Env,options:AgentDoorOptions,request:Request,mode:'read'|'press'){
 const rt:Runtime={options,tools:registry(options),now:options.now??Date.now}
 rt.tools.push(eventsTool(rt))
 if(mode==='read'){
  const c=await verifyPress(rt,request,'read')
  if(!c)return error('native_approval_read_unauthenticated',401)
  try{
   const view=await reviewPress(env,rt,c,request.headers.get('Rer-Business-Today')==='v1',false,request.headers.get(BATCH_HEADER)==='v1')
   if(!view||rt.now()>=c.exp*1000)return error('native_approval_unavailable',404)
   const offer='offer' in view?view.offer:undefined
   return json({...view.projection,jti:c.jti,...offer?{press:offer.press}:{},...offer?.prior?{batch:offer.prior}:{}})
  }catch(cause){return error('native_approval_unavailable',cause instanceof ToolRefusal?404:503)}
 }
 const c=await verifyPress(rt,request,'press')
 if(!c)return error('native_approval_press_unauthenticated',401)
 const unused=await reservePress(rt,c)
 try{
  const result=await admitYes(rt,(lease,state)=>answer(env,rt,c,lease,state,unused)),{code,status}=await result.clone().json() as {code?:string;status?:string}
  if(unused&&(!result.ok||status==='blocked'||status==='expired'))await stillWaits(rt,c,code)
  return result.ok?result:pressResult(c,'blocked')
 }catch(cause){
  if(unused)await stillWaits(rt,c).catch(()=>undefined)
  return pressResult(c,cause instanceof ToolRefusal?'blocked':'uncertain')
 }
}
