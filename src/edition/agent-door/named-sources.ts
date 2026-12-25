import type {Actor,Env} from '../../platform/env'
import {REPLY_TOOL,START_TOOL} from '../../platform/agent-message-tools'
import {contactAvailableSql} from '../../modules/conversations/contact-privacy'
import {ticketScopeSql} from '../../modules/access/ticket-scope'
import {ticketUrl} from '../../modules/api-integrations/ticket-link'
import {lineOf,quoted} from '../../modules/outside-desk/words'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {corrections} from './corrections/known'
import {olderMark} from './corrections/shown'
import {targetId} from './input'
import {ANSWER_TOOL,EARLIER} from './outside-desk-names'
import {linkedProject} from './people'
import {invalidArgument} from './refusals'

/** What one price, date or promise in the words rests on, as the agent says it. HappyToHelp checks that the source is there. Whether the
 * words follow from it is for the owner to judge. */
export interface Named {words:string;article?:string;rule?:string;letter?:string;page?:string}
const kinds=['article','rule','letter','page'] as const
export const namedSourcesInput={sources:{type:'array' as const,maxItems:10,description:'For each price, date and promise in your words, what it rests on. The owner reads it beside the words before he answers, and the customer never does. Give one of article, rule, letter or page. Give none of them when nothing stands behind the words: he reads that too, and it is better than a source that does not say it.',
 items:{type:'object' as const,properties:{words:{type:'string' as const,minLength:1,maxLength:300,description:'The price, date or promise, copied from content.'},
  article:{...targetId,description:'id of a published help article that says it.'},rule:{...targetId,description:'id of a rule of the kept desk, or of a kept correction (how: learned).'},
  letter:{type:'string' as const,minLength:1,maxLength:200,description:`An earlier letter of the company that says it: the id of its message from a transcript here, or in the kept desk the number of a ticket that ${EARLIER} gave for this ticket.`},
  page:{type:'string' as const,minLength:9,maxLength:500,pattern:'^https://',description:'Address of a web page that you read. HappyToHelp does not open it, and tells the owner so.'}},required:['words'],additionalProperties:false}}}
export const namedSources=(args:Record<string,unknown>)=>(args.sources??[]) as Named[]

export interface Shown {words:string;found:boolean;says:string;link?:string;quote?:string}
const nothing='Nothing stands behind this. Your agent says so itself.',gone='What your agent named for this is no longer there.'
const webPage=(address:string)=>{const url=URL.canParse(address)?new URL(address):null;return url?.protocol==='https:'&&!url.username&&!url.password?url:null}
interface Letter {id:string;content:string;created_at:number;conversation_id:string}
const letterHere=(env:Env,projectId:string,id:string,reader:string)=>env.DB.prepare(`SELECT m.id,m.content,m.created_at,m.conversation_id FROM messages m JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id
 WHERE m.project_id=? AND m.id=? AND m.actor_role NOT IN ('contact','system') AND m.erased_at IS NULL AND length(m.content)>0 AND ${ticketScopeSql('?')} AND ${contactAvailableSql()}`).bind(projectId,id,reader).first<Letter>()
