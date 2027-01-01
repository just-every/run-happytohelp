import type {Env} from '../../platform/env'
import type {AgentDoorOptions,Runtime,ToolContext,ToolDefinition} from '../../vendor/agent-base/modules/agent-door/types'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {decidePolicy} from '../../vendor/agent-base/modules/agent-door/audit'
import {businessRequest,BUSINESS_REQUEST_TOOL} from './today-request'
import {policyState,setupUrl} from '../../vendor/agent-base/modules/agent-door/policy-store'
import {activeStanding,effectStanding,standingApplies} from '../../vendor/agent-base/modules/agent-door/standing'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {asksOnly} from '../../platform/business-ask'
import {readLimits} from '../../vendor/agent-base/modules/business-access/limits'
import {isOwnKeyAgent} from '../../vendor/agent-base/modules/agent-door/own-keys'
import {ARTICLE,externalKind,REPLY,START_ONCE,WORKFLOW_NOTICE} from './customer-kinds'
import {allowArticles} from './article-hold'
import {isKind} from './answer-kind-names'
import {isAddress} from './address-yes'
import {kindsSchema} from './answer-kinds'
import {moneyRuleAt} from './money-rule'
import {OUTSIDE_ANSWER} from './outside-desk-names'
import {addsPerson,asksOwner,holdSentence,markToAsk,toolHold} from './ask-owner'
import {happyPeople} from './people'
import {FOLLOW} from '../../modules/move-in/follow-authority'
import {installationTrust} from './trust'

/** What a yes covers, told to the agent that asks. The owner reads `CUSTOMER_KINDS` on the approval itself. */
const standingWords:Readonly<Record<string,{covers:string;does_not_cover:string}>>={
 [REPLY]:{covers:'This yes sends this reply and also covers your later replies to customers within the owner’s money rules: they are sent without asking, until the end date the owner chooses or until he takes the yes back.',
  does_not_cover:markToAsk+' Conversations you start, help articles and workflow notices to customers each ask separately. A limit, a review or an ask in the company\'s policy still applies.'},
 [OUTSIDE_ANSWER]:{covers:'This yes sends this answer in the other desk and also covers your later answers to customers there within the owner’s money rules: they are sent without asking, until the end date the owner chooses or until he takes the yes back.',
  does_not_cover:markToAsk+' Replies to tickets kept in HappyToHelp have a yes of their own.'},
 [ARTICLE]:{covers:'This yes publishes this exact draft and also covers later help articles, until the owner takes it back.',
  does_not_cover:'An article that you say decides something about money, such as a price or a refund, still asks each time, and so does a sum that no published article names, unless the company\'s policy has a rule for it. Replies to customers, conversations you start and workflow notices each ask separately.'},
 [WORKFLOW_NOTICE]:{covers:'This yes covers the listed recipients for this change. If the change succeeds with confirmed recipients and no earlier permission is on hold, this yes also covers notices triggered by later changes until the owner takes it back.',
  does_not_cover:'Replies to customers, conversations you start and help articles each ask separately.'},
 [START_ONCE]:{covers:'This yes sends this text once, to the people named in this request.',
  does_not_cover:'Every other conversation you start asks again, unless the owner allows mails to that one address: set ask_for_address when he wants that. Replies to customers have a yes of their own.'},
 [FOLLOW]:{covers:'This yes runs this pull and also covers every later pull from this Zendesk, until the owner takes it back.',
  does_not_cover:'Replies to customers have a yes of their own. Uploading and applying your own files follows the company\'s policy.'},
}
const oneKind=(name:string)=>({covers:`The owner chooses: a yes to this one answer, or a yes that sends it and also covers your later answers of the kind “${name}”: they are sent without asking, until the end date he chooses or until he takes the yes back. You decide what belongs to the kind, and he is told so. Put nothing under it that he would not expect there.`,
 does_not_cover:'Every other answer asks as before, and so does each one of the kind that falls outside the owner’s money rules or that you mark with ask_owner. If he sends only this one or says no, do not ask for the kind again.'})
const oneAddress=(address:string)=>({covers:`The owner chooses: a yes to this one mail, or a yes that sends it and also covers your later mails that go to ${address} alone, replies and new ones: they are sent without asking, until the end date he chooses or until he takes the yes back.`,
 does_not_cover:'A mail that anybody else gets or reads too, mails to any other address, each one outside the owner’s money rules or marked ask_owner. Files follow the choice in replies.files. If he sends only this one or says no, do not ask for the address again unless he asks for it.'})
