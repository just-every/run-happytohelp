import type {Env} from '../../platform/env'
import type {ClassAndFacts,ToolContext,ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {decidePolicy} from '../../vendor/agent-base/modules/agent-door/audit'
import {CATALOGUE_V2} from '../../vendor/agent-base/modules/agent-door/policy/catalogue'
import {scopeMatches} from '../../vendor/agent-base/modules/agent-door/policy/decide'
import {policyState} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {runtime} from './reply-permission'
import {ARTICLE} from './customer-kinds'
import {editorialAccess,PUBLISH,UNPUBLISH} from './editorial-access'
import {checkPublication} from './publication-requests'

// An earlier yes (including a take-back or an unconfirmed attempt) keeps
// using the existing proof path. Do not turn a declined first ask into a yes.
export const noArticleDecision=`NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals s
 JOIN agent_door_state d ON d.id=1 AND s.business=json_extract(d.envelope,'$.business')
 AND s.installation=json_extract(d.envelope,'$.sub') WHERE s.surface='${ARTICLE}')
 AND NOT EXISTS(SELECT 1 FROM agent_door_approvals WHERE state='rejected'
  AND json_extract(saved,'$.tool')='${PUBLISH}' AND json_extract(saved,'$.standing.surface')='${ARTICLE}')`

/** Check the return to draft for every unattended publication, even under a
 * previous standing approval. To waive the extra /1 first ask we additionally
 * require an ordinary external call and autonomy for both actions. */
export async function canTakeDown(env:Env,ctx:ToolContext,publication?:readonly ClassAndFacts[]){
 if(!ctx.consent||!ctx.scopes.includes(PUBLISH))return false
 const {rt}=runtime(env,ctx.origin),{business,document,revision,effectAdoption}=await policyState(rt)
 if(!business||!document||revision===null)return false
 const reviewed=document.catalogue===CATALOGUE_V2,receiver=ctx.grant?.receiver
 if(publication&&(reviewed||publication.length!==1||publication[0]?.class!=='external'))return false
 // A pre-upgrade adoption can allow publication but lack the new control.
 // Never presume authority to use a surface outside the reviewed grant.
 if(reviewed&&(!effectAdoption?.surfaces.includes(UNPUBLISH)||
    receiver&&!receiver.effects.some(item=>item.surface===UNPUBLISH&&item.classes.includes('own-tool-work'))))return false
 const who={agent:ctx.agent.id,specialist:ctx.agent.specialist??null}
 const classes:ClassAndFacts[]=[...(publication??[]),{class:reviewed?'own-tool-work':'standard',facts:{measure:1}}]
 // A cap needs the live usage calculation at the door. Never infer a blanket
 // permission from remaining capacity, or from a different principal's rule.
 if(document.rules.some(rule=>(rule.max_per_day!==undefined||publication&&rule.max!==undefined)&&classes.some(item=>
  (rule.class==='*'||rule.class===item.class)&&scopeMatches(rule,{seed:ctx.seed,...who},item.facts))))return false
 const decision=decidePolicy(rt,{document,revision,call:{...who,classes},usageToday:()=>0})
 return decision.result==='autonomous'||!publication&&decision.result==='review'
}

// A marker on this invocation only. A caller cannot supply it, and reading
// back saved arguments (including a pre-upgrade request) never creates it.
const autonomous=new WeakSet<Record<string,unknown>>()
export const ordinaryPublication=(args:Record<string,unknown>)=>autonomous.has(args)

export function publicationPolicy(env:Env,tool:ToolDefinition):ToolDefinition{
 const fresh=new WeakSet<Record<string,unknown>>(),standing=tool.standing!
 return {...tool,
  async amend(args,ctx){
   const call=await tool.amend!(args,ctx)
   fresh.add(call)
   return call
  },
  standing:{...standing,async kind(args,ctx,classes){
   const kind=await standing.kind(args,ctx,classes)
   if(kind!==ARTICLE||!fresh.has(args)||args.money!=='none'||args.ask_owner||args.money_rule||
      !await canTakeDown(env,ctx,classes)||!await env.DB.prepare('SELECT 1 WHERE '+noArticleDecision).first())return kind
   autonomous.add(args)
   return null
  }},
  async summary(args,ctx){
   // This check runs under the decision lease, after another request that
   // won admission. A replay or a reviewer must still see the saved summary.
   if(fresh.has(args))await checkPublication(env,String(args.article_project),String(args.id),Number(args.source_revision),String(args.words_sha256))
   return tool.summary!(args,ctx)
  },
  async committedResult(args,ctx){
   // Recover a lost direct response only from its own native receipt. An
   // interrupted owner decision still follows the existing reconciliation.
   const {actor,article}=await editorialAccess(env,ctx,String(args.id))
   const operation=await env.DB.prepare(`SELECT id FROM h2h_agent_operations WHERE project_id=? AND tool=? AND target_type='article'
    AND target_id=? AND agent_id=? AND sponsor_id=? AND approvers_json='[]'
    AND json_extract(result_json,'$.decision_id')=? AND json_extract(result_json,'$.source_revision')=?
    AND json_extract(result_json,'$.execution')='autonomous'`)
    .bind(actor.projectId,PUBLISH,article.id,ctx.agent.id,ctx.person.id,ctx.operationId,String(args.source_revision)).first<string>('id')
   return operation?{article:{id:article.id,status:'published'},operation}:null
  },
 }
}
