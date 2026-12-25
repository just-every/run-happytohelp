import type {Actor,Env} from '../../../platform/env'
import {memberAccess} from '../../../modules/access/gate'
import {ticketScopeSql} from '../../../modules/access/ticket-scope'
import type {ToolContext} from '../../../vendor/agent-base/modules/agent-door/index'
import {mayRead} from '../owner-answers'
import {ANSWER_TOOL,WITHDRAW} from '../outside-desk-names'
import {WITHDRAW_TOOL} from '../withdraw-reply'
import {waitingRequests} from './shown'
import {marker,stands} from './words'

export interface Place {id:string;title:string}
export interface Elsewhere {articles:Place[];saved_replies:Place[]}
/** Published articles and shared saved replies that hold one of these wordings. Nothing here changes them. */
export async function writtenIn(env:Env,projectId:string,wrong:readonly string[]):Promise<Elsewhere>{
 if(!wrong.length)return {articles:[],saved_replies:[]}
 const marks=JSON.stringify(wrong.map(marker)),has=(column:string)=>`EXISTS(SELECT 1 FROM json_each(?2) WHERE instr(lower(${column}),lower(value))>0)`
 const [articles,replies]=await env.DB.batch<Place&{content:string}>([
  env.DB.prepare(`SELECT id,title,summary||char(10)||content content FROM knowledge_articles WHERE project_id=?1 AND status='published' AND ${has("summary||' '||content")} ORDER BY updated_at DESC LIMIT 100`).bind(projectId,marks),
  env.DB.prepare(`SELECT m.id,v.title,v.content FROM macros m JOIN macro_heads h ON h.macro_id=m.id JOIN macro_versions v ON v.macro_id=m.id AND v.version=h.version WHERE m.project_id=?1 AND h.archived_at IS NULL AND json_extract(v.scope_json,'$.visibility')<>'personal' AND ${has('v.content')} LIMIT 100`).bind(projectId,marks),
 ])
 const holding=(rows:(Place&{content:string})[])=>rows.filter(row=>wrong.some(words=>stands(row.content,words))).map(({id,title})=>({id,title}))
 return {articles:holding(articles!.results),saved_replies:holding(replies!.results)}
}
/** Replies that an agent scheduled with these words. They are not sent, so somebody has to write anew. */
const scheduled=async(env:Env,actor:Actor,wrong:readonly string[])=>!wrong.length?[]:(await env.DB.prepare(`SELECT s.id,s.conversation_id ticket,s.body FROM workflow_schedules s JOIN conversations c ON c.id=s.conversation_id AND c.project_id=s.project_id
 WHERE s.project_id=? AND s.kind='reply' AND s.state='pending' AND EXISTS(SELECT 1 FROM h2h_agent_operations op WHERE op.id=s.id AND op.project_id=s.project_id) AND ${ticketScopeSql('?')} ORDER BY s.due_at LIMIT 200`)
 .bind(actor.projectId,actor.id).all<{id:string;ticket:string;body:string}>()).results.filter(row=>wrong.some(words=>stands(row.body,words))).map(({id,ticket})=>({scheduled_id:id,ticket,withdraw_with:'happytohelp.conversations.unschedule'}))
/** Where the wrong words still stand once a correction is kept, for the agent, with what to do about each. */
export async function stillSays(env:Env,ctx:ToolContext,actor:Actor,wrong:readonly string[]){
 const [later,{articles,saved_replies},requests,access]=await Promise.all([scheduled(env,actor,wrong),writtenIn(env,actor.projectId,wrong),waitingRequests(env),memberAccess(env.DB,actor.projectId,actor.id)])
 const holding=requests.filter(({saved})=>wrong.some(words=>stands(String(saved.args.content),words))),may=await Promise.all(holding.map(item=>mayRead(env,ctx,item.saved)))
 const waiting=[...holding.filter((_,index)=>may[index]).map(({id,saved})=>({approval_id:id,ticket:String(saved.args.id??''),withdraw_with:saved.tool===ANSWER_TOOL?WITHDRAW:WITHDRAW_TOOL})),...later]
 const open=access&&(access.permissions.has('knowledge.read')||access.permissions.has('knowledge.edit'))?articles.filter(({id})=>access.knowledgeArticleIds===null||access.knowledgeArticleIds.includes(id)):[]
 const next=[...(waiting.length?['Withdraw each waiting answer that says the old words and write it anew.']:[]),...(saved_replies.length?['Change the saved replies with happytohelp.saved_replies.update, if you may.']:[]),
  ...(open.length?['Tell the owner which published articles still say it and propose the new words. They are his: do not change them by yourself.']:[])]
 return {waiting,saved_replies,articles:open,next:next.length?next.join(' '):'The same words stand in no waiting answer, shared saved reply or published article. The same thing in other words is for you to look for. If you keep notes or wording of your own outside HappyToHelp, correct them too.'}
}
export const stillSaysSchema={type:'object',description:'Where the wrong words still stand, word for word.',properties:{waiting:{type:'array',items:{type:'object'}},saved_replies:{type:'array',items:{type:'object'}},articles:{type:'array',items:{type:'object'}},next:{type:'string'}},required:['waiting','saved_replies','articles','next'],additionalProperties:false} as const