const offerKind=' He can also say yes to one kind of answer alone: when he sent several of a kind as you wrote them, offer it once with ask_for_kind on the next one. kinds shows the record. When he wants it for one address alone, such as a supplier, set ask_for_address on the next mail to it.'
const localReplies='Without a Business, the owner cannot give a lasting yes to one kind of answer. In Agents under Agent policy, the owner can choose Allow for “Sending outside the company”. For a saved policy, the owner can use Edit policy document to set the external rule to autonomous. This lets ordinary answers go out without asking and can allow other external messages too. Answers marked ask_owner still wait for the owner.'

function kindNotAsked(env:Env,origin:string,saved:SavedApproval){
 if(!installationTrust(env,origin)&&!asksOnly(env))return localReplies
 return 'He is not asked for a yes to the kind with this answer: '+(asksOwner(saved.tool,saved.args)?'this answer needs a yes of its own. Ask with the next ordinary answer of the kind.':'the company’s policy limits or reviews these answers, asks somebody besides the owner, or was reviewed as a whole.')
}
/** `rules`: the policy's own rules that ask. None ask where only the first reply waits. */
const allowReplies=(rules:string[],url:string)=>`The owner can allow ordinary replies from now on in Business policy (${url}): ${rules.length?'change the rule '+rules.join(', '):'add a rule for the class external'} so that messages to known customers run without asking. That Business rule can also allow conversations you start, help articles and workflow notices. The owner controls replies about money separately in HappyToHelp under Agents. A reply marked ask_owner always waits.`

/** What to pass on so that the owner's Business shows a held call on his Today, or null when he alone cannot answer it. */
export async function todayRequest(env:Env,options:AgentDoorOptions,approvalId:string){
 const row=await env.DB.prepare('SELECT saved FROM agent_door_approvals WHERE id=?').bind(approvalId).first<{saved:string}>()
 const saved=row&&JSON.parse(row.saved) as SavedApproval,found=saved&&await businessRequest({options,tools:[],now:Date.now},approvalId,saved)
 return found&&{tool:BUSINESS_REQUEST_TOOL,arguments:found}
}
const tellOwner=(url:string,today:boolean)=>today
 ?`The owner does not know yet that this waits. Put it on his Today, once: pass the arguments of business_request in this answer, unchanged, to ${BUSINESS_REQUEST_TOOL} at the Business, then the need it returns to session.report. If you have already done that for this request, do not do it again. If the Business refuses, read why: an approval that is over needs nothing more, and for anything else follow what the refusal says and pass the same arguments again. Never make this call again only to deliver the request, and send no link to it outside Today. It waits at ${url} .`
 :`Nobody else tells the people who can answer that this waits. It waits at ${url} . If the owner has to answer, ask through the Business with a need of kind company_review: its page is the address of this HappyToHelp, its rule says why this was held, and its because says that it waits under Agents.`

