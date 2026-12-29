import {deskName} from '../other-desk'
import type {DoorVendor} from './source'

const later='in a later file',stays='What is here stays as it is.',note='happytohelp.conversations.note'
/** What a file of each service calls its records. Zendesk and Freshdesk wrap each in its kind, the others name it in `type`. */
const FILES:Record<DoorVendor,{ticket:string;messages:string;requester:string;author:string}>={
 zendesk:{ticket:'ticket',messages:'comments',requester:'the {"user":…} line of its requester',author:'of everybody who wrote on it'},
 freshdesk:{ticket:'ticket',messages:'conversations',requester:'the {"contact":…} line of its requester',author:'the {"contact":…} or {"agent":…} line of everybody who wrote on it'},
 intercom:{ticket:'conversation',messages:'conversation_parts',requester:'its contact',author:'of everybody who wrote in it'},
 helpscout:{ticket:'conversation',messages:'threads',requester:'its customer',author:'of everybody who wrote in it'},
}

/** What an agent can do about a record its file could not bring in, by the reason the review gives. */
function records(vendor:DoorVendor):Record<string,string>{
 const desk=deskName(vendor),{ticket,messages,requester,author}=FILES[vendor],zendesk=vendor==='zendesk'
 const readMessages=`Read the whole ${ticket} from ${desk}, with all its "${messages}", and send it ${later}.`
 const sendPerson=`Send the ${ticket} again ${later}, with ${requester} and ${author}.`
 const carryOver=`Read in ${desk} what is new there, and carry over what matters with ${note}.`
 return {
  source_changed_conflict:stays+` It was imported earlier and reads otherwise in ${desk} now. `+(vendor==='helpscout'?`A conversation from Help Scout comes in once. ${carryOver}`:`For a changed message, only that message is left out. New messages may still come in. A correction added with ${note} is private and cannot replace a public reply.`),
  native_target_conflict:stays+` It is held here under the same ${desk} ID with other contents. Change it here if ${desk} is right.`,
  native_target_missing:'It was imported and has been removed here since. It is not brought back.',
  ticket_group_access_unavailable:`Send the ticket again ${later}, with the {"group":…} line of its group. The group must have "is_public":true. Tickets of a private group stay in ${desk}.`,
  comment_conversation_unavailable:`Its ${ticket} is not here. `+readMessages,
  ticket_comments_required:readMessages,
  conversation_parts_count_invalid_or_incomplete:`Some of its messages are missing in this file. `+readMessages,
  another_new_message_refused:`Another new message of the same ${ticket} cannot come in, so none of its news does. Do what helps with that one, then send the ${ticket} again ${later}, whole and with the people in it.`,
  conversation_contact_unavailable:sendPerson,
  conversation_author_unknown:sendPerson,
  comment_author_role_missing:sendPerson,
  author_missing:sendPerson,
  conversation_contact_rejected:`Its requester was refused in this file. Do what the review says for that person, then send the ${ticket} again ${later}.`,
  comment_author_conflict:`Somebody who wrote it was refused in this file. Do what the review says for that person, then send it again ${later}.`,
  copy_has_another_requester:`This copy of a conversation from here belongs to somebody else in ${desk} now, who must not see that conversation. ${carryOver}`,
  conversation_closed_here:`The conversation is closed here for good, and its copy is still open in ${desk}. Read in ${desk} what is new there, and answer the customer in a new ticket.`,
  // Only a Zendesk file joins its people to those who first wrote here (own-people.ts).
  native_contact_email_conflict:'Somebody here already has this address and stays as they are. '+(zendesk
   ?`Nothing here proves yet that the address is theirs. A mail from it that passed its sender check, a portal sign-in or a signed chat widget proves it. After that, send the person and their tickets again ${later}, and they come in. An address that belongs to a teammate, or to two people here, joins nobody: ${carryOver[0].toLowerCase()+carryOver.slice(1)}`
   :`A file from ${desk} does not join the two, also when a checked mail or a portal sign-in has proved the address here. ${carryOver}`),
  native_contact_identity_conflict:'Another customer here already has this external ID. A person here has to look at the two before this one can come in.',
  duplicate_source_email:`Two people in this file have the same address. Merge them in ${desk}, or leave one address out, then send them again ${later}.`,
  conflicting_duplicate_id:'This file has it twice with different contents. Drop the review with happytohelp.import.discard, keep the newer one, and upload the file again.',
  earlier_rejection_holds_source_id:`An older import refused it and still holds its ID. Undo that import with happytohelp.import.undo, then send it again ${later}.`,
 }
}

export function recordHelp(vendor:DoorVendor,reasons:string[]){
 const words=records(vendor),known=[...new Set(reasons.flatMap(reason=>reason.split('; ')))].filter(reason=>Object.hasOwn(words,reason))
 return known.length?{whatToDo:Object.fromEntries(known.map(reason=>[reason,words[reason]]))}:{}
}

/** The same for a call that was refused whole. */
const calls=(vendor:DoorVendor):Record<string,string>=>({
 import_attribution_missing:'An earlier file was taken out only in part, or files after it stayed, so a later file cannot be compared with it. Call happytohelp.import.undo for it again until its job says undone, and undo the files applied after it, last one first. Then preview this file again.',
 import_superseded:'Another file was applied after this one. Undo that one first, with happytohelp.import.undo.',
 native_edit_conflict:'Something this file brought in was changed here since, so taking it out would lose that work, and no more of the file was undone. happytohelp.import.status names what differs.',
 snapshot_withdrawn:'A person was erased here, and the reviewed copy of the files that named them went too. Such a file cannot be applied or undone any more, and a later file cannot be compared with it. '+(vendor==='zendesk'?'The connected Zendesk pull still follows, and an':'An')+' owner or admin can bring the file in under Move in.',
})
export function callHelp(vendor:DoorVendor,code:string){const words=calls(vendor);return Object.hasOwn(words,code)?{reason:words[code]}:{}}
