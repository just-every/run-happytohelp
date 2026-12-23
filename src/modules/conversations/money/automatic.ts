import type {Env} from '../../../platform/env'
import {amounts,same} from './amounts'
import {sentences,plain} from './text'
import {moneyIn} from './ticket'
import {changesPrice,givesIn,languagesOf} from './words'

const any=(...parts:string[])=>new RegExp(`(?<![\\p{L}\\p{N}])(?:${parts.join('|')})(?![\\p{L}\\p{N}])`,'u')
/** Speaks as the company or to this customer: "we refund you", "your refund". Without any of these a sentence only tells what holds for everybody. */
const personal=any(
 "i|we|us|our|your|yours|i'(?:ll|ve|m)|we'(?:ll|ve|re)|you'(?:ll|ve|re)|you (?:will|get|receive|are|have|qualify)|this (?:time|case|order|payment)",
 'ich|wir|uns\\w*|ihnen|ihr\\w*|dir|dein\\w*|sie (?:bekommen|erhalten)|du (?:bekommst|erhaltst)','je|j|nous|notre|nos|on|vos|votre|vous (?:recevrez|recevez|aurez|serez|etes)','yo|nosotros|nuestr\\w*|su|sus|tu|tus|te|le|les|[a-z]+mos|he|recibira\\w*',
 'io|noi|nostr\\w*|suo|sua|tuo|tua|ti|le|vi|ho|[a-z]+iamo|ricevera\\w*','ik|wij|we|ons|onze|jouw|je|uw|u krijgt|u ontvangt','eu|nos|nosso|nossa|seu|sua|lhe|te|[a-z]+mos|recebera\\w*','jag|vi|oss|var|vart|ditt|din|dig|jeg|os|vores|dit|dig|deg|var',
 'my|nasz\\w*|twoj\\w*|ci|panu|pani|[a-z]+(?:my|lismy)','me|mina|meidan|sinun|sinulle|teille|teidan|[a-z]+mme')
/** Why words that no person has read may not go out by themselves, or null: an automatic AI reply, an insight, the report of a local
 * computer. There is nobody to ask what they do about money, so a person answers instead. `cites`: they rest on published help
 * articles, and may then repeat what those say for everybody. Without it, nothing at all goes out to a customer who asks for money. */
export async function aPersonAnswers(env:Env,projectId:string,conversationId:string|null,words:string,cites?:boolean):Promise<string|null>{
 const {reading,published,asks}=await moneyIn(env,projectId,conversationId,words)
 if(!reading.gives)return asks&&cites===undefined?'the customer asked about money':null
 const text=plain(words),languages=languagesOf(text),giving=sentences(text).filter(part=>givesIn(part)||changesPrice(part,languages))
 const general=cites&&giving.length>0&&languages.length>0&&!giving.some(part=>personal.test(part))
  &&amounts(text).every(one=>published.some(price=>same(price,one)))
 return general?null:reading.why
}
