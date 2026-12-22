import type {Day,Detail,NumberKind,Reading,Sentence,Value} from './details'

/** Sets what a draft states beside the records that carry it, by value. It says where something is
 * written and never that it is true: the customer's own words stay the customer's, and a record that says
 * something else is shown too. */
export type From='fact'|'ticket'|'customer_details'|'team_message'|'assistant_message'|'agent_message'|'article'|'customer_message'
export interface Source {from:From;id:string|null;label:string;at:string|null;link:string|null}
export interface SourceRecord extends Source {
 reading:Reading
 /** Values the record carries as fields rather than as words. */
 fields?:Value[]
 /** What kind of fact it is: payment, refund, shipment and so on. */
 kind?:string
 /** The whole record in one line, shown when a field rather than a sentence matched. */
 line?:string
 /** The day a message was sent. It counts only for a draft sentence about a message. */
 sent?:Day[]
}
export interface Written extends Source {quote:string|null}
export type State='record'|'customer_only'|'none'
export interface Checked {text:string;kind:Value['kind'];state:State;written_in:Written[];says_something_else:Written[]}

const maxItems=40,maxWritten=2,maxElse=2,maxQuote=240
const rank:From[]=['fact','ticket','customer_details','team_message','assistant_message','agent_message','article','customer_message']
const byRank=(a:SourceRecord,b:SourceRecord)=>rank.indexOf(a.from)-rank.indexOf(b.from)
const own=(record:Source)=>record.from!=='customer_message'

const sameDay=(a:Day,b:Day)=>a.m===b.m&&a.d===b.d&&(a.y===undefined||b.y===undefined||a.y===b.y)
const dollars=new Set(['USD','AUD','CAD','NZD','HKD','SGD','MXN']),crowns=new Set(['SEK','NOK','DKK'])
const sameCurrency=(a:string|null,b:string|null)=>a===null||b===null||a===b||a==='$'&&dollars.has(b!)||b==='$'&&dollars.has(a!)||a==='kr'&&crowns.has(b!)||b==='kr'&&crowns.has(a!)
const known=(kind:NumberKind)=>kind!=='other'
function sameNumber(a:{number:string;of:NumberKind},b:{number:string;of:NumberKind}){
 const [first,second]=[a.number,b.number]
 // Order 1042 and invoice 1042 are two things. A number with its own letters says itself what it is.
 if(first===second)return !(known(a.of)&&known(b.of)&&a.of!==b.of&&/^\d{1,9}$/.test(first))
 if(known(a.of)&&known(b.of)&&a.of!==b.of)return false
 const [short,long]=/^\d{3,}$/.test(first)?[first,second]:[second,first]
 return /^\d{3,}$/.test(short)&&/^[A-Z]{1,6}\d+$/.test(long)&&long.replace(/^[A-Z]+/,'')===short
}
function same(a:Value,b:Value):boolean{
 if(a.kind==='date'&&b.kind==='date')return a.days.some(day=>b.days.some(other=>sameDay(day,other)))
 if(a.kind==='amount'&&b.kind==='amount')return Math.abs(a.amount-b.amount)<0.005&&sameCurrency(a.currency,b.currency)
 if(a.kind==='number'&&b.kind==='number')return sameNumber(a,b)
 return a.kind===b.kind&&(a as {not?:boolean}).not===(b as {not?:boolean}).not
}
type Numbered=Extract<Value,{kind:'number'}>
const isNumber=(value:Value):value is Numbered=>value.kind==='number'
const within=(reading:Reading,sentence:Sentence|undefined)=>sentence?reading.details.filter(detail=>detail.start>=sentence.start&&detail.end<=sentence.end):[]
const sentenceOf=(reading:Reading,detail:Detail)=>reading.sentences.find(sentence=>detail.start>=sentence.start&&detail.end<=sentence.end)

