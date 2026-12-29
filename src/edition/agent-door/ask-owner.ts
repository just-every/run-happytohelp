import type {AgentDoorOptions,ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {REPLY_TOOL,START_TOOL} from '../../platform/agent-message-tools'
import {ANSWER_TOOL} from './outside-desk-names'
import {invalidArgument} from './refusals'
import type {MoneyRule} from './money-rule'
import {fileHold} from './files-with-mail'

/** The manager's own mark on a reply that needs the owner's own yes. Its value is the reason the owner reads. */
export const askOwnerInput={ask_owner:{type:'string',minLength:1,maxLength:300,
 description:'Only for a reply that needs the owner\'s own yes: it gives or promises something, or goes outside what the company has already promised. Say why in one short sentence. The owner reads it, the customer does not. The call then always waits, also when replies are allowed. A reply with money set to decides waits without this too, and your reason helps the owner to decide. Leave it out for every other reply. This is also how you ask the owner: write the reply that would give it, set this, and he says yes or no. A private note does not ask him. The answer to the held call carries business_request: pass its arguments, unchanged, to native_approval.reference at the Business, then the need it returns to session.report, and the request shows on the owner\'s Today. Without a business_request, or if the Business refuses it, give him the approval link. The request keeps waiting when the customer writes again, and his answer stands under ticket.asked_owner in happytohelp.conversations.read. A no, or a yes whose words were not sent, is also named under owner_answers when you list happytohelp.conversations.list with needs_reply.'}} as const
/** Said wherever an agent hears that replies are allowed, or will be. */
export const markToAsk='A yes to ordinary replies does not cover money. You judge each reply and say it in money: decides when it gives, promises, refuses or changes money, which asks the owner for a yes of its own, and none when it does not, which lets it go like any other reply. Without that, no reply goes out that the owner has not read. A sum that is in no published help article asks him whatever you say. Set ask_owner, with your reason, on a reply that decides about money and on any other that goes outside what the company has already promised.'

/** Waits for the owner's own yes: marked by the manager with its reason, or held by HappyToHelp itself, which says why. */
export const asksOwner=(tool:unknown,args:unknown)=>Object.hasOwn(nouns,String(tool))&&!!args&&typeof args==='object'&&Object.hasOwn(args,'ask_owner')
const nouns:Readonly<Record<string,readonly [string,string]>>={[REPLY_TOOL]:['reply','sends'],[START_TOOL]:['message','sends'],[ANSWER_TOOL]:['answer','sends'],'happytohelp.articles.publish':['article','publishes']}
/** Why HappyToHelp holds it, or null for the manager's own mark. */
export const toolHold=(args:Record<string,unknown>)=>args.ask_owner&&typeof args.ask_owner==='object'?(args.ask_owner as {why:string}).why:null
export const holdSentence=(tool:string,why:string)=>`HappyToHelp holds this ${nouns[tool]![0]} for the owner because ${why}.`
export const askReason=(args:Record<string,unknown>)=>{const why=toolHold(args);return why?`HappyToHelp: ${why}`:args.ask_owner}

/** How the owner lets articles go in future. `rule_at` is where his policy takes a rule, saved with the hold; one from before had none. */
function futureArticles(ask:unknown,articleVersion:unknown){
 if(!ask||typeof ask!=='object'||!Object.hasOwn(ask,'rule_at'))return []
 const at=(ask as {rule_at:string|null}).rule_at
 // Keep the exact summary of requests that were opened before this change.
 const ordinary=articleVersion?'Your policy can let ordinary pages go out without a first request. A lasting yes to articles does not cover this request. '
  :'An article that decides nothing about money and names no unpublished sum needs only your lasting yes to articles, which you give once, on the first of them. '
 return [ordinary
  +(at?`To let articles like this one go too, add a rule to your Business policy that lets the class money run for the public: ${at} . Your manager has the exact rule. Until then each of them asks you.`
   :'Your company\'s policy was reviewed as a whole and takes no added rule, so each article like this one asks you.')]
}
/** What the owner reads first on such a request. */
export function askOwnerItems(tool:string,args:Record<string,unknown>){
 if(!asksOwner(tool,args))return []
 const why=toolHold(args),[noun,verb]=nouns[tool]!,reason=why??String(args.ask_owner).trim()
 if(!reason)throw invalidArgument('ask_owner',`why this ${noun} needs the owner’s own yes, in one short sentence. Leave it out for an ordinary ${noun}`)
 return [why?`HappyToHelp holds this ${noun} for your own yes, because ${why}.`:`Your manager asks for your own yes to this ${noun}. Its reason: ${reason}`,`Your yes ${verb} this ${noun} only. It does not let your manager ${verb==='sends'?'send':'publish'} any other ${noun}.`,...futureArticles(args.ask_owner,args.article_version)]
}
/** Such a call is never carried out without a person's yes to it, whatever let it run. */
export function requireOwnerYes(tool:string,args:Record<string,unknown>,ctx:Pick<ToolContext,'approvers'>){
 if(asksOwner(tool,args)&&!ctx.approvers.length)throw new ToolRefusal('approval_required',undefined,{reason:`This ${nouns[tool]![0]} waits for the owner's own yes and nobody has said yes to it. Nothing was sent.`})
}

/** A first message to somebody who is not here yet. Only the owner can say that the company knows them. */
export const addsPerson=(tool:unknown,args:unknown)=>tool===START_TOOL&&!!args&&typeof args==='object'&&Object.hasOwn(args,'new_person')
export function requireYesToPerson(args:Record<string,unknown>,ctx:Pick<ToolContext,'approvers'>){
 if(addsPerson(START_TOOL,args)&&!ctx.approvers.length)throw new ToolRefusal('approval_required',undefined,{reason:'Nobody has said yes to this person. Nobody was added and nothing was sent.'})
}

/** Holds such a call, or a first message to a new person, for the owner under any policy that would let it run, and beside a policy that asks somebody else.
 * The shared door records no standing approval for such a hold, and none answers it. Where the owner's own rule lets a small sum go,
 * the record names that rule. Every other call is decided as if this were not here. */
export function holdForOwner({people,trust}:Pick<AgentDoorOptions,'people'|'trust'>):NonNullable<AgentDoorOptions['companyPolicy']>{
 return {applies:(tool,args)=>asksOwner(tool,args)||addsPerson(tool,args)||Object.hasOwn(args,'money_rule'),
  async decide({tool,args},{person}){
   const asked=asksOwner(tool,args),added=addsPerson(tool,args),why=asked&&toolHold(args)
   if(!asked&&!added){const {id,revision}=args.money_rule as MoneyRule;return {decision:'allow',rule:'money:'+id,revision:String(revision)}}
   // The Business's name for the owner is known only while this tool answers to a Business. One that may only ask has none here.
   const member=trust?await people.businessMember?.(person):null
   return {decision:'hold',rule:asked?why===fileHold?'mail-carries-file':why?'reply-names-money':'reply-asks-owner':'new-person-asks-owner',revision:'1',approvers:[member?.role==='owner'?`person:${member.id}`:'role:owner'],wait:'P30D'}
  }}
}
