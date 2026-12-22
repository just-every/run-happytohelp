/** Finds what a drafted answer states: dates, amounts, order, invoice and tracking numbers, and
 * payments or refunds said to have happened. Code only, in English, German, French, Spanish, Italian, Dutch and
 * Portuguese. It reads values, so 12.50 and $12.50 or 3 March and 03/03 come out alike. It does not judge them. */
export interface Day {y?:number;m:number;d:number}
export type NumberKind='order'|'invoice'|'tracking'|'booking'|'other'
export type Value={kind:'date';days:Day[]}|{kind:'amount';amount:number;currency:string|null}
 |{kind:'number';number:string;of:NumberKind}|{kind:'payment'|'refund';not:boolean}
export interface Detail {text:string;start:number;end:number;value:Value}
export interface Sentence {start:number;end:number;text:string}
export interface Reading {details:Detail[];sentences:Sentence[]}

/** Same length as the text, so a place found here is the place in the text. */
const fold=(text:string)=>[...text].map(character=>{
 if(character.length>1)return '  '
 if(/\s/.test(character))return character==='\n'?'\n':' '
 if(/[–−‑‐]/.test(character))return '-'
 if(/[’‘´`]/.test(character))return "'"
 return character.normalize('NFD')[0].toLowerCase()
}).join('')
const letters='a-zßæøœł',edge=`(?<![${letters}0-9])`,stop=`(?![${letters}0-9])`

const monthNames=[
 'january|jan|januar|janner|janvier|janv|enero|ene|gennaio|gen|januari|janeiro',
 'february|feb|februar|fevrier|fevr|febrero|febbraio|februari|fevereiro|fev',
 'march|mar|marz|mrz|mars|marzo|maart|mrt|marco',
 'april|apr|avril|avr|abril|abr|aprile',
 'may|mai|mayo|maggio|mag|mei|maio',
 'june|jun|juni|juin|junio|giugno|giu|junho',
 'july|jul|juli|juillet|juil|julio|luglio|lug|julho',
 'august|aug|aout|agosto|ago|augustus',
 'september|sept|sep|septembre|septiembre|setiembre|settembre|set|setembro',
 'october|oct|oktober|okt|octobre|octubre|ottobre|ott|outubro',
 'november|nov|novembre|noviembre|novembro',
 'december|dec|dezember|dez|decembre|diciembre|dic|dicembre|dezembro',
]
const months=new Map(monthNames.flatMap((names,index)=>names.split('|').map(name=>[name,index+1] as const)))
const month=[...months.keys()].sort((a,b)=>b.length-a.length).join('|')
const weekNames=['sunday|sonntag|dimanche|domingo|domenica|zondag','monday|montag|lundi|lunes|lunedi|maandag','tuesday|dienstag|mardi|martes|martedi|dinsdag',
 'wednesday|mittwoch|mercredi|miercoles|mercoledi|woensdag','thursday|donnerstag|jeudi|jueves|giovedi|donderdag','friday|freitag|vendredi|viernes|venerdi|vrijdag','saturday|samstag|sonnabend|samedi|sabado|sabato|zaterdag']
const weekdays=new Map(weekNames.flatMap((names,index)=>names.split('|').map(name=>[name,index] as const)))
const weekday=[...weekdays.keys()].join('|')
const nearDays:Record<string,number>={tomorrow:1,yesterday:-1,morgen:1,gestern:-1,demain:1,manana:1,ayer:-1,domani:1,ieri:-1,gisteren:-1,amanha:1,ontem:-1}
/** Words that come before a date and hardly before a fraction or a chapter. */
const cue=`${edge}(?:on|by|until|till|before|since|from|dated?|due|am|vom|zum|bis|ab|seit|den|le|du|au|avant|jusqu'au|el|del|al|hasta|desde|il|dal|entro|op|per|tot|voor|van|em|ate)\\s+(?:the\\s+|dem\\s+|zum\\s+|el\\s+|le\\s+|al\\s+)?$`

const leap=(y:number)=>y%4===0&&y%100!==0||y%400===0
function day(d:number,m:number,y?:number):Day[]{
 if(m<1||m>12||d<1||d>[31,y===undefined||leap(y)?29:28,31,30,31,30,31,31,30,31,30,31][m-1])return []
 return [y===undefined?{m,d}:{y,m,d}]
}
const year=(text:string|undefined)=>text===undefined?undefined:text.length===2?2000+Number(text):Number(text)

/** Reads the parts of a text in turn and blanks each one, so an order number is not read again as an amount.
 * `at` is when it was written, for "on Friday" and "tomorrow"; null where those name no day, as in an article. */
export function readDetails(text:string,at:number|null,zone='UTC'):Reading{
 const plain=fold(text),found:Detail[]=[]
 let left=plain
 const blank=(start:number,end:number)=>{left=left.slice(0,start)+'\u0001'.repeat(end-start)+left.slice(end)}
 const add=(start:number,end:number,value:Value)=>{
  while(end>start&&/[\s.,;:]/.test(text[end-1]))end--
  found.push({text:text.slice(start,end),start,end,value})
  blank(start,end)
 }
 const each=(pattern:RegExp,use:(match:RegExpExecArray)=>boolean|void)=>{
  for(let match;(match=pattern.exec(left));){
   if(use(match))blank(match.index,match.index+match[0].length)
   if(pattern.lastIndex===match.index)pattern.lastIndex++
  }
 }
 trackingCodes(each,add,text)
 each(/(?:https?:\/\/|www\.)[^\s<>"')\]]+|[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/g,()=>true)
 dates(each,add,text,plain,at,zone)
 numbers(each,add,text,()=>left)
 amounts(each,add,()=>left)
 const sentences=split(left,text)
 for(const sentence of sentences)statements(left.slice(sentence.start,sentence.end),sentence,text,found)
 return {details:found.sort((a,b)=>a.start-b.start||a.end-b.end),sentences}
}
type Each=(pattern:RegExp,use:(match:RegExpExecArray)=>boolean|void)=>void
type Add=(start:number,end:number,value:Value)=>void

function trackingCodes(each:Each,add:Add,text:string){
 for(const pattern of [/(?<![a-z0-9])1z(?: ?[0-9a-z]){16}(?![a-z0-9])/g,/(?<![a-z0-9])[a-z]{2}\d{9}[a-z]{2}(?![a-z0-9])/g,/(?<![a-z0-9+/-])(?:\d{4} ){2,4}\d{4}(?: \d{1,2})?(?![\d-])/g,/(?<![a-z0-9+/_.-])\d{12,22}(?![a-z0-9_-])/g])each(pattern,match=>{
  const start=match.index,end=start+match[0].length
  // An IBAN and a bank card are no tracking numbers.
  if(/^\d{4} /.test(match[0])&&(/[a-z]{2}\d{2} ?$/.test(text.slice(0,start).toLowerCase())||match[0].length===19))return
  add(start,end,{kind:'number',number:normalNumber(match[0]),of:/^\d+$/.test(match[0])?'other':'tracking'})
 })
}

function dates(each:Each,add:Add,text:string,plain:string,at:number|null,zone:string){
 const spans:[number,number][]=[]
 const put=(match:RegExpExecArray,days:Day[],length=match[0].length)=>{
  if(!days.length)return
  add(match.index,match.index+length,{kind:'date',days});spans.push([match.index,match.index+length])
 }
 const cued=(start:number)=>new RegExp(cue).test(plain.slice(Math.max(0,start-24),start))
 each(/(?<![\w.-])(\d{4})-(\d{2})-(\d{2})(?:t\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:z|[+-]\d{2}:\d{2})?)?(?![\w-])/g,match=>put(match,day(Number(match[3]),Number(match[2]),Number(match[1]))))
 each(/(?<![\w./-])(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?![\w/-]|\.\d)/g,match=>{
  const [,a,mark,b,y]=match,first=day(Number(a),Number(b),year(y)),second=mark==='.'||a===b?[]:day(Number(b),Number(a),year(y))
  return put(match,[...first,...second])
 })
 each(/(?<![\w./-])(\d{1,2})\/(\d{1,2})(?![\w/%]|\.\d)/g,match=>{
  const [,a,b]=match
  if(!(a.length===2&&b.length===2)&&!cued(match.index))return
  return put(match,[...day(Number(a),Number(b)),...a===b?[]:day(Number(b),Number(a))])
 })
 each(/(?<![\w.,/-])(\d{1,2})\.\s?(\d{1,2})\.(?!\d)/g,match=>{
  if(!cued(match.index)&&(match[1].length!==2||match[2].length!==2))return
  put(match,day(Number(match[1]),Number(match[2])))
  // "am 03.03. haben wir": this full stop belongs to the date and ends no sentence.
  const end=match.index+match[0].length
  return /^ +\p{Ll}/u.test(text.slice(end,end+4))
 })
 const suffix="(?:st|nd|rd|th|er|e|\\.|º|°|ª)?",range=`(?:(\\d{1,2})${suffix}\\s*(?:-|to|and|or|bis|und|oder|et|ou|au|y|al|e|en|tot)\\s*)?`
 each(new RegExp(`(?<![\\w.,/-])${range}(\\d{1,2})${suffix}[\\s-]+(?:of\\s+|de\\s+|di\\s+)?(${month})(?![${letters}0-9])\\.?(?:,?[\\s-]+(?:de\\s+|del\\s+)?((?:19|20)\\d{2})(?!\\d))?`,'g'),match=>{
  const m=months.get(match[3])!,days=day(Number(match[2]),m,year(match[4]))
  if(!days.length)return
  if(match[1]===undefined)return put(match,days)
  const first=day(Number(match[1]),m,year(match[4])),split=match[0].indexOf(match[2],match[1].length)
  if(first.length)add(match.index,match.index+match[1].length,{kind:'date',days:first})
  add(match.index+split,match.index+match[0].length,{kind:'date',days});spans.push([match.index,match.index+match[0].length])
 })
 each(new RegExp(`${edge}(${month})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+((?:19|20)\\d{2}))?(?![\\w:%]|[.,]\\d)`,'g'),match=>/[A-Z]/.test(text[match.index])?put(match,day(Number(match[2]),months.get(match[1])!,year(match[3]))):undefined)
 const near=(start:number,end:number)=>spans.some(([from,to])=>from>=end&&from-end<9&&/^[\s,(]*(?:den|the|le|el|il|de|dem|\d+\S*)?[\s,(]*$/.test(plain.slice(end,from))||to<=start&&start-to<4)
 if(at===null)return
 const today=calendarDay(at,zone)
 const before="(?:on|by|until|till|before|this|next|last|since|coming|am|bis|ab|vor|zum|nachsten|kommenden|letzten|diesen|le|ce|avant|el|este|proximo|pasado|hasta|op|tot|voor|na|ate|il|entro|questo|prossimo|scorso|aanstaande|afgelopen)"
 each(new RegExp(`${edge}${before}\\s+(${weekday})${stop}(?!\\s*(?:-|(?:to|bis|a|au|al|tot|through|until)\\s)\\s*(?:${weekday}))`,'g'),match=>{
  const start=match.index+match[0].length-match[1].length,end=match.index+match[0].length
  if(near(start,end))return
  const step=(weekdays.get(match[1])!-new Date(Date.UTC(today.y!,today.m-1,today.d)).getUTCDay()+7)%7
  add(start,end,{kind:'date',days:[shifted(today,step||7),shifted(today,step-7),...step?[]:[today]]})
 })
 each(new RegExp(`${edge}(${Object.keys(nearDays).join('|')})${stop}`,'g'),match=>{
  // "Guten Morgen", "heute Morgen", "la mañana" and "Monday morning" name no day.
  if(/(?:guten|goede|goeden|jeden|diesen|heute|gestern|am|la|de|por|every)\s+$/.test(plain.slice(Math.max(0,match.index-9),match.index))&&/^(?:morgen|manana)$/.test(match[1]))return
  add(match.index,match.index+match[0].length,{kind:'date',days:[shifted(today,nearDays[match[1]])]})
 })
}
/** The calendar day a moment falls on in a time zone. */
export function calendarDay(at:number,zone='UTC'):Day{
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'numeric',day:'numeric'}).formatToParts(at),part=(type:string)=>Number(parts.find(item=>item.type===type)!.value)
 return {y:part('year'),m:part('month'),d:part('day')}
}
function shifted(from:Day,days:number):Day{
 const date=new Date(Date.UTC(from.y!,from.m-1,from.d+days))
 return {y:date.getUTCFullYear(),m:date.getUTCMonth()+1,d:date.getUTCDate()}
}

const kinds:[NumberKind,string][]=[
 ['tracking','tracking|parcel|shipment|consignment|sendungs?|sendungsverfolgungs?|paket|trackingnummer|colis|suivi|seguimiento|rastreo|rastreio|spedizione|tracciamento|zendings?|track(?:\\s*(?:&|and)\\s*trace)?'],
 ['invoice','invoices?|rechnungs?|rechnungen|factures?|facturas?|fatt?ura|fatture|facturen|factuur|receipt|bill'],
 ['order','orders?|bestellungs?|bestellungen|bestel|bestell|auftrags?|auftrage|commandes?|pedidos?|encomendas?|ordin[ei]|bestellingen|bestellings?|ordernummer|purchase order'],
 ['booking','bookings?|reservations?|buchungs?|reservierungs?|reservas?|prenotazion[ei]|boekings?|reserverings?'],
 ['other','tickets?|cases?|reference|referenz|ref|transactions?|transaktions?|customer|kunden|klant|return|rma|credit note|gutschrift|contract|vertrags?|payment'],
]
const keyword=kinds.map(([,names])=>`(${names})`).join('|')
const numberWord="(?:number|numbers|nummer|nummern|numero|numeros|numer|nr|no|num|nro|id|code|codigo|codice)"
const mark="(?:#|n\\.?[°º])"
const codeWord=`[a-z0-9](?:[a-z0-9]|[-/_.](?=[a-z0-9]))*`

function numbers(each:Each,add:Add,text:string,left:()=>string){
 const more=(from:number,of:NumberKind,first:string)=>{
  // "orders 1001, 1002 and 1003"
  const next=/^\s*(?:,|&|and|und|et|y|e|en|or|oder|ou)\s*(?:and\s+|und\s+)?#?(\d{3,}[a-z0-9-]*)(?![\w]|[.,]\d)/
  for(let match;(match=next.exec(left().slice(from)))&&Math.abs(normalNumber(match[1]).length-normalNumber(first).length)<=1;){
   const end=from+match[0].length
   add(end-match[1].length,end,{kind:'number',number:normalNumber(match[1]),of})
   first=match[1];from=end
  }
  return from
 }
 each(new RegExp(`${edge}(?:${keyword})(?:[\\s-]*(${numberWord})${stop}\\.?|${stop})(?:\\s+(?:de|di|des?)\\s+(?:suivi|seguimiento|commande|pedido|rastreio|ordine|spedizione))?(\\s*(?:is|was|ist|lautet|est|es|e)\\s+|\\s*:\\s*|\\s+)?(${mark}|n\\.\\s?)?\\s*((?=[a-z/_.-]*\\d)${codeWord})`,'g'),match=>{
  const of=kinds[[1,2,3,4,5].findIndex(index=>match[index]!==undefined)][0],raw=match[9],digits=raw.replace(/\D/g,'').length
  const start=match.index+match[0].length-raw.length,end=start+raw.length
  if(!match[7]&&!match[8]&&!match[6]||!digits)return
  // A decimal is an amount, and "order 250 pieces" or "invoice 40 EUR" names no order or invoice.
  if(/^\d+(?:[.,]\d{3})*[.,]\d{2}$/.test(raw)||digits<3&&!match[6]&&!match[8]&&!/^[A-Z]{1,6}-\d{2}$/.test(text.slice(start,end)))return
  if(!match[6]&&!match[8]&&(/^\s?(?:items?|pieces|pcs|units|stuck|people|words|days|euros?|eur|usd|gbp|dollars|€|£|\$|%)(?![a-z0-9])(?!\s?\d)/.test(left().slice(end))||/^\d+(?:st|nd|rd|th)$/.test(raw)))return
  add(start,end,{kind:'number',number:normalNumber(raw),of});more(end,of,raw)
 })
 each(new RegExp(`(?<![\\w&/])#(\\d{2,}[a-z0-9-]*)${stop}|${edge}(?:n\\.?[°º]|nr\\.|no\\.)\\s?(\\d{3,}[a-z0-9/-]*)${stop}`,'g'),match=>{
  const raw=match[1]??match[2],start=match.index+(match[1]===undefined?match[0].length-raw.length:0),end=match.index+match[0].length
  add(start,end,{kind:'number',number:normalNumber(raw),of:'other'});more(end,'other',raw)
 })
 each(/(?<![\w-])([a-z]{2,6})-(\d{3,}(?:-?[a-z0-9]+)*)(?![\w])|(?<![\w-])(?:[a-z]{1,4}\d{5,}|(?=\d*[a-z])(?=[a-z0-9]*\d{6})[a-z0-9]{10,30})(?![\w-])/g,match=>{
  const start=match.index,end=start+match[0].length,raw=text.slice(start,end)
  if(raw!==raw.toUpperCase()||/^(?:ISO|DIN|UTF|RFC|EN|IEC)-/.test(raw))return
  const of:NumberKind=/^(?:INV|RE|RG|FAC|FC|FT)/.test(raw)?'invoice':/^(?:ORD|PO|SO|BE|CMD|PED)/.test(raw)?'order':'other'
  add(start,end,{kind:'number',number:normalNumber(raw),of})
 })
}
export const normalNumber=(text:string)=>text.replace(/[^a-z0-9]/gi,'').toUpperCase()

const symbols:Record<string,string>={'€':'EUR','£':'GBP','¥':'JPY','₹':'INR','r$':'BRL','us$':'USD','usd$':'USD','a$':'AUD','au$':'AUD','c$':'CAD','ca$':'CAD','nz$':'NZD','hk$':'HKD','s$':'SGD','zł':'PLN','kč':'CZK','$':'$','kr':'kr','fr.':'CHF'}
const codes='usd|eur|gbp|chf|aud|cad|nzd|sek|nok|dkk|pln|jpy|inr|sgd|hkd|czk|brl|mxn|zar'
const words:[RegExp,string][]=[[/^dollar|^dolar|^dollari/,'$'],[/^euro/,'EUR'],[/^pound|^pfund|^sterling|^libras?/,'GBP'],[/^franken|^francs?|^franchi/,'CHF'],[/^kron/,'kr'],[/^zloty/,'PLN'],[/^rupees?/,'INR'],[/^reais/,'BRL'],[/^yen/,'JPY']]
const currencyWord='dollars?|dolares|dollari|euros?|pounds?(?:\\s+sterling)?|pfund|libras|franken|francs|franchi|kronor|kroner|zloty|rupees|reais|yen'
const sign="(?:us|usd|au|a|ca|c|nz|hk|s|r)?\\$|€|£|¥|₹"
const figure="\\d{1,3}(?:[.,' ]\\d{3})+(?:[.,]\\d{1,2})?(?!\\d)|\\d+(?:[.,]\\d{1,2})?(?!\\d)"
function money(text:string){
 const part=/^(.*?)(?:[.,](\d{1,2}))?$/.exec(text)!
 return Number(part[1].replace(/\D/g,'')+'.'+(part[2]??'0'))
}
function amounts(each:Each,add:Add,left:()=>string){
 const put=(match:RegExpExecArray,amount:string,currency:string|null)=>add(match.index,match.index+match[0].length,{kind:'amount',amount:money(amount),currency})
 const named=(name:string)=>symbols[name]??words.find(([pattern])=>pattern.test(name))?.[1]??name.toUpperCase()
 each(new RegExp(`(?:(?<![\\w$])(${sign})|${edge}(${codes}|kr|fr\\.))\\s?(${figure})(?![.,]\\d)`,'g'),match=>put(match,match[3],named(match[1]??match[2])))
 each(new RegExp(`(?<![\\w.,:/-])(${figure})(?:\\s?(€|£|¥|₹|\\$|zł)|\\s?(${codes}|kr|${currencyWord})${stop})(?!\\s?\\d)`,'g'),match=>put(match,match[1],named(match[2]??match[3])))
 // A bare 12.50 is money unless what stands around it makes it a time, a size, a share or a version.
 each(new RegExp(`(?<![\\w.,:/+-])((?:\\d{1,3}(?:[.,' ]\\d{3})+|\\d+)[.,]\\d{2})(?![\\w:/%]|[.,]\\d|-\\d|\\s?(?:%|°|percent|prozent|pour cent|por ciento|uhr|hrs?|h|hours|uur|am|pm|a\\.m|p\\.m|km|kg|cm|mm|m|g|mg|l|ml|gb|mb|tb|ghz|w|v|kwh|inch|in|lbs?|oz|stars?|x|mal|times)(?![a-z]))`,'g'),match=>{
  // "9.00 to 17.30" are opening hours.
  const span='(?:-|to|bis|until|till|a|al|tot|as|and|und)',around=left()
  if(/^(?:[01]?\d|2[0-4])[.,][0-5]\d$/.test(match[1])&&(new RegExp(`^\\s*${span}\\s*\\d{1,2}[.,:][0-5]\\d`).test(around.slice(match.index+match[0].length))||new RegExp(`\\d{1,2}[.,:][0-5]\\d\\s*${span}\\s*$`).test(around.slice(Math.max(0,match.index-16),match.index))))return
  if(/(?:\bat|\bum|\bgegen|\ba las|\balle|\bom|\bv|version|firmware|release|ios|android|chapter|section|kapitel)\s+$/.test(left().slice(Math.max(0,match.index-12),match.index)))return
  put(match,match[1],null)
 })
}

/** Dates, numbers and amounts are blanked by now, so a full stop in one ends no sentence. */
function split(left:string,text:string):Sentence[]{
 const out:Sentence[]=[]
 let start=0
 const end=(at:number)=>{if(left.slice(start,at).trim())out.push({start,end:at,text:text.slice(start,at).trim()});start=at}
 for(const match of left.matchAll(/[.!?]+["')\]]*(?=\s|$)|\n/g))if(!/(?:^|\s)(?:nr|no|st|mr|mrs|dr|ca|bzw|z\.b|e\.g|i\.e|sr|sra|inkl|incl|approx|art)\.$/.test(left.slice(Math.max(0,match.index-6),match.index+1)))end(match.index+match[0].length)
 end(left.length)
 return out
}

const refundDone=new RegExp([
 "\\brefunded\\b","\\brefund\\b[^.]{0,40}\\b(?:went|arrived|landed)\\b","\\b(?:issued|processed|sent|made|given|completed|approved)\\b[^.]{0,40}\\brefund\\b","\\brefund\\b[^.]{0,40}\\b(?:has been|have been|was|is|has|went)\\s+(?:now\\s+|already\\s+|not\\s+(?:yet\\s+)?(?:been\\s+)?|been\\s+)?(?:issued|processed|sent|made|completed?|paid|on its way|through|approved|gone|left|arrived|credited)","\\b(?:credited|returned)\\b[^.]{0,30}\\b(?:account|card|money|amount)\\b","\\brefund of\\b[^.]{0,40}\\bfrom\\b",
 "\\b(?:zu)?(?:ruck)?erstattet\\b","\\bzuruck(?:gezahlt|uberwiesen|gebucht|erstattet)\\b","\\bgutgeschrieben\\b","\\b(?:ruck)?erstattung\\b[^.]{0,40}\\b(?:wurde|ist|haben|veranlasst|ausgefuhrt)\\b",
 "\\b(?:avons|a ete|ete|est|ai|a)\\b[^.]{0,20}\\brembourses?e?s?\\b","\\bremboursement\\b[^.]{0,40}\\b(?:a ete|est|effectue|emis)\\b",
 "\\breembols(?:ado|ada|amos)\\b","\\breembolso\\b[^.]{0,40}\\b(?:se ha|ha sido|fue|foi|emitido|realizado|hecho)\\b","\\b(?:realizado|emitido|hecho|procesado)\\b[^.]{0,20}\\breembolso\\b","\\bdevuelto\\b[^.]{0,30}\\b(?:dinero|importe)\\b","\\bestornad[oa]\\b",
 "\\brimborsat[oaie]\\b","\\brimborso\\b[^.]{0,30}\\b(?:e stato|effettuato|emesso)\\b","\\b(?:effettuato|emesso)\\b[^.]{0,20}\\brimborso\\b","\\bterugbetaald\\b","\\bteruggestort\\b","\\bterugbetaling\\b[^.]{0,30}\\b(?:is|werd|verwerkt|gedaan)\\b",
].join('|'))
const paymentDone=new RegExp([
 "\\bpayments?\\b[^.]{0,90}\\b(?:received|processed|successful|confirmed|cleared|completed|failed|declined|arrived|went through|gone through|come in|came in|been made|reached us|settled)\\b","\\b(?:received|got|have|confirm|confirmed|taken|processed)\\b[^.]{0,20}\\bpayment\\b","\\b(?:is|was|are|were|been|you|'ve|have|has|already|not|fully)\\s+(?:now\\s+|already\\s+|yet\\s+|been\\s+|not\\s+|in full\\s+)*paid\\b(?!\\s+(?:plan|plans|subscription|account|version|feature|features|tier|by))","\\b(?:was|were|been|have|we|has|you)\\s+(?:not\\s+|already\\s+|been\\s+)*(?:charged|debited)\\b","\\bunpaid\\b",
 "\\bbezahlt\\b","\\b(?:zahlung|geld|betrag|uberweisung)\\b[^.]{0,90}\\b(?:erhalten|eingegangen|verbucht|angekommen|bestatigt|fehlgeschlagen|abgelehnt|gutgeschrieben)\\b","\\b(?:abgebucht|beglichen|unbezahlt)\\b",
 "\\bpaiement\\b[^.]{0,90}\\b(?:recu|effectue|valide|accepte|refuse|echoue|confirme|encaisse)\\b","\\brecu\\b[^.]{0,20}\\bpaiement\\b","\\b(?:a ete|est|etait|avez|avons)\\s+(?:bien\\s+|deja\\s+)?(?:payee?|reglee?|debitee?)\\b",
 "\\bpago\\b[^.]{0,90}\\b(?:recibido|procesado|realizado|confirmado|rechazado|aceptado|llegado)\\b","\\brecibido\\b[^.]{0,20}\\bpago\\b","\\b(?:pagad[oa]|cobrad[oa]|abonad[oa])\\b",
 "\\bpagamento\\b[^.]{0,90}\\b(?:ricevuto|effettuato|confermato|rifiutato|andato|recebido|confirmado|processado|recusado|aprovado)\\b","\\b(?:ricevuto|recebemos|recebido)\\b[^.]{0,20}\\bpagamento\\b","\\b(?:pagat[oa]|addebitat[oa]|pag[oa] em)\\b",
 "\\bbetaling\\b[^.]{0,90}\\b(?:ontvangen|verwerkt|gelukt|mislukt|binnen|geweigerd)\\b","\\bontvangen\\b[^.]{0,20}\\bbetaling\\b","\\b(?:betaald|afgeschreven)\\b",
].join('|'))
/** What is planned, asked, offered or conditional has not happened, so it is no statement that it did. */
const notYet=/\b(?:will|'ll|would|can|could|may|might|shall|should|to be|gets? to|being|wird|werden|kann|konnen|konnte|mochten|soll|sollte|sera|serez|seront|peut|pouvons|sera|seran|puede|podemos|verra|sara|puo|possiamo|wordt|worden|kan|kunnen|zal|zullen|pode|podemos|must|ha(?:s|ve) to|needs? to|muss|mussen|moet|moeten|doit|devez|debe|deve)\b(?!\s+(?:have been|geworden))/
const condition=/\b(?:if|once|when|unless|whether|until|as soon as|wenn|falls|sobald|ob|sofern|des que|lorsque|quand|una vez|cuando|quando|non appena|zodra|indien|wanneer|caso|assim que)\b|\b(?:si|se)\b(?!\s*,|\s+(?:ha|han|le|te|les|e)\b)/
const negation=/\b(?:not|never|cannot|nicht|kein|keine|keinen|nie|pas|jamais|non|niet|geen|nooit|nao|unpaid|unbezahlt|failed|declined|fehlgeschlagen|abgelehnt|refuse|echoue|rechazado|rifiutato|mislukt|geweigerd|recusado|aucun|ningun|nessun|nenhum)\b|n't\b|\bno\s+(?:payment|refund|se|ha|han|hemos|he|esta|fue|hay|hemos)\b/
function statements(sentence:string,{start,end,text:whole}:Sentence,text:string,found:Detail[]){
 if(/\?["')\]]*$/.test(whole))return
 let refund=false
 for(const [kind,pattern] of [['refund',refundDone],['payment',paymentDone]] as const){
  const match=pattern.exec(sentence)
  if(!match||kind==='payment'&&refund&&/paid|charged|bezahlt|credited|pagad|payment/.test(match[0]))continue
  const before=sentence.slice(0,match.index),clause=before.slice(Math.max(before.lastIndexOf(','),before.lastIndexOf(';'))+1)
  if(condition.test(before)||notYet.test(clause.slice(-45)+match[0]))continue
  // French, Dutch and German may put the "not" after the verb.
  const not=negation.test(clause.slice(-45)+match[0]+(sentence.slice(match.index+match[0].length).match(/^\s*(?:yet|pas|niet|nicht)\b/)?.[0]??''))
  const lead=/^\s*/.exec(text.slice(start,end))![0].length
  found.push({text:whole,start:start+lead,end:start+lead+whole.length,value:{kind,not}})
  refund=kind==='refund'
 }
}
