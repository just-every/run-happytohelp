import type {Env} from '../../platform/env'
import {ToolRefusal,type JsonSchema,type ToolContext,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {memberAccess} from '../../modules/access/gate'
import {customerFacts} from '../../modules/customers/facts/read'
import {waitingAnswers} from '../../modules/integrations/mail-holds'
import {conversationsToTake,takenConversations,takenFile} from '../../modules/conversations/take-out'
import {readScope} from './facts-shape'
import {heldMailSummary} from './held-mail'
import {afterId,idCursor,nextCursor,pageCursor} from './id-page'
import {targetId} from './input'
import {askedOwnerSchema,withOwnerAnswers} from './owner-answers'
import {actorFor,readable,readClasses,redacted} from './read'
import {withSupportReadEffects} from './read-effects'
import {invalidArgument} from './refusals'

/** The way out: conversations in a form any support service can take (docs/AGENT-DOOR.md, "Take conversations out"). */
const scope='happytohelp.conversations.read',needs=[scope,'happytohelp.notes.read','happytohelp.people.read']
const clauses=['CONVERSATION-001','IDENTITY-001']
const mostConversations=25,usualConversations=10,mostFacts=100,filePart=524_288

/** Private notes, names and addresses are part of a conversation. Taking one out without them would look complete and not be,
 * so a missing grant or a sponsor who sees only some tickets is a refusal that says so. */
async function whole(env:Env,ctx:ToolContext){
 if(ctx.clientId?.startsWith('edition:'))throw new ToolRefusal('insufficient_scope')
 const missing=needs.filter(name=>!ctx.scopes.includes(name))
 if(missing.length)throw new ToolRefusal('insufficient_scope','insufficient_scope',{reason:`Taking conversations out also needs ${missing.join(' and ')}. Ask the owner to grant it on the Agents page.`})
 const actor=await actorFor(env,ctx,'conversations.notes')
 if((await memberAccess(env.DB,actor.projectId,actor.id))?.ticketScope!==null)throw new ToolRefusal('insufficient_scope','insufficient_scope',{reason:'The person you work for does not see every ticket here, so what you took out would not be complete. Ask the owner to grant this to you.'})
 return actor
}
const day=/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2}))?$/
function sinceOf(value:unknown){
 if(value===undefined)return 0
 const at=day.test(String(value))?Date.parse(String(value)):NaN
 if(!Number.isFinite(at))throw invalidArgument('since','a date such as 2026-03-31, or a date and time with a zone','2026-03-31T00:00:00Z')
 return at
}

const waitingMail=async(env:Env,project:string)=>{const waiting=await waitingAnswers(env,project);return waiting?{waiting_mail:waiting}:{}}

const nullable=(type:string):JsonSchema=>({type:[type,'null']})
const object=(properties:Record<string,JsonSchema>,optional:string[]=[]):JsonSchema=>({type:'object',properties,required:Object.keys(properties).filter(name=>!optional.includes(name)),additionalProperties:false})
const person:Record<string,JsonSchema>={id:targetId,name:nullable('string'),email:nullable('string')}
const file=object({id:targetId,filename:{type:'string'},content_type:{type:'string'},size:{type:'integer'}})
const message=object({id:targetId,written_at:{type:'string',description:'The true time it was written, also for one that was brought in.'},
 private:{type:'boolean',description:'true: a note the team wrote for itself. No customer has seen it.'},
 author:object({kind:{enum:['customer','staff','agent','ai','automatic','unknown'],description:'agent: written by an agent for the person named. automatic: a machine wrote it, such as an out-of-office mail.'},id:targetId,name:nullable('string'),email:nullable('string'),agent:{type:'string'}},['id','agent']),
 text:{type:['string','null'],description:'The words as written. Null when erased.'},erased:{type:'boolean'},
 mail:{type:'object',properties:{state:{enum:['waiting','not_sent','unknown']},tried_until:{type:'string'},copies_left:{type:'integer'}},required:['state'],additionalProperties:false,description:'Only on an answer whose mail has not left. waiting: the mail provider has not taken it yet, and it is tried again until tried_until; copies_left counts the readers whose copy left already. not_sent: no copy left, and none will. unknown: the provider may have taken it. Do not tell the customer’s next service that this answer was sent.'},
 brought_from:{type:['object','null'],description:'Set when an import brought this message here: the product and its own id there, null for a private note that came with its whole ticket. If you go back to that product, it holds this message already.'},
 files:{type:'array',items:file,description:'Read the bytes with happytohelp.conversations.export_file.'}},['erased','mail'])
const conversation=object({id:targetId,mark:{type:'string',description:'Write this into the copy’s external id. When the company moves here again, the copy is recognised by it and not imported twice.'},
 came_from:{type:['object','null'],description:'The product, ticket_id and status_there of the ticket this was imported from. Null when it began here.'},
 merged_into:{type:['string','null'],description:'The conversation this one was merged into here.'},subject:{type:'string'},status:{enum:['new','open','pending','on_hold','solved','closed']},status_name:nullable('string'),
 status_changed_here_at:{type:['string','null'],description:'When somebody last chose the status here.'},priority:{type:'string'},channel:{type:'string'},tags:{type:'array',items:{type:'string'}},
 created_at:{type:'string'},updated_at:{type:'string'},solved_at:nullable('string'),
 requester:{anyOf:[object({...person,address_proven:{type:'boolean',description:'false: nothing here proves that this person owns the address. Somebody may have typed it.'}}),{type:'null'}]},
 also_in_it:{type:'array',items:object(person),description:'Other people in this conversation.'},assigned_to:{type:['object','null']},messages:{type:'array',items:message,description:'Everything said, oldest first, private notes included.'},
 asked_owner:askedOwnerSchema,facts:{type:'array',items:{type:'object'},description:'What other tools said about this customer: payments, parcels, promises with their due date. Only with the happytohelp.facts.list scope.'}},['asked_owner','facts'])

