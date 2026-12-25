import type {Env} from '../../platform/env'
import type {ApprovalRecord} from '../../vendor/agent-base/modules/agent-door/approvals'
import {readFirstAsk} from '../../vendor/agent-base/modules/agent-door/native-approval-first'
import {nativeApprovalRecord,type nativeProjection} from '../../vendor/agent-base/modules/agent-door/native-approval-record'
import {savedTool} from '../../vendor/agent-base/modules/agent-door/resource-tool'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {asksOwner} from './ask-owner'
import {replyToShown} from './external-tools'
import {policyRecord} from './marked-read'
import {wordsOf} from './owner-today'
import {askOf,soleOwner} from './today-request'
import {countBefore,givenYes,stillGiven} from './given-yes'
import {isAddress} from './address-yes'
import {isKind} from './answer-kind-names'
import {pressAuthority,combine} from './press-authority'
import {pressContent} from './press-content'
import {reviewedPress,type OwnerPress,type PriorOffer,type PrivatePull} from './native-press-wire'
import {reportedState} from './press-state'

/** Resolve both shapes of existing referral. A policy-only hold (including a read) has no standing
 * fingerprint, and is found by its creating audit. Never rebuild a call from the Business's words. */
export async function reviewPress(env:Env,rt:Runtime,c:PrivatePull|OwnerPress,describe:boolean,closedOnly=false,batch=false){
 const {business,manager,owner,approval,decision}=c
 const lookup={business,manager,owner,approval,decision,ownerAuthority:true,policyChange:true,describe}
 const record=await nativeApprovalRecord(rt,lookup)??await policyRecord(rt,lookup)
 if(!record||closedOnly&&record.state==='pending'||record.saved.evidence.effect||record.grant.installation!==c.sub)return null
 const {saved}=record
 const person=await soleOwner(rt,saved)
 if(!person||person.email.trim().toLowerCase()!==record.grant.email)return null
 // The shared companyHoldRead callback is typed as object. Our callback extends the same native projection.
 const live=await readFirstAsk(rt,record,lookup) as ReturnType<typeof nativeProjection>|null
 if(!live?.decided_under||live.native_owner!==person.id||live.sponsor!==person.id)return null
 const authority=await pressAuthority(env,record,live.decided_under.sequence,Date.parse(live.lease_expires_at))
 if(!authority)return null
 const row=await env.DB.prepare('SELECT * FROM agent_door_approvals WHERE id=? AND version=? AND state=?')
  .bind(record.id,record.version,record.state).first<ApprovalRecord>()
 if(!row||JSON.stringify(saved)!==row.saved)return null
 const original=savedTool(rt,saved.tool,saved.args,saved.principal)
 if(!original)return null
 const lets='standing' in live&&live.standing===true&&!original.standing?.once
 // A Business that keeps no classes with a request takes it for a first ask to the end, so it goes on reading the lasting offer. That
 // yes writes nothing beside the one in force, but it was given while that one stood. An answer is judged by what it says it covers.
 const beside=lets&&row.state==='pending'?await givenYes(rt,saved):null
 const given=('standing' in c?!c.standing:describe)?beside:null
 const standing=lets&&!given
 const state=reportedState(row,live.state,saved.expires_at,rt.now())
 const projection={...live,state,standing,...describe?{classes:saved.classes,
  ...state==='pending'&&!('ask' in live)?{ask:askOf(original.title,wordsOf(saved))}:{}}:{}}
 const closed={projection,record,row,person}
 if(state!=='pending'||row.approvals!=='[]'||row.result!==null)return closed
 // No yes is on it now, and only a yes that was marked and given back moves the version of a request that waits.
 const again=row.version>0
 const display=await pressContent(env,rt.options.origin,authority.project,saved,original,standing,rt.now(),!!given,again)
 if(!display)return closed
 const tool=display.ticket&&asksOwner(saved.tool,saved.args)?replyToShown(env,display.ticket):original
 const {guard,generation}=authority,holds=beside?stillGiven(beside):undefined
 const gate=combine(guard,generation,display.guard,holds)
 // A renewed lease of the same policy need not interrupt a long read. Its exact envelope
 // still has to be live at the mark and throughout the authorized write.
 const binding={saved,version:row.version,standing,policy:live.decided_under,
  project:authority.project,owner:person.id,scope:generation.params,target:display.guard?.values??null}
 const press=await reviewedPress(display.content,given?{...binding,given:given.id}:binding)
 // The offer as it stood before that yes, made again from what holds now. Its version is the one he read only when nothing else moved.
 // One for a named kind shows a record that each answer to the kind adds to, so it is never the same again.
 let prior:PriorOffer|undefined
 const earlier=batch&&given&&!isKind(given.surface)&&!isAddress(given.surface)?await pressContent(env,rt.options.origin,authority.project,saved,original,true,rt.now(),false,again):null
 if(given&&earlier?.content.allows){
  const scope=[...generation.params.slice(0,-1),await countBefore(env.DB,given,String(generation.params.at(-1)))]
  const {version,allows,notices}=await reviewedPress(earlier.content,{...binding,standing:true,scope})
  prior={grant:given.granted_by_approval,version,allows:allows!,...notices?{notices}:{}}
 }
 // Recheck after all the tool reads. A changed ticket, lost owner or revoked agent releases no private content.
 if(!await env.DB.prepare(`SELECT 1 FROM agent_door_approvals WHERE id=? AND state='pending' AND version=? AND saved=?
    AND (${gate.sql})`).bind(row.id,row.version,row.saved,...gate.params).first()||rt.now()>=Date.parse(live.act_by))return null
 // A lasting yes writes itself with the mark of its own reply. One that was given before has to stand, with none taken back or given
 // since, until the write: also for an answer that says it covers the kind.
 return {...closed,offer:{tool,press,prior,given:!!given,until:display.until,gate,write:combine(guard,display.guard,...beside?[generation,holds]:[])}}
}
export type PressReview=NonNullable<Awaited<ReturnType<typeof reviewPress>>>
