import type {Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import type {Amount} from '../../modules/conversations/money/amounts'
import {readMoney} from '../../modules/conversations/money/judge'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {decidePolicy} from '../../vendor/agent-base/modules/agent-door/audit'
import {scopeFields,type Rule} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {policyState,setupUrl} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {runtime} from './reply-permission'

export interface MoneyRule {id:string;revision:number}
const month=30*24*3600000

/** What the manager gave this customer in the last 30 days without asking, so that a sum split over replies is still one sum. */
async function givenUnasked(env:Env,projectId:string,ticket:string,since:number):Promise<Amount[]>{
 const {results}=await env.DB.prepare(`SELECT m.content FROM conversations asked JOIN conversations c ON c.project_id=asked.project_id AND c.contact_id=asked.contact_id
  JOIN messages m ON m.project_id=c.project_id AND m.conversation_id=c.id AND m.created_at>?
  JOIN message_authorship a ON a.message_id=m.id AND a.source_kind='business-agent'
  JOIN h2h_agent_operations o ON o.id=a.source_id AND o.tool=? AND o.approvers_json='[]'
  WHERE asked.id=? AND asked.project_id=?`).bind(since,REPLY_TOOL,ticket,projectId).all<{content:string|null}>()
 return results.flatMap(row=>{const reading=readMoney(row.content??'');return reading.gives?reading.amounts:[]})
}
/** The owner's own policy rule that lets small sums go: it names money, lets it run and has a limit. Anything else in the policy,
 * such as a rule for everything or for customer messages, says nothing about giving money away. */
export async function ruleForSmallSums(env:Env,ctx:ToolContext,projectId:string,ticket:string,named:readonly Amount[]):Promise<MoneyRule|null>{
 const currency=named[0]!.currency
 if(!/^[A-Z]{3}$/.test(currency)||named.some(one=>one.currency!==currency))return null
 const {rt}=runtime(env,ctx.origin),{document,revision}=await policyState(rt)
 if(!document?.rules.some(rule=>rule.class==='money'&&rule.do==='autonomous'&&rule.max)||revision===null)return null
 const before=await givenUnasked(env,projectId,ticket,ctx.now()-month)
 if(before.some(one=>one.currency!==currency))return null
 const measure=Math.ceil([...before,...named].reduce((sum,one)=>sum+one.value,0))
 const decision=decidePolicy(rt,{document,revision,usageToday:()=>0,call:{specialist:ctx.agent.specialist??null,agent:ctx.agent.id,classes:[{class:'money',facts:{measure,currency,counterparty:'known'}}]}})
 const rule=document.rules.find(item=>item.id===decision.classes[0]?.rule)
 return decision.result==='autonomous'&&rule?.class==='money'&&rule.max&&rule.max_per_day===undefined?{id:rule.id,revision}:null
}

/** The owner's own policy rule that lets articles about money go: it names money for the public, lets it run and has no limit, because
 * a price or a refund rule is no single sum. */
export const articleRule={id:'article-prices',class:'money',do:'autonomous',counterparty:'public'} as const
/** A price has no size a limit could weigh, so a rule that asks or blocks from a limit on counts for every article. */
const limitsPublic=(rule:Rule)=>rule.class==='money'&&rule.do!=='autonomous'&&(rule.counterparty??'public')==='public'&&(rule.max!==undefined||rule.max_per_day!==undefined)
const letsArticlesGo=(rule:Rule)=>rule.class==='money'&&rule.do==='autonomous'&&rule.counterparty==='public'&&rule.max===undefined&&rule.max_per_day===undefined
export async function ruleForArticles(env:Env,ctx:ToolContext):Promise<MoneyRule|null>{
 const {rt}=runtime(env,ctx.origin),{document,revision,effectAdoption}=await policyState(rt)
 if(effectAdoption||revision===null||!document?.rules.some(letsArticlesGo)||document.rules.some(limitsPublic))return null
 // A narrower rule that lets other money run says nothing about articles. One that asks or blocks still counts, and a policy that
 // leaves the rest of the class open answers no more than this rule.
 const rules:Rule[]=[...document.rules.filter(rule=>rule.do!=='autonomous'||letsArticlesGo(rule)||!scopeFields.some(field=>rule[field]!==undefined)),
  {id:'other-money',class:'money',do:'approval',approver:['role:owner'],wait:'P30D'}]
 const decision=decidePolicy(rt,{document:{...document,rules},revision,usageToday:()=>0,
  call:{specialist:ctx.agent.specialist??null,agent:ctx.agent.id,classes:[{class:'money',facts:{measure:Number.MAX_SAFE_INTEGER,counterparty:'public'}}]}})
 const rule=rules.find(item=>item.id===decision.classes[0]?.rule)
 return decision.result==='autonomous'&&rule&&letsArticlesGo(rule)?{id:rule.id,revision}:null
}
/** Where the owner adds such a rule, or null under a policy that was reviewed as a whole and takes none. */
export async function articleRuleAt(env:Env,origin:string){
 const {rt}=runtime(env,origin),state=await policyState(rt)
 return state.effectAdoption?null:setupUrl(rt,state)
}
