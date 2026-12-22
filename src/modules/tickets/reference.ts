/** Conversations the product opens itself carry a word before their digits: a follow-up, one
 * started from the desk, a recovered email, a telephone call. The reference shows the digits. */
const words=['followup-','ticket-','recovered-','voice-ticket-']

/** The short reference shown in the Inbox and in mail. Full ids remain the stored identity. */
export function ticketReference(id:string){
 const word=words.find(word=>id.startsWith(word))??''
 return `#${id.slice(word.length,word.length+8).toUpperCase()}`
}

/** Indexed ranges over the ids that show these eight hexadecimal digits. `column` is a trusted SQL name. */
export function ticketReferenceMatch(reference:string,column:string):{sql:string;params:string[]}|null{
 const digits=/^#?([a-f0-9]{8})$/i.exec(reference)?.[1].toLowerCase()
 if(!digits)return null
 const starts=['',...words].map(word=>word+digits)
 return {sql:`(${starts.map(()=>`${column}>=? AND ${column}<?`).join(' OR ')})`,params:starts.flatMap(start=>[start,start+'g'])}
}
