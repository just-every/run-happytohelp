import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {askReason} from './ask-owner'
import {ANSWER_TOOL,READ,WITHDRAW} from './outside-desk-names'
import {wordsOf} from './owner-today'
import {redacted} from './read'

/** A personal key has its own agent. A Business can grant the same agent
 * several consents. A fresh token for the same access is enough. */
export function ownRequest(ctx:ToolContext,{principal:p}:SavedApproval){
 return p.agent.id===ctx.agent.id&&p.person.id===ctx.person.id&&p.clientId===ctx.clientId&&p.consent===ctx.consent
  &&p.grant?.business===ctx.grant?.business&&p.grant?.installation===ctx.grant?.installation&&p.grant?.subject===ctx.grant?.subject
  &&ctx.scopes.includes(ANSWER_TOOL)
}

export const answerOffset={type:'integer',minimum:0,description:'Continue from next_answer_offset on the same ordinary list or numbered ticket. Start over after a withdrawal, edit or decision.'}
export const moreAnswers={type:['integer','null'],description:'If present, continue with answer_offset on the same request. Check every waiting proposal before reporting.'}
export const terms='Your own pending proposals carry asked_at, your_words, why_you_asked, then and owed. These are proposed terms only. An owner revision is marked owner_revised and stays with the owner.'
export const waiting=(answer:string)=>answer==='waiting'||answer==='overtaken'

/** Read the exact approved-for-review text, including normalization. Redact
 * before shortening. A replacement written by the owner is theirs to review. */
export function proposal(saved:SavedApproval,asked_at:string|null,room:number){
 const {args}=saved
 if(args.owner_revision)return {asked_at,owner_revised:true,next:'The owner replaced this reply. Ask them to check their revision. Do not withdraw it or write a duplicate.'}
 const words=redacted(wordsOf(saved).text)
 const cut=words!==undefined&&words.length>room
 return {asked_at,your_words:words===undefined?null:cut?words.slice(0,room).replace(/[\uD800-\uDBFF]$/,''):words,
  ...(cut?{cut:true}:{}),why_you_asked:askReason(args)??null,then:args.then??'unchanged',owed:args.owed??null}
}

export function stillAsked(answers:readonly {answer:string}[],more:number|null){
 const count=answers.filter(({answer})=>waiting(answer)).length
 const check=count?` Check owner_answers first. ${count} waiting or overtaken on this page. Compare your_words, why_you_asked, then and owed with today’s date, the ticket and the owner’s records. These are proposals, separate from saved drafts and confirmed replies. Read waiting_answers in ${READ} for full words. A yes can send outdated words. For a refund already paid or a day that passed, take back only your obsolete request with ${WITHDRAW} and its id and approval_id. Confirm withdrawal, reread and use ask_owner again for a replacement. Leave valid offers and owner edits alone. Tell the owner which earlier requests still need checking.`:''
 return check+(more===null?'':` Continue owner_answers with answer_offset ${more}. Restart after a decision or withdrawal.`)
}
