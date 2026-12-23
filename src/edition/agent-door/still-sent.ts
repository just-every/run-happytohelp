import type {Env} from '../../platform/env'
import type {JsonSchema} from '../../vendor/agent-base/modules/agent-door/index'
import {automaticMessageIds,readAutomaticMessages} from '../../modules/management/automatic-messages/state'

const quiet='happytohelp.ai_replies.draft or .off with turn_off'
const known={
 away_reply:['The away message, posted once in a chat when a customer writes while the team is away','happytohelp.away_message.set with on false, happytohelp.notices.hold, or '+quiet],
 request_received:['The email that a request was received, once for a new ticket','happytohelp.notices.hold, or '+quiet],
 ticket_solved:['The email that a request was solved, once for a ticket','happytohelp.notices.hold, or '+quiet],
 chat_rating:['The question for a rating in a solved chat','happytohelp.notices.hold, or '+quiet],
 survey:['The satisfaction survey after a ticket is solved','happytohelp.notices.survey.hold for email invitations, or '+quiet+' for all of them'],
 workflow_emails:['Emails to the customer that a published workflow sends','happytohelp.notices.workflow.hold'],
 ai_replies:['Answers written by AI, whenever an assistant is ready','happytohelp.ai_replies.draft or .off'],
 proactive_help:['Offers of help written by AI, to visitors who allowed it','happytohelp.ai_replies.draft or .off'],
} as const
type Kind=keyof typeof known

/** Every message a customer still gets here although no person or agent sends it, and what stops each one. */
export async function stillSent(env:Env,projectId:string){
 const state=await readAutomaticMessages(env,projectId)
 const own=state.messages.filter(({id,on})=>on&&!state.held.includes(id)).map(({id})=>id as Kind)
 return [...own,...(Object.keys(state.others) as (keyof typeof state.others)[]).filter(id=>state.others[id])]
  .map(message=>({message,what:known[message][0]+(message==='survey'&&state.survey_held?'. Its email invitations are on hold; the ones by SMS or social message are not':''),turn_off:known[message][1]}))
}
export const stillSentSchema={type:'array',
 description:'Every message that still goes to customers by itself, without a person or agent sending it. Empty means none does. A rule to ask before customer messages holds what agents send, not these.',
 items:{type:'object',additionalProperties:false,required:['message','what','turn_off'],
  properties:{message:{enum:Object.keys(known)},what:{type:'string'},turn_off:{type:'string',description:'What stops it at this door. A person can also do it in Settings.'}}}} satisfies JsonSchema

export const turnOffInput={type:'array',maxItems:automaticMessageIds.length,uniqueItems:true,items:{enum:[...automaticMessageIds]},
 description:'Messages from goes_out_by_itself to turn off for good in the same step. Ask the owner which to keep. What you leave out stays as it is.'} satisfies JsonSchema
