import type {AgentDoorOptions,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {approvalView,canReadApproval,admitEffect,keepingUnused,unreadReturn,unusedYes,type ApprovalMark,type ApprovalRecord,type SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {admitYes,EFFECT_CHANGED,policyGuard} from '../../vendor/agent-base/modules/agent-door/approval-execution'
import {grantDecisionFence} from '../../vendor/agent-base/modules/agent-door/effect-admission'
import {policyState} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {matchingRefs} from '../../vendor/agent-base/modules/agent-door/people'
import {registry} from '../../vendor/agent-base/modules/agent-door/registry'
import {standingYes} from '../../vendor/agent-base/modules/agent-door/standing'
import {error,json} from '../../vendor/agent-base/modules/agent-door/errors'
import {unproven} from '../../vendor/agent-base/modules/agent-door/person-proof'
import {START_TOOL} from '../../platform/agent-message-tools'
import {ARTICLE,standsOnce,WORKFLOW_NOTICE} from './customer-kinds'
import {decideOwner} from './owner-decision'

// Base grants standing in the mark batch. Keep that path for other kinds. A
// kind the owner is asked about every time takes this path and grants none.
// For an article or notice first ask the mark ONLY claims execution. Use Base's live
// principal, policy, summary, plan and tool checks in executeApproval.
export async function approvePublication(options:AgentDoorOptions,request:Request,id:string,row:ApprovalRecord|null){
 const {db,people}=options
 const read=()=>db.prepare('SELECT * FROM agent_door_approvals WHERE id=?').bind(id).first<ApprovalRecord>()
 // Another kind is Base's, which asks who this is itself. Asking here too would cost each yes three calls to the database.
 if(!row)return null
 const saved:SavedApproval=JSON.parse(row.saved)
 const once=!!saved.standing&&standsOnce(saved.standing.surface)
 const notice=saved.standing?.surface===WORKFLOW_NOTICE
 if(!saved.standing||!once&&!notice&&saved.standing.surface!==ARTICLE)return null
 if(request.headers.has('authorization'))return error('person_session_required',403)
 const person=await people.session(request)
 if(!person?.active)return error('unauthenticated',401)
 if(request.headers.get('origin')!==options.origin)return error('origin_refused',403)
 const rt:Runtime={options,tools:registry(options),now:options.now??Date.now}
 if(!await canReadApproval(rt,person,saved))return error('forbidden',403)
 if('tombstone' in saved)return error('subject_erased',409)
 let body:{revision?:unknown;summary_sha256?:unknown;yes?:unknown;again_from?:unknown}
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
 const unshown=await unproven(rt,request)??await unreadReturn(rt,row,person,body.again_from)
 if(unshown)return unshown
 const member=await people.businessMember?.(person)
 if(member?.role!=='owner'||(ref!=='role:owner'&&ref!=='person:'+member.id))return error('forbidden',403)
 const bound=saved.evidence.effect
 const expected=notice?!bound&&['update','status','assign'].some(name=>saved.tool==='happytohelp.conversations.'+name)
  :saved.tool===(once?START_TOOL:'happytohelp.articles.publish')
 if(!expected||saved.approvers.length!==1||saved.standing.owner&&saved.standing.owner!==member.id||
    bound&&(bound.ownerResponse||bound.owner!==member.id||bound.nativeOwner!==person.id||bound.surface!==ARTICLE))
  return error('approval_evidence_changed',409)
 // Nothing is marked while the Business policy has run out: the request waits for the same yes again.
 return keepingUnused(rt,person,row,()=>admitYes(rt,async(lease,state)=>{
  let guard=policyGuard(rt,state)
  if(bound){
   try{guard=await grantDecisionFence(rt,await policyState(rt),saved.principal,bound,person.id,Date.parse(saved.expires_at))}
   catch{return error('approval_evidence_changed',409)}
  }
  const marked=await admitEffect(rt,row,saved,person,state,body.yes)
  if(marked instanceof Response)return marked
  const marks:ApprovalMark[]=[{ref,person:person.id,name:person.name,at:new Date(rt.now()).toISOString(),run:lease}]
  const standing=once?null:await standingYes(rt,saved,person,state)
  const final=await decideOwner(rt,{row,saved,person,marks,guard,yes:{lease,marked,standing}})
  if(!final||final.code===EFFECT_CHANGED)return unusedYes(rt,id,person,state,body.yes)
  return json({approval:approvalView(rt,(await read())!)})
 }))
}