/** One source as it is now, or null when it is not there. `earlier`: what the kept desk gave for the ticket. */
async function look(env:Env,projectId:string,reader:string,origin:string,item:Named,earlier:readonly string[]|null):Promise<Shown|null>{
 const shown=(says:string,more:Partial<Shown>={}):Shown=>({words:item.words,found:true,says,...more})
 if(item.article){
  const article=await env.DB.prepare("SELECT title FROM knowledge_articles WHERE project_id=? AND id=? AND status='published'").bind(projectId,item.article).first<{title:string}>()
  return article&&shown(`Your help article “${article.title}”`,{link:`${origin}/projects/${encodeURIComponent(projectId)}/articles`})
 }
 if(item.rule){
  const rule=await env.DB.prepare(`SELECT content says,source FROM outside_rules WHERE project_id=?1 AND id=?2 UNION ALL SELECT says,'correction' FROM owner_corrections WHERE project_id=?1 AND id=?2 AND ended IS NULL LIMIT 1`).bind(projectId,item.rule).first<{says:string;source:string}>()
  return rule&&shown(rule.source==='correction'?'What your agent kept from a correction':'Your rule',{quote:rule.says})
 }
 if(item.letter&&earlier)return earlier.includes(item.letter.replace(/^#/,''))?shown(`An earlier answer on ticket #${item.letter.replace(/^#/,'')}`):null
 if(item.letter){
  const letter=await letterHere(env,projectId,item.letter,reader)
  return letter&&shown(`An earlier letter of ${new Date(letter.created_at).toISOString().slice(0,10)}`,{quote:lineOf(letter.content,240),link:ticketUrl(env,origin,projectId,letter.conversation_id)})
 }
 if(item.page){
  const url=webPage(item.page)
  return url&&shown('A web page. HappyToHelp did not open it.',{link:url.href})
 }
 return {words:item.words,found:false,says:nothing}
}
const earlierOf=async(env:Env,projectId:string,tool:string,args:Record<string,unknown>)=>tool===ANSWER_TOOL?JSON.parse(await env.DB.prepare('SELECT earlier_json FROM outside_tickets WHERE project_id=? AND id=?').bind(projectId,args.id).first<string>('earlier_json')??'[]') as string[]:null

/** Before anybody is asked: the words stand in the text and the source is there, for this agent too. A letter that was corrected is none. */
export async function requireNamedSources(env:Env,ctx:ToolContext,tool:string,args:Record<string,unknown>,actor:Pick<Actor,'id'|'projectId'>,content:string|null,people:readonly string[]){
 const list=namedSources(args)
 if(!list.length)return
 const earlier=await earlierOf(env,actor.projectId,tool,args),accepted={article:'id of a published help article',rule:'id of a rule or of a kept correction as it is given now',letter:earlier?`number of a ticket that ${EARLIER} gave for this ticket`:'id of a message that the company sent, from a transcript you can read',page:'a whole https address'}
 for(const [index,item] of list.entries()){
  const at=`sources[${index}]`,given=kinds.filter(kind=>item[kind]!==undefined)
  if(!content||quoted(content,item.words)===null)throw invalidArgument(at+'.words','words that stand in content, copied from it')
  if(given.length>1)throw invalidArgument(at,'one of article, rule, letter or page. Name the one that says it')
  if(given.length&&!await look(env,actor.projectId,actor.id,ctx.origin,item,earlier))throw invalidArgument(`${at}.${given[0]}`,`${accepted[given[0]!]}. Leave it out when nothing stands behind these words`)
  if(item.letter&&!earlier){
   const letter=(await letterHere(env,actor.projectId,item.letter,actor.id))!,mark=olderMark(await corrections(env,actor.projectId,ctx.origin),letter.content,letter.created_at,[letter.id],people)
   if(mark)throw invalidArgument(at+'.letter',`another source, because this letter was corrected since. ${mark.says}`)
  }
 }
}
const tools=new Set([REPLY_TOOL,START_TOOL,ANSWER_TOOL])
/** Read when the owner looks, so a source that went away since says so. It is no part of what he approves. */
export async function shownSources(env:Env,origin:string,projectId:string,reader:string,{tool,args}:Pick<SavedApproval,'tool'|'args'>):Promise<Shown[]>{
 const list=tools.has(tool)?namedSources(args):[]
 if(!list.length)return []
 const earlier=await earlierOf(env,projectId,tool,args)
 return Promise.all(list.map(async item=>await look(env,projectId,reader,origin,item,earlier)??{words:item.words,found:false,says:gone}))
}
/** The same in lines, for the owner's Today. */
export async function sourceNotices(env:Env,origin:string,saved:SavedApproval){
 const project=namedSources(saved.args).length?(await linkedProject(env))?.project_id:null
 return project?(await shownSources(env,origin,project,saved.principal.person.id,saved)).map(({words,says,quote,link,found})=>`“${lineOf(words)}” rests on: ${found?`${says}${quote?` “${lineOf(quote)}”`:says.startsWith('A web page')?` ${link}`:''}`:says}`):[]
}
