import type {AgentDoorOptions,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {approvalView,canReadApproval,admitEffect,unusedYes,type ApprovalMark,type ApprovalRecord,type SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {admitYes,EFFECT_CHANGED,executeApproval,policyGuard} from '../../vendor/agent-base/modules/agent-door/approval-execution'
import {grantDecisionFence} from '../../vendor/agent-base/modules/agent-door/effect-admission'
import {policyState} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {matchingRefs} from '../../vendor/agent-base/modules/agent-door/people'
import {registry} from '../../vendor/agent-base/modules/agent-door/registry'
import {retire} from '../../vendor/agent-base/modules/agent-door/retired-refs'
import {standingYes} from '../../vendor/agent-base/modules/agent-door/standing'
import {appendEvents} from '../../vendor/agent-base/modules/agent-door/events'
import {error,json} from '../../vendor/agent-base/modules/agent-door/errors'
import {unproven} from '../../vendor/agent-base/modules/agent-door/person-proof'
import {START_TOOL} from '../../platform/agent-message-tools'
import {ARTICLE,standsOnce} from './customer-kinds'
import {markPublication} from './publication-standing'

// Base grants standing in the mark batch. Keep that path for other kinds. A
// kind the owner is asked about every time takes this path and grants none.
// For an article first ask the mark ONLY claims execution. Use Base's live
// principal, policy, summary, plan and tool checks in executeApproval.
export async function approvePublication(options:AgentDoorOptions,request:Request,id:string,row:ApprovalRecord|null){
 const {db,people}=options
 const read=()=>db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(id).first<ApprovalRecord>()
 // Another kind is Base's, which asks who this is itself. Asking here too would cost each yes three calls to the database.
 if(!row)return null
 const saved:SavedApproval=JSON.parse(row.saved)
 const once=!!saved.standing&&standsOnce(saved.standing.surface)
 if(!saved.standing||!once&&saved.standing.surface!==ARTICLE)return null
 if(request.headers.has('authorization'))return error('person_session_required',403)
 const person=await people.session(request)
 if(!person?.active)return error('unauthenticated',401)
 if(request.headers.get('origin')!==options.origin)return error('origin_refused',403)
 const rt:Runtime={options,tools:registry(options),now:options.now??Date.now}
 if(!await canReadApproval(rt,person,saved))return error('forbidden',403)
 if('tombstone' in saved)return error('subject_erased',409)
 let body:{revision?:unknown;summary_sha256?:unknown;yes?:unknown}
 try{body=await request.json()}catch{return error('invalid_arguments')}
 if(body?.summary_sha256!==saved.summary_sha256)return error('approval_summary_mismatch',409)
 if(body.revision!==saved.revision)return error('revision_conflict',409,{current_revision:saved.revision})
 if(row.state==='expired'||row.state==='pending'&&rt.now()>=Date.parse(saved.expires_at)){
  await db.prepare("UPDATE agent_door_approvals SET state='expired' WHERE id=? AND state='pending'").bind(id).run()
  return error('approval_expired',409)
 }
 const [ref]=await matchingRefs(rt,person,saved.principal.person.id,saved.approvers)
 if(!ref)return error('forbidden',403)
 if(row.state!=='pending')return json({approval:approvalView(rt,row)})
 const unshown=await unproven(rt,request)
 if(unshown)return unshown
 const member=await people.businessMember?.(person)
 if(member?.role!=='owner'||(ref!=='role:owner'&&ref!=='person:'+member.id))return error('forbidden',403)
 const bound=saved.evidence.effect
 if(saved.tool!==(once?START_TOOL:'happytohelp.articles.publish')||saved.approvers.length!==1||saved.standing.owner&&saved.standing.owner!==member.id||
    bound&&(bound.ownerResponse||bound.owner!==member.id||bound.nativeOwner!==person.id||bound.surface!==ARTICLE))
  return error('approval_evidence_changed',409)
 // Nothing is marked while the Business policy has run out: the request waits for the same yes again.
 return admitYes(rt,async(lease,state)=>{
  let guard=policyGuard(rt,state)
  if(bound){
   try{guard=await grantDecisionFence(rt,await policyState(rt),saved.principal,bound,person.id,Date.parse(saved.expires_at))}
   catch{return error('approval_evidence_changed',409)}
  }
  const marked=await admitEffect(rt,row,saved,person,state,body.yes)
  if(marked instanceof Response)return marked
  const marks:ApprovalMark[]=[{ref,person:person.id,name:person.name,at:new Date(rt.now()).toISOString()}]
  const stored=await retire(db,marks)
  const mark=db.prepare(`UPDATE agent_door_approvals SET state='executing',approvals=${stored.sql},version=version+1
   WHERE id=? AND version=? AND state='pending' AND approvals='[]' AND result IS NULL AND saved=?
    AND julianday(json_extract(saved,'$.expires_at'))>julianday('now')${guard?' AND '+guard.sql:''}`)
   .bind(stored.value,id,row.version,row.saved,...guard?.values??[])
  // A kind asked every time writes no standing approval: this yes runs this call and nothing after it.
  const standing=once?null:await standingYes(rt,saved,person,state)
  const execution=await markPublication(db,mark,standing,person.id,row)
  if(!execution)return unusedYes(rt,id,person,state,body.yes)
  const final=await executeApproval({...rt,options:{...options,db:execution}},id,saved,marks,lease,undefined,marked)
  if(final.code===EFFECT_CHANGED)return unusedYes(rt,id,person,state,body.yes)
  await appendEvents(rt,[{type:'approval.decided',uri:`${options.origin}/agents/approvals/${id}`,
   actor:{kind:'person',person:{id:person.id,name:person.name}},
   data:{decision_id:saved.decision_id,classes:saved.classes,decision:'approval',state:final.state,...(final.code?{code:final.code}:{})}
  }],saved.decision_id)
  return json({approval:approvalView(rt,(await read())!)})
 })
}
