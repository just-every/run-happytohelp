import {amounts} from './amounts'
import {changesPrice,givesIn,type Reading} from './words'
import {plain,sentences} from './text'

/** Whether an English sentence with a word for money only tells how the product works: "This changes that invoice only", "Cancel after your
 * January payment". It decides only whether a manager is asked a second time (edition/agent-door/money-hold.ts).
 * Known phrases are taken out, and what is left is read again as any reply is. So a sentence is let through for what it says, never for
 * what these lists miss: one unknown word beside an invoice asks, and so does every sentence in another language. The text is as `plain`
 * has folded it. */
const at=(words:string,flags='gu')=>new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`,flags)
const paper='(?:invoices?|bills?)',client='(?:clients?|customers?|patients?|pupils?|tenants?|guests?)'
const which='(?:(?:an?|any|every|each|that|those|these|the|your|all|new|sent|one|two|three|other|just|only) )*'
const tax='(?:gst|vat|(?:the )?(?:sales )?tax(?:es)?)',coins='(?:(?:australian|us|canadian|new zealand|hong kong) )?(?:dollars|pounds|euros|sterling|francs|kronor|kroner|yen|rupees)'
/** What stands on an invoice and is no price. */
const look='(?:logo|names?|address(?:es)?|layout|design|colou?rs?|template|footer|notes?|text|font|numbers?|language|bank details)'
const month='(?:january|february|march|april|may|june|july|august|september|october|november|december)'

/** Said by the way: what the writer did not look up, and what the customer has in mind. */
const asides=[at(`i can(?:'t|not) see your (?:[\\w-]+ ){1,2}from here`),at(`i have(?:n't| not) checked whether(?= (?:it|that|this))`),at('you want to (?:stop|work)'),at('your paid (?:month|year|period)')]
/** When the customer ends their own plan, beside a payment that is made anyway. It ends the sentence: what follows could be a promise. */
const timing=new RegExp(`(?<![\\p{L}])cancel(?: (?:your |the )?(?:plan|subscription))?(?: (?:just|only|right))? after (?:your |the )?(?:next |last |(?:${month}(?:'s)?) )?payment(?: has gone through)?(?:,? and before (?:the )?(?:next one|end of ${month})(?: is due)?)?(?: instead)?[ .!]*$`,'u')
const phrases=[
 // "This changes that invoice only, so your other clients' invoices stay in Australian dollars."
 `(?:this|it|that|the change|(?:the|this|that) setting) (?:only )?(?:changes|applies to|affects) (?:only )?(?:that|the|this)(?: one)?(?: draft)? invoice(?: only)?(?: *, so (?:your|the) (?:rest|others?|other (?:clients?|customers?|invoices|clients?'s? invoices)) stays? in ${coins})?(?= *[.!]? *$)`,
 `if you (?:switch|change|set) an invoice to ${coins}, the numbers stay the same and only the currency changes`,`only the currency changes`,
 `(?:set|enter|type) (?:the|a|your) (?:[\\w-]+ )?rates? (?:on|for) (?:each|every|the) line(?: yourself)?`,
 // The customer's own clients: what they are sent and which tax they pay.
 `(?:you (?:can |could |may )?|when you |to )(?:also |still |then )?(?:invoice|bill) (?:just |only )?(?:(?:that|an?|any|one|each|every) (?:other )?${client}|(?:anyone|someone|anybody|somebody)(?: else| abroad)?)(?: (?:in ${coins}|without ${tax}))?`,
 `switch it off for ${which}${client} who should(?:n't| not) have it`,
 `${which}${client} who (?:should(?:n't| not)|do(?:es)?(?:n't| not)|must(?:n't| not)|(?:is|are)(?:n't| not)|don't) (?:be charged|pay|have) (?:it|any ${tax}|${tax})`,`${which}${client} should(?:n't| not) (?:be charged|have) ${tax}`,
 `(?:tell|ask) (?:your|that|those|these|the)(?: (?:two|three|other))? ${client} [^.!?\\n]{0,90}? not to pay (?:them|it) yet(?= *[.!]? *$)`,
 `(?:for|on) (?:your|the|each of your) (?:other )?(?:${client}|invoices)`,
 // Tax, a logo or a reminder is switched off on a draft.
 `(?:add|switch|turn|switches|turns|put) ${tax} (?:on )?(?:for|to) (?:all |your )?(?:new )?invoices`,
 `(?:switch|turn|leave)(?: (?:it|that|${tax}|(?:the )?(?:logo|reminders?)))? off(?: (?:on|for|in) (?:(?:the|that|each|a) drafts?|(?:the|that|those|your)? ?(?:other )?${client}))`,
 `(?:switch|turn|leave) (?:${tax}|(?:the )?(?:logo|reminders?)) off`,`open the draft and switch it off there`,`(?:whether )?it stays off(?: for (?:an?|your|the|each) ${client}'s? (?:next |other )?invoices?)?`,
 `(?:on|for) the drafts? (?:invoice )?for (?:each of )?your other ${client}`,`switch it off before you send(?: it| them)?`,
 // What a new logo or address reaches.
 `(?:an?|the|this morning's|yesterday's|that|your|any) (?:draft )?invoice (?:that (?:went out|has already been sent|was sent)(?: before you [^.,!?]{0,40})? )?keeps (?:the|its) old (?:${look}|one)`,
 `that one keeps the old ${look}`,`invoices (?:you have already sent|you've already sent|already sent|that went out) keep the(?:ir)? old ${look}`,
 `(?:the |a )?new ${look} (?:only )?(?:shows?|appears?|is) (?:only )?on (?:new(?: and draft)?|draft) invoices(?: only)?`,`(?:not on|on any that are) (?:ones already sent|still drafts)`,
 `(?:after|before|once|when) (?:the|that|this|this morning's|yesterday's) invoice (?:went out|goes out|was sent)`,
 // An import that is taken back.
 `it only works(?= as long as none of (?:them|those rows) is on )`,`(?:that|it|this) removes (?:every row|all (?:\\d+ |of its )?rows)(?: of (?:that|the) import)?`,`as long as none of (?:them|those rows) is on (?:an?|a sent) (?:invoice|invoice you(?: have|'ve) already sent)`,
 // A wrong invoice of the customer's own is replaced.
 `(?:cancel|delete|void) (?:it|an invoice|(?:the|that|a) (?:wrong|sent|old) invoice),? and (?:send|make|create|write) (?:a|the) (?:new|corrected) (?:one|invoice)(?: with the (?:right|correct) (?:${look}|date|hours))?`,
 // What the customer can do with invoices of their own, and who sees them.
 `you can (?:add|change|hide|show|use) (?:an?|the|one) (?:invoice )?${look} (?:(?:to|for|on) all invoices or )?(?:just )?(?:to|for|on) just one (?:${client}|project|invoice|draft)`,
 `you can (?:sort|group|list) (?:your|the|all)? ?invoices by \\w+ instead of by \\w+`,`(?:you can |when you )?bill an? ${client} by the (?:day|hour) instead of by the (?:day|hour)`,
 `(?:your )?invoices only go out when you press send`,`(?:your|a) ${client} (?:can )?only (?:sees?|opens?) (?:their own invoices|invoices (?:that )?(?:you have|you've) sent)`,
 `(?:the|a) (?:template|layout|footer|logo) only changes new invoices`,`removing an? ${client} does(?:n't| not) remove their invoices`,`if you remove an? ${client}, their (?:old )?invoices stay in the list`,
 `(?:you )?(?:don't|do not|won't|will not) lose (?:your|the|any) (?:old |sent )?invoices when you cancel`,
 `only (?:an? )?(?:owners?|members?|you) can (?:send|see|edit|open|make|change|delete) (?:them|it|(?:an )?invoices?)`,
 `(?:you can )?only (?:drafts can be edited|edit an invoice while it is a draft)`,
].map(words=>at(words))
/** Anything the company does, and what the customer pays or gets. Beside one of these a known phrase proves nothing. */
const company=at("(?:we|us|our|ours|i|me|my|mine|let's)(?:'\\w+)?",'u')
const weighs=at(["owe\\w*|owing|due|pay|pays|paying|paid|payable|payments?|settle\\w*|charge\\w*|surcharge\\w*|free|nothing|none|zero|nil|balance|account|prices?|fees?|rates?|costs?|amounts?|totals?|sum|subscription|plan|trial|offer\\w*|contract",
 "credit\\w*|refund\\w*|discount\\w*|half|third|quarter|percent|less|cheaper|lower\\w*|small\\w*|reduc\\w*|drop\\w*|cut\\w*|increas\\w*|rais\\w*|higher|normal|gets?|gives?|receiv\\w*|expect\\w*|accept\\w*|agree\\w*|allow\\w*",
 "disappear\\w*|gone|skip\\w*|forget\\w*|ignor\\w*|cover\\w*|match\\w*|void\\w*|mistake\\w*|valid|needed|counts?|withdraw\\w*|replac\\w*|stop\\w*|back|copy|test|stand\\w*|collect\\w*|house|seats?|users?|extra|setup|add-?ons?|years?|twice"].join('|'),'u')
/** The price words of the reply around it. Beside one of them "the old one" may be a price. */
const ofPrice=at('prices?|fees?|rates?|costs?|charges?|amounts?|discounts?|totals?','u')

export function explains(sentence:string,reading:Reading,reply:string){
 const english=reading.filter(one=>one.language==='en')
 if(!english.length||amounts(sentence).length||/ old one\b/.test(sentence)&&ofPrice.test(reply))return false
 const cut=(text:string,all:readonly RegExp[])=>all.reduce((rest,one)=>rest.replace(one,' '),text)
 const rest=cut(cut(sentence,asides).replace(timing,' '),phrases).replace(/ {2,}/g,' ')
 // What is left is still about the invoice that a phrase took with it. "for your clients" is no "for you".
 const left=(/(?<!\p{L})(?:invoice|bill)/u.test(sentence)?'invoice ':'')+rest.replace(/for your/g,'to your')
 return !company.test(rest)&&!weighs.test(rest)&&!givesIn(left)&&!changesPrice(left,english)
}

/** A customer's question about what they do with their own clients: "Can I refund a client?" Nothing is asked of the company in it. */
const theirOwn=[at('what (?:we|i) pay(?: you)?(?= *(?:[.,!?]|$))'),
 new RegExp(`(?<![\\p{L}])(?:how (?:do|can|would|should) (?:i|we)|(?:can|could|may) (?:i|we)|is it possible to|is there a way to) (?:also |still |just |only )?(?:refund|charge|credit|bill|invoice|give|offer|send) (?:an?|any|one|my|our|each|some)(?: other)? ${client}(?: (?:an?|the|their|for|in|on|of|with|without|part|partial|full|refund|discount|credit|free|month|gst|vat|tax|invoice|pounds|dollars|euros|money|back|\\d+ ?%))*[ .!?]*$`,'gu')]
/** Whether these words of a customer ask something about money of the company itself. Beside a question about their own clients, any word
 * for money counts. */
export const asksOfUs=(text:string)=>{
 const parts=sentences(plain(text)),rests=parts.map(part=>theirOwn.reduce((rest,one)=>rest.replace(one,' '),part))
 return rests.some(rest=>!!givesIn(rest))||rests.some((rest,index)=>rest!==parts[index])&&rests.some(rest=>speaksOfMoney.test(rest))
}
const speaksOfMoney=/(?<!\p{L})(?:fees?|prices?|costs?|rates?|charg|pay|paid|money|bill|invoice|free|credit|refund|discount|back(?!\p{L})|less(?!\p{L})|cheaper|owe|subscription|plan(?!\p{L}))/u
