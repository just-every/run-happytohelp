/** What HappyToHelp does with a message, in the words both the agent's answer and the owner's page use. */
export type Lands='new'|'joined'|'held'|'refused'|'duplicate'|'cannot_tell'
export const lands:Record<Lands,string>={
 new:'HappyToHelp opens a ticket for it',joined:'HappyToHelp puts it in a ticket that is already there',held:'HappyToHelp sets it aside for review and opens no ticket',
 refused:'HappyToHelp refuses it',duplicate:'HappyToHelp takes it as a second copy and opens nothing',cannot_tell:'Nobody can tell where it would go',
}
export type Note='no_words'|'no_words_left'|'below_quote'|'spam'|'not_on_ticket'|'same_message_id'|'same_words'|'not_connected'|'no_address'|'open_chat'|'follow_up'|'other_matter'|'solved_early'|'machine'|'looks_like_machine'|'no_more_mail'
export const notes:Record<Note,string>={
 no_words:'It has no text and no file, and HappyToHelp does not take a mail for its subject alone. No person sees it and nobody is told.',
 no_words_left:'Nothing is left of it once the quoted mail is cut away, because the customer wrote only below the quote. No person sees it and nobody is told.',
 below_quote:'What the customer wrote below the quoted mail is not shown in the ticket.',
 spam:'The mail server had marked it as spam. Nobody is told; it is seen only by someone who looks through the mail set aside.',
 not_on_ticket:'It answers a ticket from an address that is not in that ticket. Nobody is told; it is seen only by someone who looks through the mail set aside.',
 same_message_id:'It has the same Message-ID as another message here.',
 same_words:'The same person sent the same words at the same moment. This takes it for one mail to two addresses; only its Message-ID could prove it.',
 not_connected:'It came in by a way that does not reach HappyToHelp until you connect it.',
 no_address:'The customer’s address is not given, so another open ticket of the same customer may have taken it.',
 open_chat:'The same address has an open chat. Whether HappyToHelp knows both as one customer depends on how the chat was signed in.',
 follow_up:'The ticket it answers was closed, so this one is a linked follow-up.',
 other_matter:'The old service had this in a ticket of its own. Here it goes into the customer’s ticket that is still open.',
 solved_early:'The answer to the other message solves that ticket while this one still waits, and the customer may be told that it is solved.',
 machine:'A program wrote it. It stays in the ticket without opening it again, and nobody is told.',
 looks_like_machine:'HappyToHelp takes it for mail from a program, so the customer gets no automatic mail and nobody is warned when the answer is late.',
 no_more_mail:'The customer asked for no more mail. HappyToHelp understands this by itself only in English; in other words the customer still gets the first notice, until a person marks them.',
}
export type AutomaticMail='received'|'solved'|'reminder'
export const automaticMail:Record<AutomaticMail,string>={received:'We received your request',solved:'Your request is solved',reminder:'A reminder that you wait for the customer'}