const common=new Set('about above after also been before being could does doing every from have here hello into just more most much only other please should some such than thank thanks that their them then there these they this those today very well were what when where which while will with would your yours dear customer team regards aber alle auch auf aus bei bitte dass dein deine dem den denn der des die dies diese diesen dieser doch durch ein eine einem einen einer euch fur haben hallo hat ich ihnen ihr ihre ihren ihrer ist kann mehr mit nach nicht noch oder sehr sein seine sich sie sind uber und uns unser unsere vielen vom von war warum was wenn werden wie wir wird wurde zum zur dank avec bien bonjour cette dans elle est merci mais nous notre pour pouvez que qui sont sur tout une vos votre vous como con cuando esta este estos gracias hola muchas nuestro para pero por porque puede que sus una usted buongiorno che ciao come con del della grazie hanno nostro non per piu questa questo sono suo tutto voor deze dit een heeft het hier kunnen maar met naar niet onze ook uw van wij worden zijn zoals obrigado ola nao uma seu sua'.split(' '))
/** The words that say what a sentence is about, cut short so refund and refunded meet. */
function topic(text:string){
 const out=new Set<string>()
 for(const word of text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/\p{L}{4,}/gu)??[])if(!common.has(word))out.add(word.slice(0,5))
 return out
}
const shared=(a:Set<string>,b:Set<string>)=>[...a].filter(word=>b.has(word)).length
/** About the same thing: at least two telling words shared, and half of what the shorter one says. */
function about(a:Set<string>,b:Set<string>){
 const both=shared(a,b)
 return both>=2&&both*2>=Math.min(a.size,b.size)
}
const aboutMessage=/\b(?:wrote|written|writing|messaged?|e-?mail|emailed|contacted|asked|reached out|request|schrieb|geschrieben|nachricht|anfrage|kontaktiert|ecrit|message|demande|escribi|escrito|mensaje|consulta|scritto|messaggio|richiesta|schreef|bericht|vraag|escreveu|mensagem)/i
const kindWords:[string,RegExp][]=[['refund',/refund|erstatt|gutschrift|rembours|reembols|rimbors|terugbeta|estorn|credited/i],['payment',/\bpa(?:y|id)|charged|bezahl|zahlung|abgebucht|paiement|paye|\bpag|cobr|betal|afgeschreven/i],
 ['invoice',/invoice|rechnung|factur|fattur|fatura|zahlungsziel|\bdue\b|echeance|échéance|scade|vence|fällig/i],['shipment',/ship|deliver|parcel|arriv|tracking|dispatch|liefer|versand|paket|sendung|livr|colis|exped|envi|entreg|seguimiento|sped|consegn|bezorg|lever|verzond|zending|reach|\bkomm|ankunft|zugestellt|\bkom(?:t|en)\b|aankom|\bllega|\bsal(?:e|io|ió)\b|cheg|\bpart(?:e|i)\b/i],
 ['booking',/book|reserv|buchung|termin|prenota|boeking/i],['subscription',/subscri|renew|abo\b|abonn|suscrip|rinnov|verleng/i],['order',/\border|bestell|command|pedido|ordin|encomenda/i]]
const kindsIn=(text:string)=>kindWords.filter(([,pattern])=>pattern.test(text)).map(([kind])=>kind)
/** A slip of the finger: one digit off, or two that changed places. */
function slip(a:string,b:string){
 if(a.length!==b.length||a.length<4)return false
 const off=[...a].flatMap((character,index)=>character===b[index]?[]:[index])
 return off.length===1||off.length===2&&off[1]===off[0]+1&&a[off[0]]===b[off[1]]&&a[off[1]]===b[off[0]]
}

const cut=(text:string)=>{const line=text.replace(/\s+/g,' ').trim(),characters=[...line];return characters.length>maxQuote?characters.slice(0,maxQuote-1).join('').trimEnd()+'…':line}
const shown=(record:SourceRecord,sentence:Sentence|undefined):Written=>({from:record.from,id:record.id,label:record.label,at:record.at,link:record.link,quote:record.line??(sentence?cut(sentence.text):null)})

interface Point {detail:Detail;sentence:Sentence|undefined;text:string;named:boolean;numbers:Numbered[];words:Set<string>;kinds:string[];wide:boolean}

export function compare(draft:Reading,records:SourceRecord[]):{items:Checked[];more:number}{
 const sorted=[...records].sort(byRank),everyNumber=draft.details.flatMap(detail=>isNumber(detail.value)?[detail.value]:[]),items:Checked[]=[],met:Value[]=[]
 // Built once: articles and long tickets have many sentences.
 const read=sorted.map(record=>({record,parts:record.reading.sentences.flatMap(sentence=>{const details=within(record.reading,sentence);return details.length?[{sentence,details,words:topic(sentence.text)}]:[]})}))
 for(const detail of draft.details){
  const sentence=sentenceOf(draft,detail),near=within(draft,sentence)
  const statement=detail.value.kind==='payment'||detail.value.kind==='refund'
  if(met.some(value=>!statement&&same(value,detail.value)))continue
  met.push(detail.value)
  const text=sentence?.text??detail.text,here=near.flatMap(item=>isNumber(item.value)?[item.value]:[])
  // A draft about one order says its number once. A sentence without it may still speak of something else.
  const point:Point={detail,sentence,text,named:!!here.length,numbers:here.length?here:everyNumber.length===1?everyNumber:[],words:topic(text),kinds:kindsIn(text),wide:!everyNumber.length}
  const found=statement?statementIn(point,near,read):valueIn(point,read)
  const mine=found.same.filter(own),state:State=mine.length?'record':found.same.length?'customer_only':'none'
  items.push({text:cut(detail.text),kind:detail.value.kind,state,written_in:unique(found.same).slice(0,maxWritten),says_something_else:unique(found.other).slice(0,maxElse)})
 }
 // One record often carries several details. Its words are shown once as a source and once as a difference.
 const quoted=new Set<string>(),once=(side:string)=>(item:Written)=>{
  const key=side+item.from+item.id+item.quote
  if(quoted.has(key))return {...item,quote:null,link:null}
  quoted.add(key)
  return item
 }
 return {items:items.slice(0,maxItems).map(item=>({...item,written_in:item.written_in.map(once('same')),says_something_else:item.says_something_else.map(once('other'))})),more:Math.max(0,items.length-maxItems)}
}
const unique=(written:Written[])=>written.filter((item,index)=>written.findIndex(other=>other.from===item.from&&other.id===item.id&&(item.from!=='article'||other.quote===item.quote))===index)

