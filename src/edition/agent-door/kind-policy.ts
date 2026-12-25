import type {Env} from '../../platform/env'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import {answered,type PolicyDocument,type Rule} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {CATALOGUE,classIds} from '../../vendor/agent-base/modules/agent-door/policy/catalogue'
import {STANDING_RULE} from '../../vendor/agent-base/modules/agent-door/standing'
import {isKind} from './answer-kind-names'
import {isAddress} from './address-yes'

/** Under a policy that asks the owner each time the shared door lets no yes last. That policy is his, and so is a later yes to one kind
 * of answer: for such a call, and for nothing else, his yes stands in the place of the rule that asks him. */
const limits=['max','max_per_day','counterparty','direction'] as const
/** The policy as it decides an answer of a kind the owner may say yes to: where his rule asks him, and nobody else, for each customer
 * send, the tool's own hold asks him in its place, and that one his yes to the kind answers. Null where the policy blocks, limits or
 * reviews, asks somebody else, or lets such answers go anyway: then it decides as it stands. What it says about every other class,
 * such as protected content, stays. `asked` keeps its own rules, for the audit and for the write that compares them
 * (platform/agent-authority.ts). */
export function askedForKind(document:PolicyDocument,seeds:readonly string[],owner:ReadonlySet<string>):PolicyDocument&{asked:Rule[]}|null{
 const ours=document.rules.filter(rule=>rule.seed===undefined||seeds.includes(rule.seed)),limited=(rule:Rule)=>limits.some(field=>rule[field]!==undefined)
 const forAll=(rule:Rule)=>rule.specialist===undefined&&rule.agent===undefined,asks=(rule:Rule)=>rule.do==='approval'&&!limited(rule)&&!!rule.approver?.length&&rule.approver.every(ref=>owner.has(ref))
 const sends=ours.filter(rule=>rule.class==='external'),rest=ours.filter(rule=>rule.class==='*')
 // A rule for this tool goes before one for every tool.
 const own=sends.some(rule=>rule.seed!==undefined&&forAll(rule)&&!limited(rule)),named=sends.filter(rule=>!own||rule.seed!==undefined||!forAll(rule))
 const deciding=named.some(rule=>forAll(rule)&&!limited(rule))?named:[...named,...rest]
 if(document.catalogue!==CATALOGUE||!classIds.every(cls=>answered(document,cls))||rest.some(limited)||!deciding.some(asks)
  ||!deciding.every(rule=>asks(rule)||rule.class==='*'&&rule.do==='autonomous'))return null
 const open=rest.every(rule=>rule.do==='autonomous'),kept=document.rules.filter(rule=>!sends.includes(rule)&&(open||!rest.includes(rule))),others:Rule[]=[]
 // A rule for every class that asks him goes on for each class but this one. Where a class also has a rule that is only for some of
 // its calls, the two cannot be written apart, and the policy decides as it stands.
 if(!open)for(const cls of classIds.filter(cls=>cls!=='external')){
  const own=kept.filter(rule=>rule.class===cls&&ours.includes(rule))
  if(own.some(rule=>rule.seed===undefined&&forAll(rule)&&!limited(rule)))continue
  if(own.length)return null
  others.push(...rest.map(rule=>({...rule,class:cls})))
 }
 return {...document,rules:[...kept,...others,{id:STANDING_RULE,class:'*',do:'autonomous'}],asked:document.rules}
}
/** The same store, whose policy reads as above. Only the one read of the policy is touched, and only what it answers. */
export function policyForKind(options:AgentDoorOptions,found:{asksEach?:boolean}={}){
 const {db}=options
 options.db={batch:db.batch.bind(db),prepare(sql:string){
  const statement=db.prepare(sql)
  if(!sql.startsWith('SELECT s.*,h.business AS head_business'))return statement
  return {async first(){
   const row=await statement.first<{envelope:string|null;head_authority:string|null}>(),envelope=row?.envelope&&!row.head_authority?JSON.parse(row.envelope):null
   if(!envelope?.document)return row
   const {rules}=envelope.document as PolicyDocument,person=rules.some(rule=>rule.approver?.some(ref=>ref.startsWith('person:')))
   const owner=person?await db.prepare('SELECT owner_id FROM bs_settings WHERE singleton=1').first<{owner_id:string|null}>():null
   const document=askedForKind(envelope.document,[options.seed,options.policySeed??options.seed],new Set(['role:owner',...(owner?.owner_id?['person:'+owner.owner_id]:[])]))
   if(!document)return row
   found.asksEach=true
   return {...row,envelope:JSON.stringify({...envelope,document})}
  }} as unknown as D1PreparedStatement
 }} as D1Database
}
/** One standing approval on its own page. */
export async function kindOfStanding(env:Env,options:AgentDoorOptions,id:string){
 const row=await env.DB.prepare('SELECT surface FROM agent_door_standing_approvals WHERE id=?').bind(id).first<{surface:string}>()
 if(isKind(row?.surface)||isAddress(row?.surface))policyForKind(options)
}
