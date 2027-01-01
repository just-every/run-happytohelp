import {hashToken} from '../../platform/auth'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {ANSWER_TOOL} from './outside-desk-names'
import {invalidArgument} from './refusals'

/** A kind of answer is what the agent says it is, in its own words. Nobody approves the name and nothing checks what the agent puts
 * under it. The owner's yes to a kind counts in one workspace, for one tool: who answers tickets here and who answers in the other desk
 * write under different names and rules, so one yes never opens both. */
const prefix:Readonly<Record<string,string>>={[REPLY_TOOL]:REPLY_TOOL+'.kind.',[ANSWER_TOOL]:ANSWER_TOOL+'.kind.'}
/** Whether a standing approval, or a request, is for one kind of answer (of `tool`) and not for every ordinary one. */
export const isKind=(surface:unknown,tool?:string):surface is string=>typeof surface==='string'&&(tool?[tool]:Object.keys(prefix))
 .some(name=>surface.startsWith(prefix[name]!)&&/^[0-9a-f]{64}$/.test(surface.slice(prefix[name]!.length)))
export const kindId=async(tool:string,projectId:string,name:string)=>prefix[tool]+await hashToken(JSON.stringify([projectId,name.toLowerCase()]))

const naming='Name the kind of answer this is, in a few plain words of your own, such as "how to reset a password". Use the same words each time, and never a customer’s name or details. You decide which answers belong to a kind, and the owner is told so.'
export const kindInput={kind:{type:'string',minLength:3,maxLength:80,examples:['how to reset a password'],description:naming+' HappyToHelp counts for each kind how many the owner sent as you wrote them, changed or threw away.'}} as const
export const askForKindInput={ask_for_kind:{type:'boolean',description:'Only with a Business. Set true to ask the owner, with this answer, for a lasting yes to its kind: later answers of this kind then go out without asking, until the end date he chooses or until he takes it back. Everything else still asks. Offer it once, when he has sent several of a kind unchanged. Do not offer it again after he said no or sent only that one: yes_to_kind says so beside each kind you have used. He sees the record HappyToHelp keeps of the kind. It works where his policy asks him each time too. Under a yes that already covers this answer it changes nothing.'}} as const

/** The kind as it is kept with the call: its words tidied up, and the id a caller cannot send. */
export async function nameKind(tool:string,args:Record<string,unknown>,projectId:string){
 if(args.kind===undefined){
  if(args.ask_for_kind)throw invalidArgument('kind','needed with ask_for_kind. '+naming,kindInput.kind.examples[0])
  return args
 }
 const kind=String(args.kind).normalize('NFC').replace(/[\p{C}\s]+/gu,' ').trim()
 if(!/\p{L}{2}/u.test(kind))throw invalidArgument('kind',naming,kindInput.kind.examples[0])
 return {...args,kind,kind_id:await kindId(tool,projectId,kind)}
}
/** What the owner reads about the kind on the request itself. */
export const kindItems=(args:Record<string,unknown>)=>typeof args.kind_id==='string'?[`Your manager calls this kind of answer “${args.kind}”.`]:[]
