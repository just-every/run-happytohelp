const later='in a later file',stays='What is here stays as it is.'
const readComments='Read all its comments from Zendesk, put them in the "comments" of its {"ticket":…} line, and send that line '+later+'.'
const sendPerson=`Send the ticket again ${later}, with the {"user":…} line of its requester and of everybody who wrote on it.`

/** What an agent can do about a record its file could not bring in, by the reason the review gives. */
const RECORDS:Record<string,string>={
 source_changed_conflict:stays+' It was imported earlier and reads otherwise in Zendesk now. Of a comment, only that comment is left out. If the new words matter, add them with happytohelp.conversations.note.',
 native_target_conflict:stays+' It is held here under the same Zendesk ID with other contents. Change it here if Zendesk is right.',
 native_target_missing:'It was imported and has been removed here since. It is not brought back.',
 ticket_group_access_unavailable:`Send the ticket again ${later}, with the {"group":…} line of its group. The group must have "is_public":true. Tickets of a private group stay in Zendesk.`,
 comment_conversation_unavailable:'Its ticket is not here. '+readComments,
 ticket_comments_required:readComments,
 conversation_contact_unavailable:sendPerson,
 comment_author_role_missing:sendPerson,
 author_missing:sendPerson,
 conversation_contact_rejected:'Its requester was refused in this file. Do what the review says for that person, then send the ticket again '+later+'.',
 comment_author_conflict:'Somebody who wrote it was refused in this file. Do what the review says for that person, then send it again '+later+'.',
 native_contact_email_conflict:'Another customer here already has this address. A person here has to look at the two before this one can come in.',
 native_contact_identity_conflict:'Another customer here already has this external ID. A person here has to look at the two before this one can come in.',
 duplicate_source_email:'Two people in this file have the same address. Merge them in Zendesk, or leave one address out, then send them again '+later+'.',
 conflicting_duplicate_id:'This file has it twice with different contents. Drop the review with happytohelp.import.discard, keep the newer line, and upload the file again.',
 earlier_rejection_holds_source_id:'An older import refused it and still holds its ID. Undo that import with happytohelp.import.undo, then send it again '+later+'.',
}

export function recordHelp(reasons:string[]){
 const known=[...new Set(reasons.flatMap(reason=>reason.split('; ')))].filter(reason=>Object.hasOwn(RECORDS,reason))
 return known.length?{whatToDo:Object.fromEntries(known.map(reason=>[reason,RECORDS[reason]]))}:{}
}

/** The same for a call that was refused whole. */
const CALLS:Record<string,string>={
 import_attribution_missing:'An earlier file was taken out only in part, or files after it stayed, so a later file cannot be compared with it. Call happytohelp.import.undo for it again until its job says undone, and undo the files applied after it, last one first. Then preview this file again.',
 import_superseded:'Another file was applied after this one. Undo that one first, with happytohelp.import.undo.',
 native_edit_conflict:'Something this file brought in was changed here since, so taking it out would lose that work, and no more of the file was undone. happytohelp.import.status names what differs.',
 snapshot_withdrawn:'A person was erased here, and the reviewed copy of the files that named them went too. Such a file cannot be applied or undone any more, and a later file cannot be compared with it. The connected Zendesk pull still follows, and an owner or admin can bring the file in under Move in.',
}
export const callHelp=(code:string)=>Object.hasOwn(CALLS,code)?{reason:CALLS[code]}:{}
