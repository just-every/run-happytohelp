import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {asksOnly} from '../../platform/business-ask'
import {amounts} from '../../modules/conversations/money/amounts'
import {plain} from '../../modules/conversations/money/text'
import {readMoney} from '../../modules/conversations/money/judge'
import {auditStatement} from '../../modules/audit/record'
import {saveSettings} from '../../modules/management/settings-save'
import type {AgentDoorOptions,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {error,json} from '../../vendor/agent-base/modules/agent-door/errors'
import {policyState} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {readLimits} from '../../vendor/agent-base/modules/business-access/limits'
import {effectOwner} from './effect-owner'
import {provesPerson} from './people'

export const MONEY_CHOICE='/agents/api/reply-money'
export const PRICE_CHOICE='/agents/api/reply-prices'
export const RULE_CHOICE='/agents/api/reply-rule'
interface Choice {authority:string;version:string;allow:boolean;prices:string[];rules:string[]}

/** A separate owner decision. Never derive it from a payment rule, a policy refresh or a standing yes.
 * A Business and the local owner must agree who owns this installation. */
export async function replySetting(env:Env,rt:Runtime){
 const {trust,origin}=rt.options,ask=asksOnly(env)
 const [state,limits,row]=await Promise.all([policyState(rt),ask?readLimits(env.DB):null,
  env.DB.prepare(`SELECT b.project_id project,b.owner_user_id owner,json_extract(p.settings_json,'$.reply_money') choice
   FROM h2h_business_project b JOIN memberships m ON m.project_id=b.project_id AND m.user_id=b.owner_user_id AND m.role='owner'
   LEFT JOIN project_settings p ON p.project_id=b.project_id WHERE b.singleton=1`).first<{project:string;owner:string;choice:string|null}>()])
 if(!row||env.RER_DEMO==='1')return null
 const linked=trust&&state.business?await effectOwner(env,state.business,trust.installationId):null
 if(trust&&(!linked||linked.nativeOwner!==row.owner||linked.project!==row.project||state.effectAdoption&&linked.owner!==state.effectAdoption.owner))return null
 const authority=await hashToken(JSON.stringify([origin,row.project,row.owner,trust?.issuer,trust?.installationId,state.business,linked?.owner,ask?.mode,ask?.since,limits?.business]))
 const saved:Choice|null=row.choice?JSON.parse(row.choice):null
 const choice:Choice=saved?.authority===authority?saved:{authority,version:'',allow:false,prices:[],rules:[]}
 // A page or a call in flight cannot use an earlier choice, even after Allow → Ask first → Allow.
 const revision=await hashToken(JSON.stringify([authority,saved?.version,state.revision,state.seq,limits?.revision,limits?.document]))
 return {owner:row.owner,project:row.project,prior:saved?.version??null,state,limits,choice,revision,linked}
}

export function priceLine(line:string){
 const named=amounts(plain(line))
 return named.length>0&&!readMoney(line,undefined,named).gives
}

export async function chooseReplyMoney(env:Env,options:AgentDoorOptions,request:Request,path:string){
 if(request.method!=='POST')return error('method_not_allowed',405)
 if(request.headers.get('Origin')!==options.origin)return error('origin_refused',403)
 const person=await options.people.session(request)
 if(!person?.active||person.role!=='owner'||!await provesPerson(env,request))return error('forbidden',403)
 const rt={options,tools:options.tools,now:Date.now} as Runtime,current=await replySetting(env,rt)
 if(!current||current.owner!==person.id)return error('forbidden',403)
 const body=await request.json().catch(()=>null) as {yes?:unknown;revision?:unknown}|null
 if(body?.revision!==current.revision)return error('revision_conflict',409)
 const {project,choice,state,linked}=current,next={...choice,version:crypto.randomUUID()},yes=body.yes
 if(typeof yes!=='string')return error('invalid_arguments')
 if(path===MONEY_CHOICE){
  if(yes!=='allow'&&yes!=='ask')return error('invalid_arguments')
  next.allow=yes==='allow'
 }else if(path===PRICE_CHOICE){
  if(yes.length>2000)return error('invalid_arguments')
  next.prices=[...new Set(yes.split(/\r?\n/).map(line=>line.trim()).filter(Boolean))]
  if(!next.prices.every(priceLine))return error('invalid_arguments')
 }else{
  const found=await env.DB.prepare("SELECT content FROM outside_rules WHERE project_id=? AND source='owner' AND id=?").bind(project,yes).first<{content:string}>()
  if(!found||found.content.length<3||found.content.length>300||!priceLine(found.content))return error('revision_conflict',409)
  next.rules=choice.rules.includes(yes)?choice.rules.filter(id=>id!==yes):[...choice.rules,yes]
 }
 const guard={sql:`EXISTS(SELECT 1 FROM h2h_business_project b JOIN memberships m ON m.project_id=b.project_id AND m.user_id=b.owner_user_id
  WHERE b.singleton=1 AND b.project_id=? AND b.owner_user_id=? AND m.role='owner')
  AND json_extract(coalesce((SELECT settings_json FROM project_settings WHERE project_id=?),'{}'),'$.reply_money.version') IS ?
  AND (SELECT ${linked?"json_extract(envelope,'$.seq')":"CASE WHEN local_document IS NOT NULL THEN local_revision END"} FROM agent_door_state WHERE id=1) IS ?
  ${linked?' AND '+linked.guard.sql:''}`,params:[project,person.id,project,current.prior,linked?state.seq:state.revision,...(linked?.guard.values??[])]}
 try{await saveSettings(env,project,{reply_money:next},(_old,_value,when)=>[
  auditStatement(env.DB,{projectId:project,category:'approval',action:'agent.reply_money_changed',actor:{type:'user',id:person.id},source:'dashboard',
   detail:{allow:next.allow,prices:next.prices.length,rules:next.rules,version:next.version}},Date.now(),when)],guard)}catch(cause){
  if(cause instanceof HTTPException&&cause.status===409)return error('revision_conflict',409)
  throw cause
 }
 return json({allowed:next.allow,version:next.version})
}