function exportTool(env:Env):ToolDefinition{
 const prepared=new WeakMap<Record<string,unknown>,{person:string;record:unknown}>()
 const read=async(args:Record<string,unknown>,ctx:ToolContext)=>{
  const actor=await whole(env,ctx),since=sinceOf(args.since),customerWrote=args.customer_wrote===true,limit=(args.limit as number|undefined)??usualConversations
  const search=JSON.stringify(['export',actor.projectId,since,customerWrote]),after=await afterId(search,args.cursor as string|undefined)
  const {ids,more}=await conversationsToTake(env,actor.projectId,{after,limit,since,customerWrote}),facts=ctx.scopes.includes(readScope)
  const conversations=await Promise.all((await takenConversations(env,actor.projectId,ids)).map(async({contact_id,conversation})=>{
   const {ticket}=await withOwnerAnswers(env,ctx,conversation.id,{ticket:{} as {asked_owner?:object[]}})
   return {...conversation,...ticket,...(facts?{facts:(await customerFacts(env,actor.projectId,contact_id,mostFacts,ctx.now())).facts}:{})}
  }))
  return readable(env,ctx,redacted({conversations,next_cursor:more?await idCursor(search,ids.at(-1)!):null,left_out:facts?[]:['facts: needs the happytohelp.facts.list scope'],
   ...(args.cursor===undefined?{...await heldMailSummary(env,ctx,actor),...await waitingMail(env,actor.projectId)}:{})}))
 }
 return withSupportReadEffects(env,{
  name:'happytohelp.conversations.export',scope,title:'Take conversations out, to keep them or to move to another support service',readOnly:true,untrusted:true,classes:['standard','sensitive'],clauses,
  description:'Every conversation somebody wrote on, noted on or changed the status of here since a time, whole: all texts with their true dates and authors, private notes, files, what the owner was asked, and what is still open. Without since, from the beginning. customer_wrote returns only those where a customer wrote here since then: after a company has gone back to its old service, ask it every working day with the time of the return. held_mail counts mail that waits in Suspended and is in no conversation yet, waiting_mail counts answers the mail provider has not taken yet. Changes nothing here. '
   +'Also needs the happytohelp.notes.read and happytohelp.people.read scopes. In a checkout, scripts/export-conversations.mjs saves it all and scripts/return-to-zendesk.mjs copies it to Zendesk without mailing a customer.',
  inputSchema:{type:'object',properties:{since:{type:'string',minLength:10,maxLength:40,description:'A date such as 2026-03-31, or a date and time with a zone.'},
   customer_wrote:{type:'boolean',description:'true: only conversations where a customer wrote here since then.'},
   limit:{type:'integer',minimum:1,maximum:mostConversations,description:`Conversations a page, ${usualConversations} without it. A page can hold fewer when they are long.`},cursor:pageCursor},required:[],additionalProperties:false},
  outputSchema:{type:'object',properties:{conversations:{type:'array',items:conversation,maxItems:mostConversations},next_cursor:nextCursor,
   left_out:{type:'array',items:{type:'string'},description:'What this answer does not hold, and why. Empty when it is complete.'},held_mail:{type:'object',description:'On the first page, while mail waits in Suspended. Read it with happytohelp.held_mail.list.'},
   waiting_mail:{type:'object',properties:{answers:{type:'integer'},tried_until:nullable('string')},description:'On the first page, while answers written here still wait for the mail provider: how many, and until when the last of them is tried again. Export again when it is gone.'}},required:['conversations','next_cursor','left_out'],additionalProperties:false},
  async classify(args,ctx){const record=await read(args,ctx);prepared.set(args,{person:ctx.person.id,record});return readClasses(record)},
  async run(args,ctx){return {result:await read(args,ctx)}},
 },prepared)
}

function fileTool(env:Env):ToolDefinition{
 const prepared=new WeakMap<Record<string,unknown>,{person:string;record:unknown}>()
 const read=async(args:Record<string,unknown>,ctx:ToolContext)=>{
  const actor=await whole(env,ctx),offset=(args.offset as number|undefined)??0
  const found=await takenFile(env,actor.projectId,String(args.id),String(args.file_id),offset,filePart)
  if(!found)throw new ToolRefusal('not_found')
  const {bytes,...rest}=found,end=offset+bytes.length
  return {...rest,offset,base64:bytes.toString('base64'),next_offset:end<rest.size&&bytes.length?end:null}
 }
 return withSupportReadEffects(env,{
  name:'happytohelp.conversations.export_file',scope,title:'Take one file of a conversation out',readOnly:true,untrusted:true,classes:['standard'],clauses,
  description:'The bytes of one file that happytohelp.conversations.export lists, in base64, up to 512 KiB a call. Call again with next_offset until it is null. Needs the same scopes. Changes nothing here.',
  inputSchema:{type:'object',properties:{id:{...targetId,description:'The conversation.'},file_id:{...targetId,description:'The id in files.'},offset:{type:'integer',minimum:0,maximum:1_000_000_000}},required:['id','file_id'],additionalProperties:false},
  outputSchema:object({filename:{type:'string'},content_type:{type:'string'},size:{type:'integer'},offset:{type:'integer'},base64:{type:'string'},next_offset:nullable('integer')}) as ToolDefinition['outputSchema'],
  async classify(args,ctx){prepared.set(args,{person:ctx.person.id,record:await read(args,ctx)});return [{class:'standard',facts:{measure:1}}]},
  async run(args,ctx){return {result:await read(args,ctx)}},
 },prepared)
}
export const takeOutTools=(env:Env)=>[exportTool(env),fileTool(env)]
