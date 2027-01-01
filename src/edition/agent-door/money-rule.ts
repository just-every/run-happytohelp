import type {Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import type {Amount} from '../../modules/conversations/money/amounts'
import {readMoney} from '../../modules/conversations/money/judge'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {decidePolicy} from '../../vendor/agent-base/modules/agent-door/audit'
import {scopeMatches} from '../../vendor/agent-base/modules/agent-door/policy/decide'
import {scopeFields,type Rule} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {policyState,setupUrl} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {runtime} from './reply-permission'
import {replySetting} from './reply-money-setting'
import {stricter} from './reply-money'

export interface MoneyRule {id:string;revision:number;choice?:string}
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
/** The rule for a company that wants every mention of money held. Without it no mention holds anything. `counterparty` narrows it: known
 * for replies and messages to customers, public for articles and greetings. */
const mentionRule={id:'money-words',class:'money',do:'approval',seed:'happytohelp',approver:['role:owner'],wait:'P30D'} as const
/** The owner's own rule that holds every mention of money: it names money, asks or blocks, and is written for this product or for these
 * readers. A rule for money as a whole is about payments and says nothing about words. A mention has no size, so a limit changes nothing. */
export async function ruleForMentions(env:Env,ctx:Pick<ToolContext,'origin'|'agent'>,to:'known'|'public'):Promise<string|null>{
 const {rt}=runtime(env,ctx.origin),{seed}=rt.options,{document}=await policyState(rt)
 return document?.rules.find(rule=>rule.class==='money'&&(rule.do==='approval'||rule.do==='blocked')&&(rule.seed===seed||rule.counterparty===to)
  &&scopeMatches(rule,{seed,specialist:ctx.agent.specialist??null,agent:ctx.agent.id},{measure:0,counterparty:to}))?.id??null
}
export const mentionWhy=(rule:string)=>`the company's policy rule ${rule} holds every mention of money`
/** What a mention of money does today, and how the owner changes that. */
export async function mentionWords(env:Env,ctx:ToolContext){
 const [rule,at,current]=await Promise.all([ruleForMentions(env,ctx,'known'),moneyRuleAt(env,ctx.origin),replySetting(env,runtime(env,ctx.origin).rt)])
 const place=ctx.origin+'/agents#reply-money'
 const explain=' Say decides for every promise, refusal or change about money, even when allowed. Set ask_owner with a reason whenever the owner’s rules and records do not settle the answer. That always waits.'
 if(rule)return `The company's policy rule ${rule} holds each reply and message that mentions money for the owner's own yes, whatever you say in money. A sum, a currency and a word such as refund or discount all count.${at?` The owner changes that in Business policy (${at}).`:''}`+explain
 if(current){
  const limit=stricter(current,ctx)
  if(limit)return `Rule ${limit.id} limits replies about money. The new reply permission cannot override it.`+explain
  if(current.choice.allow)return `The owner chose Allow for replies about money at ${place}. Where sending is allowed, the customer may read your reply before any person here. This includes new sums, promises and refusals in direct replies here, in Freshdesk and in Zendesk. First contacts, extra readers, files and scheduled replies are excluded. No payment is made.`+explain
  const {prices,rules}=current.choice
  if(prices.length||rules.length)return `The owner chose Ask first for replies about money and allows exact price quotes as complete direct replies with money none. ${ctx.scopes.includes(REPLY_TOOL)||ctx.scopes.includes('happytohelp.outside_desk.answer')?'Public lines: '+JSON.stringify(prices)+'. ':''}${rules.length&&ctx.scopes.includes('happytohelp.outside_desk.read')?'On a kept ticket you can also quote a current rule from this list, citing the entire rule in rests_on.rules: '+JSON.stringify(rules)+'. ':''}A promise or refusal still asks. The owner changes prices at ${place}.`+explain
 }
 return 'A mention of money holds nothing by itself. The default for replies about money is Ask first. Decisions and new sums normally ask. The owner can change this separately from sending at '+place+'.'+explain
  +(at?` An owner who wants to read every mention of money first can add this rule in Business policy (${at}): ${JSON.stringify(mentionRule)}. It then holds each reply, message and article of yours that names a sum, a currency or something like a refund. With "counterparty":"known" it holds replies and messages only.`:'')
}
/** Where the owner adds such a rule, or null under a policy that was reviewed as a whole and takes none. */
export async function moneyRuleAt(env:Env,origin:string){
 const {rt}=runtime(env,origin),state=await policyState(rt)
 return state.effectAdoption?null:setupUrl(rt,state)
}
