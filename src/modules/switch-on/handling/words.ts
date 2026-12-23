/** What HappyToHelp itself does with a message, in the words both the agent's answer and the owner's page use. */
export type Lands='new'|'joined'|'held'|'duplicate'|'cannot_tell'
export const landsWords:Record<Lands,string>={
 new:'HappyToHelp opens a ticket for it.',joined:'HappyToHelp puts it in a ticket that is already there.',held:'HappyToHelp sets it aside in Suspended mail. It is in no ticket until somebody lets it in.',
 duplicate:'HappyToHelp takes it as a second copy and opens nothing.',cannot_tell:'Nobody can tell where it would go.',
}
export const noteWords={
 says_nothing:'It says nothing of its own: no words, only quoted mail or a signature, and no file. If a file came with it, HappyToHelp takes it: an import does not always bring files.',
 quote_unclear:'Nothing tells the customer’s words from the quoted mail, so a person has to read it first.',
 not_on_ticket:'Somebody else wrote it, from an address that is not in this ticket. If your team had that address in copy, it goes into the ticket: the import does not say.',
 same_words:'The same person sent the same words at the same moment. This takes it for one mail to two addresses. Only its Message-ID proves it, and the import has none.',
 second_answer:'Your team answered this copy as well. In HappyToHelp there is no second ticket to answer in.',
 answer_not_possible:'Your team answered it. In HappyToHelp somebody has to find it in Suspended mail first.',
 not_connected:'It came by a way that does not reach HappyToHelp until you connect it.',
 no_address:'The customer’s address is not known here, so another open ticket of the same customer may have taken it.',
 open_chat:'The same address has an open chat. It depends on how that chat was signed in whether this goes into it.',
 follow_up:'The ticket it answers was closed for good, so it gets a new one that is linked to it.',
 other_matter:'Your old service had it in a ticket of its own. Here it goes into this customer’s open ticket.',
 merged:'Your team put the two tickets together by hand. Here there is nothing to put together.',
 perhaps_solved:'If your team had already solved that ticket, it gets a ticket of its own. The import does not say.',
 asks_first:'The answer to the other message would solve the shared ticket. HappyToHelp names this one first, because it still waits, and the ticket stays open.',
 solved_early:'The answer to the other message solves the shared ticket while this one still waits. No late warning comes after that, and the customer can be told that it is solved.',
 solved_unfinished:'The answer to the other message solves the shared ticket before your team was done with this one. The customer can be told too early that it is solved.',
 looks_like_machine:'HappyToHelp takes the subject or the address for a program’s, so the customer gets no automatic mail. The team is told as usual.',
 no_more_mail:'The customer asks for no more mail. HappyToHelp reads that by itself and sends nothing automatic.',
 marked:'This person is marked as somebody who wants no mail, so nothing automatic goes out.',
 blocked_today:'Mail from this person is set aside today. This shows what happens to it without that.',
 away:'HappyToHelp says in the chat at once that the team is away, and when it is back.',
} as const
export type Note=keyof typeof noteWords
export type MailKind='received'|'answer'|'solved'|'reminder'
export const mailWords:Record<MailKind,string>={received:'We received your request',answer:'Your team’s answer',solved:'Your request is solved',reminder:'A reminder that you wait for the customer'}
export type ToldWhy='new_message'|'held'|'late'
export const toldWords:Record<ToldWhy,string>={new_message:'A customer wrote',held:'Mail for this ticket waits in Suspended mail',late:'The customer waits too long'}

export interface Mail {kind:MailKind;/** Null when the import does not say when. */at:number|null;/** Only if your team had set the ticket to wait for the customer. */if_waiting?:true}
export interface Told {why:ToldWhy;at:number;/** How many warnings, the first of them at this time. */times?:number;who:string[];/** One of these, whoever is available. */one_of?:true;/** All of these while none of them is. */or_else?:string[];/** The rule that chooses. */rule?:string;/** And whoever has the ticket by then. */holder?:true;/** Your team solved it at a time the import does not name. */if_open?:true}
/** `with` is the first message of the ticket it goes into, or the other copy. */
export interface Handling {lands:Lands;with:{message_id:string;conversation_id:string}|null;notes:Note[];told:Told[];mail:Mail[]}

const listed=(names:string[],word:string)=>names.length>1?`${names.slice(0,-1).join(', ')} ${word} ${names.at(-1)}`:names[0]??''
/** Who hears of it, in one sentence. */
export function toldSentence({why,who,one_of,or_else,rule,times,holder,if_open}:Told){
 if(why==='late')return `${if_open?'Only if your team had not solved it by then: ':''}${listed([...holder?['Whoever has the ticket']:[],...who],'and')}${times!>1?`, ${times} times`:''}.`
 const others=or_else?.length?listed(or_else,'and'):'nobody'
 if(!who.length)return `${or_else?.length?others:'Nobody'}, because no rule gives it to one person.`
 const said=`${listed(who,one_of?'or':'and')}${one_of?', whoever is available':''}${rule?`, by your rule “${rule}”`:''}.`
 return !or_else||or_else.join()===who.join()?said:`${said} If ${one_of?'none of them is':'this person is not'} available: ${others}.`
}
export const mailSentence=({kind,if_waiting}:Mail)=>mailWords[kind]+(if_waiting?', if your team had set the ticket to wait for the customer':'')