/** Plain words for one held call, from the approval that was really opened. `today`: the answer carries a business_request. */
export async function heldWords(env:Env,origin:string,approvalId:string,today=false){
 const row=await env.DB.prepare('SELECT saved FROM agent_door_approvals WHERE id=?').bind(approvalId).first<{saved:string}>()
 const saved=row&&JSON.parse(row.saved) as SavedApproval
 if(!saved?.tool||'tombstone' in saved)return null
 const kind=saved.standing?.surface,first=isAddress(kind)?oneAddress(String((saved.summary as {recipients?:string[]}).recipients?.[0]??'')):isKind(kind)?oneKind(String(saved.args?.kind)):kind===undefined?undefined:standingWords[kind]
 // It asked for a yes to a kind, and this request cannot give one.
 const notKind=saved.args?.ask_for_kind===true&&!isKind(kind)?{kind_not_asked:kindNotAsked(env,origin,saved)}:{}
 const notAddress=saved.args?.ask_for_address===true&&!isAddress(kind)?{address_not_asked:'He is not asked for a yes to the address with this mail: '+(asksOwner(saved.tool,saved.args)?'this mail needs a yes of its own. Ask with the next ordinary mail to it.':'the company’s policy limits or reviews these mails, asks somebody besides the owner, or was reviewed as a whole.')}:{}
 const own=saved.principal.source==='local'&&isOwnKeyAgent(saved.principal.agent.id)
 const tell_owner=own&&!today?`Ask the owner to review this request under Agents at ${saved.result.approval!.url} .`:tellOwner(saved.result.approval!.url,today)
 // A read takes no idempotency_key: the door knows it again by the requestState it answered with.
 const after=saved.key===null?'Nothing more is needed from you after that until the answer is yes. Then make the same call with the requestState of this answer to get its result. Without it the same call asks him a second time.'
  :'Nothing more is needed from you after that: this call runs by itself when the answer is yes. Do not send it again or another way. The same idempotency_key returns its result.'
 const why=asksOwner(saved.tool,saved.args)?toolHold(saved.args):null
 if(addsPerson(saved.tool,saved.args))return {covers:(why?holdSentence(saved.tool,why)+' ':'')+'This yes adds this one person and sends them this text once.',does_not_cover:'Every other person you ask for asks again.',tell_owner,after_approval:after}
 if(why&&saved.tool==='happytohelp.articles.publish')return {covers:holdSentence(saved.tool,why)+' This yes publishes this one article.',
  does_not_cover:'It allows no other article. A signed policy allowing autonomous work can let an ordinary article go out without a first request. Inspect publication_requests in happytohelp.articles.read.',how_to_allow_articles:allowArticles(await moneyRuleAt(env,origin)),tell_owner,after_approval:after}
 if(asksOwner(saved.tool,saved.args)&&saved.tool!==REPLY_TOOL)return {covers:(why?holdSentence(saved.tool,why)+' ':'')+'This yes covers this one call.',does_not_cover:'It allows nothing else, and no lasting yes frees it.',...notKind,...notAddress,tell_owner,after_approval:after}
 if(asksOwner(saved.tool,saved.args))return {covers:why?holdSentence(saved.tool,why)+' This yes sends this one reply.':'This yes sends this one reply, which you marked with ask_owner.',
  does_not_cover:'It allows no other reply. Whether an ordinary reply needs a yes stays as it was. '+markToAsk,...notKind,...notAddress,tell_owner,after_approval:after+' You may tell the customer in an ordinary reply that you have asked. Do not promise anything in it and do not name the sum, without checking the owner’s rules. Neither that nor a new message from the customer cancels this. When you come back, read the ticket with happytohelp.conversations.read: ticket.asked_owner shows his yes or his no and what to do next. happytohelp.conversations.list with needs_reply names under owner_answers each ticket where he said no, or said yes and nothing was sent.'}
 const {rt}=runtime(env,origin),howTo=async(rules:string[])=>({how_to_allow_replies:allowReplies(rules,setupUrl(rt,await policyState(rt)))})
 // A reviewed /2 policy is followed only as it was reviewed, so no rule can be added to it.
 if(first&&kind===ARTICLE)return {...first,tell_owner,after_approval:after+' Other article requests keep waiting for their own answers. Check publication_requests in happytohelp.articles.read. Use happytohelp.articles.withdraw only on an obsolete request of yours.'}
 if(first)return {...first,...notKind,...notAddress,tell_owner,after_approval:after+(kind===START_ONCE?'':' Others of this kind that wait at that moment are not sent by this yes: make each of those calls again with a new idempotency_key.'),
  ...(kind===REPLY&&!saved.evidence.effect?await howTo([]):{})}
 if(own)return {covers:'This yes covers this one call only.',does_not_cover:'It gives no permission for later calls.',...notKind,...notAddress,tell_owner,after_approval:after}
 const decision=saved.result.decision,rules=[...new Set((decision?.classes??[]).flatMap(item=>item.do==='approval'&&item.rule?[item.rule]:[]))]
 return {covers:'This yes covers this one call only.',does_not_cover:'The next one asks again, because the company\'s own policy asks for a yes each time.',...notKind,...notAddress,tell_owner,after_approval:after,
  ...(saved.tool===REPLY_TOOL?await howTo(rules):{})}
}

export function runtime(env:Env,origin:string){
 const options={seed:'happytohelp',name:'HappyToHelp',specialist:'support agent',db:env.DB,origin,trust:installationTrust(env,origin),people:happyPeople(env),requireLocalPolicy:true,tools:[]} as unknown as AgentDoorOptions
 const tool={standing:externalKind(REPLY),effectPolicy:{surfaces:[REPLY]}} as unknown as ToolDefinition
 return {rt:{options,tools:[],now:Date.now} as Runtime,tool}
}

