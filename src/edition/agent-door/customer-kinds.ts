import type {ClassAndFacts} from '../../vendor/agent-base/modules/agent-door/index'
import {isKind} from './answer-kind-names'
import {ADDRESS_YES,isAddress} from './address-yes'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {OUTSIDE_ANSWER} from './outside-desk-names'

/** HappyToHelp's customer-reaching kinds, each with what the owner's first yes means, shown on that first ask. */
export const REPLY='happytohelp.conversations.reply.customer'
export const ARTICLE='happytohelp.articles.publish.public'
export const WORKFLOW_NOTICE='happytohelp.workflows.notice.customer'
export const CUSTOMER_KINDS:Readonly<Record<string,string>>={
 [REPLY]:'Your yes sends this reply and lets your manager send replies to customers without asking you, until the end date shown. Files follow your choice in Agent policy. You are still asked about each reply that your manager says gives, promises, refuses or changes money, and about each sum you have not published. Your manager is told to ask about anything else not promised. You can take it back any time.',
 [OUTSIDE_ANSWER]:'Your yes sends this answer in your other desk and lets your manager answer customers there without asking you, until the end date shown with it. You are still asked about each answer that your manager says is about giving or changing money, and about each sum you have not published. Nothing goes out if the customer wrote again or somebody else answered. You can take your yes back at any time.',
 [ARTICLE]:'If this exact draft publishes successfully, your yes lets your manager publish help articles from now on without asking you. You are still asked about each article that your manager says decides something about money, such as a price or a refund, and about each sum you have not published. Your policy still applies. You can take this permission back at any time.',
 [WORKFLOW_NOTICE]:'This change can send a notice only to the recipients shown. If it succeeds with confirmed recipients, your manager can trigger customer notices on later changes without asking you. If an earlier permission is on hold, this yes covers this change alone. Check Standing approvals to review or take back permission.',
}

/** A kind his yes never stands for. It is not the surface a send runs under, so no standing approval can answer it. */
export const START_ONCE='happytohelp.conversations.start.once'
const ONCE:Readonly<Record<string,string>>={
 [START_ONCE]:'Your yes sends this text to the people listed here, once. Your manager asks you again for every other message it starts.',
}
/** A yes to ordinary replies ends by itself. Three months unless he picks another of these days. */
const ENDS:Readonly<Record<string,{days:number;choices:readonly number[]}>>={[REPLY]:{days:90,choices:[30,90,365]},[OUTSIDE_ANSWER]:{days:90,choices:[30,90,365]}}
export const standsOnce=(kind:string)=>Object.hasOwn(ONCE,kind)

/** A reply or an article reaches a customer whenever the tool classes the call external. */
export const externalKind=(kind:string)=>({words:{[kind]:(CUSTOMER_KINDS[kind]??ONCE[kind])!},...(standsOnce(kind)?{once:true as const}:{}),...(ENDS[kind]?{ends:ENDS[kind]}:{}),
 kind:(_args:Record<string,unknown>,_ctx:unknown,classes:readonly ClassAndFacts[])=>classes.some(item=>item.class==='external')?kind:null})

const ONE_KIND='Your yes sends this answer and lets your manager send later ones of the kind it names here without asking you, until the end date shown with it. Every other answer still asks you. You can take your yes back at any time.'
/** Ordinary answers to customers: a yes to all of them, to one kind the agent names (answer-kind-names.ts), or to one address (address-yes.ts). Neither is known
 * beforehand, so `words` answers for each of this tool's when it is asked for one. */
export function answerKind(tool:string,every:string){
 const all=externalKind(every),named=(surface:unknown)=>isKind(surface,tool)?ONE_KIND+(tool===REPLY_TOOL?' Files follow your choice under Agent policy.':''):tool===REPLY_TOOL&&isAddress(surface)?ADDRESS_YES:null
 return {...all,words:new Proxy(all.words,{get:(words,surface)=>named(surface)??Reflect.get(words,surface),
   getOwnPropertyDescriptor:(words,surface)=>named(surface)?{value:named(surface),enumerable:true,configurable:true}:Reflect.getOwnPropertyDescriptor(words,surface)}),
  kind:(args:Record<string,unknown>,ctx:unknown,classes:readonly ClassAndFacts[])=>{
   const surface=all.kind(args,ctx,classes)
   return surface&&args.ask_for_kind===true&&isKind(args.kind_id,tool)?args.kind_id:surface
  }}
}
