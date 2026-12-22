/** A customer's own words plainly asking for no more mail. Such a message gets no automatic answer before
 * anybody has marked them (do-not-write.ts); recording the mark stays a person's or an agent's act. */
const asks=[
 /\b(?:stop|quit) (?:e-?mailing|mailing|messaging|contacting|writing to) (?:me|us)\b/,
 /\b(?:stop|quit) sending (?:me |us )?(?:any )?(?:more )?(?:of )?(?:these |your )?(?:e-?mails?|mail|messages)\b/,
 /\b(?:do not|don't|never) (?:e-?mail|mail|message|contact|write to|write) (?:me|us) (?:ever )?(?:again|any ?more)\b/,
 /\b(?:do not|don't|never) send (?:me|us) (?:any(?:thing)?|more|further)(?: more| further)?(?: e-?mails?| mail| messages)?(?: ever)? ?(?:again|any ?more)\b/,
 /\b(?:want|wish|send me|send us|please),? (?:to (?:get|receive) )?no (?:more|further) (?:e-?mails?|mail|messages)\b/,
 /\bno (?:more|further) (?:e-?mails?|mail|messages),? (?:please|thanks|thank you)\b/,
 /\bi (?:do not|don't|no longer) (?:want|wish)(?: to (?:get|receive))?(?: any)?(?: more| further)?(?: of)?(?: your| these)? (?:e-?mails|mail|messages)\b/,
 /\bunsubscribe me\b/,
 /\b(?:remove|take) me (?:from|off) (?:your|the|this) (?:(?:e-?mail|mailing) )?list\b/,
]
/** Where quoted earlier mail begins: its footers carry unsubscribe words the customer did not write. */
const quoted=/^\s*(?:>|on .{0,200}wrote:\s*$|-{2,}\s*(?:original|forwarded) message|from: )/i

export function asksForNoMoreMail(text:unknown):boolean{
 if(typeof text!=='string')return false
 const lines=text.slice(0,20000).split('\n'),end=lines.findIndex(line=>quoted.test(line))
 const own=(end<0?lines:lines.slice(0,end)).join(' ').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ')
 return asks.some(pattern=>pattern.test(own))
}