/** Whether an ordinary reply needs a yes now, decided by the same policy code the call itself meets. */
export async function replyPermission(env:Env,ctx:Pick<ToolContext,'origin'|'agent'|'grant'>&Partial<Pick<ToolContext,'scopes'|'consent'>>){
 const {rt,tool}=runtime(env,ctx.origin),state=await policyState(rt),trust=rt.options.trust,url=setupUrl(rt,state)
 const effects=!!state.effectAdoption,facts={measure:1,...(effects?{}:{counterparty:'known' as const})}
 const document=effects&&ctx.grant?.catalogue==='rer-agent-classes/1'?state.effectAdoption!.predecessor?.document??null:state.document
 const call={specialist:ctx.agent.specialist??null,agent:ctx.agent.id,classes:[{class:document?.catalogue==='rer-agent-classes/2'?'customer-send' as const:'external' as const,facts}]}
 const decision=decidePolicy(rt,{document,revision:state.revision,usageToday:()=>0,call})
 if(!ctx.consent&&isOwnKeyAgent(ctx.agent.id)){
  if(!ctx.scopes?.includes(REPLY_TOOL))return {state:'blocked',explanation:`This key cannot send replies. The owner can make a Look, work and ask key at ${ctx.origin}/agents/keys. The agent policy still applies.`}
  const limits=asksOnly(env)?await readLimits(env.DB):null
  const limit=limits?.document&&decidePolicy(rt,{document:limits.document,revision:limits.revision,usageToday:()=>0,call}).result
  if(decision.result==='blocked'||limit==='blocked')return {state:'blocked',explanation:'The current policy blocks replies to customers.'}
  const named=document?.rules.some(rule=>rule.class==='external'&&rule.id===decision.classes[0].rule)
  if(trust||!named||decision.result==='approval'||limit==='approval')return {state:'each_reply_asks',explanation:`Each reply waits for approval under Agents at ${ctx.origin}/agents. Once approved, it is sent automatically.`,does_not_cover:'One approval covers just that reply.',
   ...(!trust&&!limits?{how_to_allow_replies:localReplies}:{})}
 }
 const rules=decision.classes.flatMap(item=>item.rule?[item.rule]:[])
 const stands=trust&&state.business&&(effects
  ?!!effectStanding(tool,REPLY,document,decision,state.effectAdoption!.owner,state.effectAdoption!.surfaces)
  :standingApplies(tool,REPLY,document,decision,{seed:rt.options.seed,specialist:ctx.agent.specialist??null,agent:ctx.agent.id}))
 const others=standingWords[REPLY].does_not_cover
 const yes=stands&&await activeStanding(rt,REPLY,state.business!,trust.installationId)
 if(stands)return yes
  ?{state:decision.result==='review'?'allowed_with_review':'allowed',explanation:'The owner has said yes to replies: happytohelp.conversations.reply sends without asking, '+(yes.until?`up to and including ${yes.until} (UTC). The next reply after that day asks the owner again. He can take the yes back before.`:'until the owner takes the yes back.')+(decision.result==='review'?' A person looks at them afterwards.':''),...(yes.until?{until:yes.until}:{}),does_not_cover:others}
  :{state:'first_reply_asks',explanation:'Only your first reply waits for the owner. '+standingWords[REPLY].covers+' You do not need a yes for each reply.'+offerKind,does_not_cover:others,...(effects?{}:{how_to_allow_replies:allowReplies([],url)})}
 switch(decision.result){
  case 'autonomous':return {state:'allowed',explanation:'The company\'s policy lets replies to customers go out without asking, within any limit it sets.',does_not_cover:markToAsk+' Past a limit, the policy\'s next rule decides.'}
  case 'review':return {state:'allowed_with_review',explanation:'Replies to customers go out at once, and a person looks at them afterwards.',does_not_cover:markToAsk+' Past a limit, the policy\'s next rule decides.'}
  case 'approval':return {state:'each_reply_asks',explanation:'The company\'s own policy asks for a yes on every reply. One yes covers one reply, which is then sent by itself.'+(effects?'':offerKind),does_not_cover:'The next reply asks again.',how_to_allow_replies:allowReplies(rules,url)}
  case 'blocked':return {state:'blocked',explanation:'The company\'s policy does not let you send replies to customers.',how_to_allow_replies:allowReplies(rules,url)}
  default:return {state:'not_set',explanation:'The company\'s policy does not say yet whether you may send replies. The owner answers that in Business policy.',how_to_allow_replies:`The owner sets it at ${url}.`}
 }
}
export const replyPermissionSchema={type:'object',description:'Whether an ordinary reply to a customer needs a yes now, from the policy in force: state is allowed, first_reply_asks, each_reply_asks, allowed_with_review, blocked or not_set. explanation and does_not_cover say what one yes covers and what it does not. how_to_allow_replies says what the owner can change. mentions_of_money explains the separate choice for decisions and sums, stricter rules and how the owner changes them.',properties:{files:{enum:['policy','ask_owner'],description:'For replies and first emails with file_ids, policy means the usual mail and sensitive information rules decide. With ask_owner the owner also approves each mail with a file. The owner changes this in Agents under Agent policy.'},kinds:kindsSchema,addresses:{type:'array',description:'The addresses the owner has a lasting yes for. A mail that goes to one of them alone, a reply or a new one, goes out without asking until that last day, subject to the rules for money, ask_owner and files.',items:{type:'object',properties:{address:{type:'string'},until:{type:'string'}},required:['address'],additionalProperties:false}}}}