type Read={record:SourceRecord;parts:{sentence:Sentence;details:Detail[];words:Set<string>}[]}
type Found={same:Written[];other:Written[]}
const namesOf=(record:SourceRecord)=>[...record.fields??[],...record.reading.details.map(detail=>detail.value)].filter(isNumber)
const share=(a:Numbered[],b:Numbered[])=>a.some(one=>b.some(two=>sameNumber(one,two)))

function valueIn(point:Point,read:Read[]):Found{
 const {detail:{value},numbers,named,words,text,wide}=point,same_:Written[]=[],closest:Written[]=[],loose:Written[]=[],rest:Written[]=[]
 for(const {record,parts} of read){
  const part=parts.find(part=>part.details.some(detail=>same(value,detail.value)))
  if(part||record.fields?.some(field=>same(value,field))||value.kind==='date'&&record.sent&&aboutMessage.test(text)&&record.sent.some(day=>value.days.some(other=>sameDay(day,other))))same_.push(shown(record,part?.sentence??record.reading.sentences[0]))
 }
 const proven=same_.some(own)
 for(const {record,parts} of read){
  if(same_.some(item=>item.from===record.from&&item.id===record.id))continue
  if(isNumber(value)){
   // Another number on record matters when this one is on none and looks like a slip of it.
   const other=!same_.length&&[...record.fields??[],...parts.flatMap(part=>part.details.map(detail=>detail.value))].some(item=>isNumber(item)&&slip(item.number,value.number))
   if(other)rest.push(shown(record,parts.find(part=>part.details.some(detail=>isNumber(detail.value)&&slip(detail.value.number,value.number)))?.sentence))
   continue
  }
  if(record.from==='fact'){
   const kind=point.kinds.includes(record.kind??'')
   if(!has(record,value.kind)||!named&&!kind||numbers.length&&!share(numbers,namesOf(record))||!numbers.length&&!wide)continue
   // Two sources may disagree about one refund. A payment of another amount says nothing against a refund that is on record.
   if(proven?sameThing(record,read,value):kind)closest.push(shown(record,undefined))
   // Every fact has a date of its own, so only a fact of the kind the sentence speaks of can contradict a date.
   else if(!proven&&value.kind!=='date')loose.push(shown(record,undefined))
   continue
  }
  if(proven)continue
  const [part]=parts.filter(part=>part.details.some(detail=>detail.value.kind===value.kind)&&
   (named&&share(numbers,part.details.map(detail=>detail.value).filter(isNumber))||(!named||record.from==='article')&&about(words,part.words)))
   .sort((a,b)=>shared(words,b.words)-shared(words,a.words))
  if(part)rest.push(shown(record,part.sentence))
 }
 return {same:same_,other:[...closest.length?closest:loose,...rest]}
}
const has=(record:SourceRecord,kind:Value['kind'])=>[...record.fields??[],...record.reading.details.map(detail=>detail.value)].some(value=>value.kind===kind)
/** Another fact of the same kind about the same order already carries the value, and this one differs. */
const sameThing=(record:SourceRecord,read:Read[],value:Value)=>read.some(({record:other})=>other!==record&&other.from==='fact'&&other.kind===record.kind&&share(namesOf(other),namesOf(record))
 &&[...other.fields??[],...other.reading.details.map(detail=>detail.value)].some(item=>same(item,value)))

/** "We refunded $12.50 for order 10482" needs a refund on record, of that order and that amount where it names them. */
function statementIn(point:Point,near:Detail[],read:Read[]):Found{
 const {detail:{value},numbers}=point,out:Found={same:[],other:[]},amounts=near.filter(detail=>detail.value.kind==='amount')
 for(const {record,parts} of read){
  if(record.from==='article')continue
  const fact=record.from==='fact',said=parts.flatMap(part=>part.details.flatMap(detail=>detail.value.kind===value.kind?[{part,value:detail.value}]:[]))
  if(!said.length&&!record.fields?.some(field=>field.kind===value.kind))continue
  const about=fact?namesOf(record):said.flatMap(({part})=>part.details.map(detail=>detail.value).filter(isNumber))
  if(numbers.length&&about.length&&!share(numbers,about))continue
  const agrees=said.find(item=>same(item.value,value)),field=!said.length&&record.fields?.some(field=>same(field,value))
  const sums=(fact?record.fields??[]:(agrees??said[0])!.part.details.map(detail=>detail.value)).filter(item=>item.kind==='amount')
  const amount=!amounts.length||!sums.length||amounts.some(one=>sums.some(two=>same(one.value,two)))
  const item=shown(record,(agrees??said[0])?.part.sentence)
  if((agrees||field)&&amount)out.same.push(item);else out.other.push(item)
 }
 // What somebody wrote earlier in the ticket is overtaken by a record of the event itself.
 if(out.same.some(own))out.other=out.other.filter(item=>item.from==='fact')
 return out
}
