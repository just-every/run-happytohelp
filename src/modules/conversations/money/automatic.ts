import type {Env} from '../../../platform/env'
import {anonymousReaders} from '../../knowledge/door'
import {readKnowledgeSource,type PublicReference} from '../../knowledge/public-sources'
import {amounts,same} from './amounts'
import {plain,sentences,squeezed} from './text'
import {moneyIn} from './ticket'
import {changesPrice,givesIn,languagesOf} from './words'

const any=(...parts:string[])=>new RegExp(`(?<![\\p{L}\\p{N}])(?:${parts.join('|')})(?![\\p{L}\\p{N}])`,'u')
/** Speaks as the company or to this customer: "we refund you", "your refund". Without any of these a sentence only tells what holds for everybody. */
const personal=any(
 "i|we|us|our|your|yours|i'(?:ll|ve|m)|we'(?:ll|ve|re)|you'(?:ll|ve|re)|you (?:will|get|receive|are|have|qualify)|this (?:time|case|order|payment)",
 'ich|wir|uns\\w*|ihnen|ihr\\w*|dir|dein\\w*|sie (?:bekommen|erhalten)|du (?:bekommst|erhaltst)','je|j|nous|notre|nos|on|vos|votre|vous (?:recevrez|recevez|aurez|serez|etes)','yo|nosotros|nuestr\\w*|su|sus|tu|tus|te|le|les|[a-z]+mos|he|recibira\\w*',
 'io|noi|nostr\\w*|suo|sua|tuo|tua|ti|le|vi|ho|[a-z]+iamo|ricevera\\w*','ik|wij|we|ons|onze|jouw|je|uw|u krijgt|u ontvangt','eu|nos|nosso|nossa|seu|sua|lhe|te|[a-z]+mos|recebera\\w*','jag|vi|oss|var|vart|ditt|din|dig|jeg|os|vores|dit|dig|deg|var',
 'my|nasz\\w*|twoj\\w*|ci|panu|pani|[a-z]+(?:my|lismy)','me|mina|meidan|sinun|sinulle|teille|teidan|[a-z]+mme')
/** Tells that something has been decided or done, "refund approved": that is about one customer too, whoever is named. */
const decided=any(
 'approved|granted|authori[sz]ed|issued|processed|completed|initiated|confirmed|sent|on (?:its|the) way','genehmigt|bewilligt|veranlasst|freigegeben|angewiesen|erledigt|bestatigt|unterwegs',
 'approuv\\w*|accord\\w*|effectu\\w*|valid\\w*|confirm\\w*','aprobad\\w*|concedid\\w*|procesad\\w*|realizad\\w*|confirmad\\w*|en camino','approvat\\w*|concess\\w*|effettuat\\w*|elaborat\\w*|confermat\\w*|in arrivo',
 'goedgekeurd|toegekend|verwerkt|bevestigd|onderweg','aprovad\\w*|processad\\w*|efetuad\\w*|a caminho','godkan\\w*|godkend\\w*|godkjent\\w*|bevilj\\w*|bevilg\\w*|behandla[dt]|behandlet|pa vag|pa vej|pa vei',
 'zatwierdz\\w*|przyznan\\w*|zrealizowan\\w*|w drodze','hyvaksytty|myonnetty|kasitelty|matkalla')
/** "Refunds are processed within a week" tells what holds for everybody. */
const everybodys=any('refunds|returns|credits|discounts|vouchers')
const ofOneCustomer=(sentence:string)=>personal.test(sentence)||decided.test(sentence)&&!everybodys.test(sentence)
/** Why words that no person has read may not go out by themselves, or null: an automatic AI reply, an insight, the report of a local
 * computer. There is nobody to ask what they do about money, so a person answers instead. `cites`: the published help articles they rest
 * on, whose rules they may repeat. Without it, nothing at all goes out to a customer who asks for money. */
export async function aPersonAnswers(env:Env,projectId:string,conversationId:string|null,words:string,cites?:readonly PublicReference[]):Promise<string|null>{
 const {reading,published,asks}=await moneyIn(env,projectId,conversationId,words)
 if(!reading.gives)return asks&&cites===undefined?'the customer asked about money':null
 const text=plain(words),languages=languagesOf(text),giving=sentences(text).filter(part=>givesIn(part)||changesPrice(part,languages))
 if(!cites?.length||!giving.length||!amounts(text).every(one=>published.some(price=>same(price,one))))return reading.why
 const stands=await standsIn(env,projectId,cites),repeats=!asks&&sentences(text).every(stands)
 return giving.every(part=>ofOneCustomer(part)?repeats:languages.length>0||stands(part))?null:reading.why
}
/** Whether a whole sentence stands word for word in these articles, as anybody can read them. */
async function standsIn(env:Env,projectId:string,cites:readonly PublicReference[]){
 const rows=await Promise.all(cites.map(ref=>readKnowledgeSource(env,projectId,ref,anonymousReaders)))
 const said=new Set(rows.flatMap(row=>row?sentences(plain(`${row.title}\n${row.content}`)).map(squeezed):[]))
 return (sentence:string)=>said.has(squeezed(sentence))
}
