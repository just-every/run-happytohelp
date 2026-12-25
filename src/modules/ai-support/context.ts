import {operatorKnowledgeTools} from './knowledge-proposal-tools'
import {selectedProcedure} from './advice-procedures'
import {assistanceProfileSql,replyProfileSql} from './selection'
import type { Env } from '../../platform/env'
import {repositoryTools} from './repository-tools'
import {correctionPolicies} from '../../edition/agent-door/corrections/assistant'
import {followupReview} from './followup-review'
import {contextTools} from './tools'
import type {PublicReference} from '../knowledge/public-sources'
import { getContextPacket } from '../customer-context/service'
// @ts-ignore Retained JavaScript source with original regression coverage.
import { boundTimeline,boundActivity } from './assist/packetBounds.js'
// @ts-ignore Retained packet formatting.
import { customerReplyPacket } from './replies/packet.js'
export async function replyContext(env:Env,projectId:string,conversationId:string,audience:'agent'|'contact'='contact',generationId?:string,actorId?:string){
 const conversation=await env.DB.prepare('SELECT * FROM conversations WHERE id=? AND project_id=?').bind(conversationId,projectId).first<any>()
 if(!conversation)throw new Error('Conversation not found')
 const [project,customer,rows,notes,profile,customerContext]=await Promise.all([
 env.DB.prepare('SELECT id,name FROM projects WHERE id=?').bind(projectId).first(),
 env.DB.prepare('SELECT id,name,email FROM contacts WHERE id=? AND project_id=?').bind(conversation.contact_id,projectId).first(),
 env.DB.prepare('SELECT id,actor_role,content,created_at,revision FROM messages WHERE conversation_id=? AND project_id=? ORDER BY revision DESC LIMIT 100').bind(conversationId,projectId).all<any>(),
 env.DB.prepare('SELECT n.id,n.content,n.created_at FROM conversation_notes n JOIN conversations c ON c.id=n.conversation_id WHERE c.id=? AND c.project_id=? ORDER BY n.created_at DESC LIMIT 40').bind(conversationId,projectId).all<any>(),
 env.DB.prepare(`SELECT a.id,a.name,a.prompt,a.model,a.avatar_url FROM conversations c JOIN ai_profiles a ON a.id=${audience==='agent'?assistanceProfileSql:replyProfileSql} WHERE c.id=? AND a.project_id=? AND a.is_enabled=1`).bind(conversationId,projectId).first<any>(),
 getContextPacket(env,projectId,conversation.contact_id,actorId)])
 if(!profile)throw new Error('CONFIGURATION_REQUIRED: enabled selected conversation AI')
 const timeline=rows.results.reverse().map(m=>({kind:'message',evidence_id:`message:${m.id}`,id:m.id,role:m.actor_role,content:m.content,created_at:m.created_at,visibility:'customer-conversation'}))
 const privateNotes=notes.results.reverse().map(n=>({...n,evidence_id:`note:${n.id}`,visibility:'private-to-operators'}))
 const activity=customerContext.consent?customerContext.evidence.map(e=>({...e,evidence_id:`context:${e.id}`})):[]
 const procedure=await selectedProcedure(env,projectId,conversationId,generationId)
 if(procedure&&procedure.model!==profile.model)throw new Error('PROCEDURE_MODEL_CHANGED: review the selected assistant model')
 const policies=profile?.prompt?[profile.prompt]:[]
 if(procedure)policies.push(procedure.instructions,`Escalation: ${procedure.humanEscalation}`)
 policies.push(...await correctionPolicies(env,projectId,conversation.contact_id))
 const evidenceIds=new Set([...timeline,...privateNotes,...activity].map(entry=>entry.evidence_id))
 // A procedure can only offer its selected context tools. Do not fetch repository
 // policy or advertise retrieval that this generation cannot use.
 const repoTools=procedure?[]:await repositoryTools(env,projectId,audience,evidenceIds)
 const publicSources=new Map<string,PublicReference>(),selectedCitations:PublicReference[]=[]
 const enabled=(name:string)=>(name!=='propose_followup'||!!generationId)&&(!procedure||procedure.tools.includes(name))
 const canPropose=enabled('propose_followup')
 const review=followupReview({reviewReads:procedure?.reviewFollowupReads,canPropose})
 const scoped=contextTools(env,projectId,conversationId,evidenceIds,publicSources,selectedCitations,generationId,review)
  .filter(tool=>enabled(tool.definition.function.name))
 const tools=[...scoped,...repoTools,...(!procedure&&audience==='agent'&&generationId?await operatorKnowledgeTools(env,projectId,generationId):[])]
 const capabilities={
  account_mutations:[],
  retrieval:scoped.map(tool=>tool.definition.function.name).filter(name=>name!=='propose_followup'),
  repository_retrieval:repoTools.map(tool=>tool.definition.function.name),
  ...(enabled('list_followup_dependencies')?{reviewFollowupReads:procedure?.reviewFollowupReads===true}:{}),
 }
 const assistPacket={company:project,customer,conversation,timeline:boundTimeline(timeline),private_notes:boundTimeline(privateNotes),activity:boundActivity(activity),summaries:[],knowledge:{readiness:'search-required',catalog:[]},capabilities,drafting_identity:{kind:'human-operator'},history_window:{entries:timeline.length,has_earlier:timeline.length===100}}
 const packet=customerReplyPacket({assistPacket})
 packet.capabilities={...capabilities,handoff:'switch_agent'}
 return {conversation,packet,tools,selectedCitations,review,assistPacket,evidenceIds,policies,agent:{id:profile.id,is_ai:true,name:profile.name,ai:{id:profile.id,name:profile.name,avatar_url:profile?.avatar_url||null}}}
}
