import type {Env} from '../../platform/env'
import type {JsonSchema} from '../../vendor/agent-base/modules/agent-door/index'
import {automaticMessageIds,readAutomaticMessages} from '../../modules/management/automatic-messages/state'

export const turnOffName='happytohelp.automatic_messages.off'
const off=turnOffName+' for good, or happytohelp.notices.hold until it is restored'
const known={
 away_reply:['The away message, posted once in a chat when a customer writes while the team is away',off],
 request_received:['The email that a request was received, once for a new ticket',off],
 ticket_solved:['The email that a request was solved, once for a ticket',off],
 chat_rating:['The question for a rating in a solved chat',off],
 survey:['The satisfaction survey after a ticket is solved, by email, SMS or social message',turnOffName+' for good, or happytohelp.notices.survey.hold for its emails'],
 workflow_emails:['Emails to the customer that a published workflow sends','happytohelp.notices.workflow.hold. A person changes the workflow itself'],
 ai_replies:['Answers written by AI, whenever an assistant is ready','happytohelp.ai_replies.draft or .off'],
 proactive_help:['Offers of help written by AI, to visitors who allowed it','happytohelp.ai_replies.draft or .off'],
} as const
type Kind=keyof typeof known

/** Every message a customer can get here although no person or agent sends it, on or off, and what stops each one. */
export async function automaticMessages(env:Env,projectId:string){
 const state=await readAutomaticMessages(env,projectId)
 const row=(message:Kind,on:boolean,held=false)=>({message,on,held,what:known[message][0],turn_off:known[message][1]})
 return [
  // A held survey still goes out by SMS or social message.
  ...state.messages.map(({id,on})=>{const held=state.held.includes(id);return id==='survey'?row(id,on,state.survey_held):row(id,on&&!held,held)}),
  row('workflow_emails',state.others.workflow_emails,state.workflow_held),
  row('ai_replies',state.others.ai_replies),row('proactive_help',state.others.proactive_help),
 ]
}
export const automaticMessagesSchema={type:'array',
 description:'Every message HappyToHelp can send a customer by itself, on or off. A rule to ask before customer messages holds what agents send, not these. What a customer asks for there and then, such as a sign-in link or the answer to HELP by SMS, is not listed.',
 items:{type:'object',additionalProperties:false,required:['message','on','held','what','turn_off'],
  properties:{message:{enum:Object.keys(known)},on:{type:'boolean',description:'Whether it goes to customers now.'},
   held:{type:'boolean',description:'Whether a notice hold stops it for now. A hold on the survey stops its emails only.'},
   what:{type:'string'},turn_off:{type:'string',description:'What stops it at this door. A person can also do it in Settings.'}}}} satisfies JsonSchema

export const turnOffInput={type:'array',maxItems:automaticMessageIds.length,uniqueItems:true,items:{enum:[...automaticMessageIds]},
 description:'Messages from automatic_messages to turn off for good. Ask the owner which to keep. What you leave out stays as it is.'} satisfies JsonSchema
