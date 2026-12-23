import type {Env} from '../../platform/env'
import type {SqlGuard} from '../../platform/integration-authority'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {hashToken} from '../../platform/auth'
import {document_sha256} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {workspaceFactorMetSql} from '../../modules/identity/two-factor/workspace-policy'
import {receiverFence,type ReceiverClaim} from '../../vendor/agent-base/modules/agent-door/receiver-qualification'
import {receiverDeployment} from './receiver-deployment'
import {effectOwner} from './effect-owner'
import {ARTICLE} from './customer-kinds'
import {ANSWER_TOOL,OUTSIDE_ANSWER} from './outside-desk-names'
import {confirmedPublication} from './publication-standing'

export interface V2Grant {
 business:string; installation:string; actor:string; sponsor:string; subject:string; owner:string; ownerPerson:string
 consent:string; client:string; expires:number; policyDigest:string; seq:number; revision:number; tool:string; operation:string
 receiver?:ReceiverClaim; scopes?:string[]; predecessor?:string; project:string; ticket:string; emailDigest:string
}
const update='happytohelp.conversations.update'
const draft='happytohelp.conversations.draft'
// A customer reply or public article is one customer-send surface per tool.
const customerSurfaces:Record<string,string>={
 'happytohelp.conversations.reply':'happytohelp.conversations.reply.customer',
 'happytohelp.conversations.start':'happytohelp.conversations.start.customer',
 'happytohelp.articles.publish':'happytohelp.articles.publish.public',
 [ANSWER_TOOL]:OUTSIDE_ANSWER,
}
export const customerSurface=(tool:string)=>Object.hasOwn(customerSurfaces,tool)?customerSurfaces[tool]:undefined
// The surface this grant may use. A customer delivery is only ever bound to an approved plan.
function grantSurface(tool:string,fingerprint?:string){
 if(tool===draft)return fingerprint===undefined?draft+'.create':undefined
 if(tool===update)return update+(fingerprint?'.workflow-customer':'.internal')
 return fingerprint===undefined?undefined:customerSurface(tool)
}
const refuse=():never=>{throw new ToolRefusal('effect_authority_unavailable')}
const emailDigest=(email:string)=>hashToken(email.trim().toLowerCase())
export async function captureGrant(env:Env,ctx:ToolContext,tool:string,ticket:string){
 const signed=ctx.grant
 if(!signed||!ctx.consent||!ctx.clientId||ctx.door!=='mcp'||!ctx.scopes.includes(tool)||
    signed.email.trim().toLowerCase()!==ctx.person.email.trim().toLowerCase())return refuse()
 const owner=await effectOwner(env,signed.business,signed.installation)
 if(!owner||owner.owner!==signed.subject||owner.nativeOwner!==ctx.person.id)return refuse()
 const envelope=await currentEnvelope(env)
 const adoptedDigest=await document_sha256(envelope.value.document)
 const prior=signed.catalogue==='rer-agent-classes/1'?envelope.value.effect_adoption?.predecessor:undefined
 const snapshot=prior??{seq:envelope.value.seq,revision:envelope.value.revision,document_sha256:adoptedDigest}
 if(signed.catalogue==='rer-agent-classes/1'&&!prior||signed.seq!==snapshot.seq||signed.revision!==snapshot.revision||
    signed.policyDigest!==snapshot.document_sha256)return refuse()
 const grant:V2Grant={business:signed.business,installation:signed.installation,subject:signed.subject,expires:signed.expires,
  actor:ctx.agent.id,sponsor:ctx.person.id,owner:owner.owner,ownerPerson:owner.nativeOwner,consent:ctx.consent,client:ctx.clientId,
  policyDigest:adoptedDigest,seq:envelope.value.seq,revision:envelope.value.revision,...(prior?{predecessor:signed.policyDigest}:{}),
  ...(signed.receiver?{receiver:signed.receiver,scopes:[...ctx.scopes]}:{}),
  tool,operation:ctx.operationId,project:owner.project,ticket,emailDigest:await emailDigest(signed.email)}
 return grant
}
async function currentEnvelope(env:Env){
 const row=await env.DB.prepare('SELECT envelope FROM agent_door_state WHERE id=1 AND local_paused=0').first<{envelope:string|null}>()
 const value=row?.envelope&&JSON.parse(row.envelope)
 if(value?.catalogue!=='rer-agent-classes/2'||value.document?.catalogue!==value.catalogue||value.paused!==false||
    value.exp<=Date.now()/1000||!Number.isSafeInteger(value.seq)||!Number.isSafeInteger(value.revision))return refuse()
 return {bytes:row!.envelope!,value}
}
// Return an executable SQL fence for the native mutation or final recipient
// claim. Everything read in JS is pinned in the statement that consumes it.
export async function grantGuard(env:Env,g:V2Grant,fingerprint?:string,standing?:string):Promise<SqlGuard>{
 const surface=g&&grantSurface(g.tool,fingerprint)
 if(!g||!surface||!Number.isSafeInteger(g.expires)||g.expires<=Date.now()/1000)return refuse()
 const envelope=await currentEnvelope(env),policy=envelope.value
 const adoption=policy.effect_adoption
 if(g.predecessor&&(fingerprint||adoption?.predecessor?.document_sha256!==g.predecessor||
    adoption.predecessor.revoked?.agents?.includes(g.actor)||adoption.predecessor.revoked?.consents?.includes(g.consent)))return refuse()
 if(adoption?.owner!==g.owner||adoption.document_sha256!==g.policyDigest||!Array.isArray(adoption.surfaces)||
    !adoption.surfaces.includes(surface))return refuse()
 if(policy.business!==g.business||policy.sub!==g.installation||policy.seq!==g.seq||policy.revision!==g.revision||
    await document_sha256(policy.document)!==g.policyDigest||policy.revoked?.agents?.includes(g.actor)||
    policy.revoked?.consents?.includes(g.consent))return refuse()
 const owner=await effectOwner(env,g.business,g.installation)
 if(!owner||owner.owner!==g.owner||g.subject!==g.owner||g.sponsor!==g.ownerPerson||owner.nativeOwner!==g.ownerPerson||owner.project!==g.project)return refuse()
 const person=await env.DB.prepare('SELECT email FROM users WHERE id=?').bind(g.sponsor).first<{email:string}>()
 if(!person||await emailDigest(person.email)!==g.emailDigest)return refuse()
 // This receiver was qualified for the paired owner's sponsored grant.
 const guard:SqlGuard={sql:`SELECT 1 FROM agent_door_state state
  JOIN agent_door_agents agent ON agent.id=? AND agent.sponsor=? AND agent.revoked=0
  JOIN memberships m ON m.project_id=? AND m.user_id=agent.sponsor
  JOIN users u ON u.id=m.user_id AND u.email=?
  WHERE state.id=1 AND state.envelope=? AND state.local_paused=0 AND unixepoch()<min(?,?)
  AND EXISTS(SELECT 1 FROM agent_door_effect_head h WHERE h.id=1 AND h.business=? AND h.installation=?
   AND h.seq=? AND h.revision=? AND h.iat=json_extract(state.envelope,'$.iat') AND json_extract(h.authority,'$.document_sha256')=?)
  AND m.role='owner'
  AND NOT EXISTS(SELECT 1 FROM member_roles mr WHERE mr.project_id=m.project_id AND mr.user_id=m.user_id)
  AND ${workspaceFactorMetSql('m.project_id','m.user_id')}
  AND ${owner.guard.sql}
  AND m.user_id=?`,
  params:[g.actor,g.sponsor,g.project,person.email,envelope.bytes,g.expires,policy.exp,g.business,g.installation,g.seq,g.revision,g.policyDigest,...owner.guard.values,g.ownerPerson]}
 // Delivery can outlive the original call. Re-read the immutable enrollment
 // and bind the same withdrawal check to the final native recipient claim.
 if(!g.predecessor&&(g.receiver||policy.receiver_authority||receiverDeployment(env))){
  if(!g.receiver||!g.scopes||!policy.receiver_authority)return refuse()
  const enrolled=await receiverFence({seed:'happytohelp',db:env.DB,receiverQualification:receiverDeployment(env)},
   g.business,g.installation,g.receiver,g.scopes,policy.receiver_authority,g.ownerPerson,surface,
   fingerprint?['own-tool-work','customer-send']:['own-tool-work'])
  if(!enrolled)return refuse()
  guard.sql+=' AND ('+enrolled.sql+')'
  guard.params.push(...enrolled.values)
 }
 if(fingerprint!==undefined&&standing!==undefined){
  // The owner's standing approval of this kind stands in for his approval of this one plan.
  if(!/^[a-f0-9]{64}$/.test(fingerprint)||!customerSurface(g.tool))return refuse()
  guard.sql+=` AND EXISTS(SELECT 1 FROM agent_door_standing_approvals s WHERE s.id=? AND s.revoked_at IS NULL
    AND s.business=? AND s.installation=? AND s.surface=? AND s.owner=? AND s.native_owner=?)`
  guard.params.push(standing,g.business,g.installation,surface,g.owner,g.ownerPerson)
  if(surface===ARTICLE){
   guard.sql+=' AND '+confirmedPublication
   guard.params.push(standing)
  }
 }else if(fingerprint!==undefined){
  if(!/^[a-f0-9]{64}$/.test(fingerprint))return refuse()
  guard.sql+=` AND EXISTS(SELECT 1 FROM agent_door_approvals a JOIN json_each(a.approvals) mark
    WHERE a.state IN ('executing','executed') AND json_extract(a.saved,'$.decision_id')=?
    AND json_extract(a.saved,'$.tool')=? AND json_extract(a.saved,'$.revision')=?
    AND unixepoch(json_extract(a.saved,'$.expires_at'))>unixepoch()
    AND json_extract(a.saved,'$.principal.consent')=? AND json_extract(a.saved,'$.principal.clientId')=?
    AND json_extract(a.saved,'$.principal.agent.id')=?
    AND json_extract(mark.value,'$.ref')=? AND json_extract(mark.value,'$.person')=?
    AND json_extract(a.saved,'$.evidence.effect.fingerprint')=?)`
  guard.params.push(g.operation,g.tool,g.revision,g.consent,g.client,g.actor,'person:'+g.owner,g.ownerPerson,fingerprint)
 }
 return guard
}
