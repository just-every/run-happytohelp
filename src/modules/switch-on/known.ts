import type {Env} from '../../platform/env'
import {memberAccess} from '../access/gate'
import {articleWords} from '../draft-sources/read'
import {articleVisible,memberReaders} from '../knowledge/door'
import {answered,readableTurnSql} from './turns-sql'

const maxQuestions=400,maxEarlier=6,maxArticles=5,maxText=1500,maxArticleText=6000
interface Turn {conversation_id:string;created_at:number}
interface Question {id:string;conversation_id:string;revision:number;created_at:number;content:string;same_customer:number}

/** What the company already knew when a customer wrote: how its team had answered other customers by then, and its help
 * articles as they were published then. Nothing here is later than the message. */
export async function knownThen(env:Env,projectId:string,userId:string,turn:Turn,asked:string,seesArticles:boolean){
 const access=seesArticles?await memberAccess(env.DB,projectId,userId):null
 const readsArticles=!!access&&(access.permissions.has('knowledge.read')||access.permissions.has('knowledge.edit'))
 const [earlier_answers,articles]=await Promise.all([earlierAnswers(env,projectId,userId,turn,asked),readsArticles?articlesThen(env,projectId,userId,turn.created_at,asked,access.knowledgeArticleIds):null])
 return {earlier_answers,...articles??{articles:[],not_looked_in:['articles']}}
}

async function earlierAnswers(env:Env,projectId:string,userId:string,turn:Turn,asked:string){
 const {results}=await env.DB.prepare(`SELECT m.id,m.conversation_id,m.revision,m.created_at,substr(m.content,1,${maxText}) content,
  c.contact_id=(SELECT contact_id FROM conversations WHERE id=?3) same_customer
  FROM messages m INDEXED BY switch_on_messages CROSS JOIN conversations c ON c.id=m.conversation_id
  WHERE m.project_id=?1 AND m.created_at<?4 AND c.id<>?3 AND ${readableTurnSql('?1','?2')} ORDER BY m.created_at DESC LIMIT ${maxQuestions}`)
  .bind(projectId,userId,turn.conversation_id,turn.created_at).all<Question>()
 const near=nearest(asked,results,row=>row.content,row=>row.same_customer?2:1).slice(0,maxEarlier*3)
 if(!near.length)return []
 const {results:replies}=await env.DB.prepare(`SELECT q.value->>'$.id' question,substr(r.content,1,${maxText}) content,r.created_at FROM json_each(?2) q CROSS JOIN messages r ON r.id=(SELECT r.id FROM messages r
  WHERE r.project_id=?1 AND r.conversation_id=q.value->>'$.conversation_id' AND r.revision>q.value->>'$.revision' AND r.created_at<=?3 AND r.erased_at IS NULL AND ${answered} ORDER BY r.revision LIMIT 1)`)
  .bind(projectId,JSON.stringify(near.map(({id,conversation_id,revision})=>({id,conversation_id,revision}))),turn.created_at).all<{question:string;content:string;created_at:number}>()
 const answers=new Map(replies.map(reply=>[reply.question,reply]))
 return near.flatMap(({id,content,same_customer})=>{const reply=answers.get(id);return reply?[{customer:content,answer:reply.content,answered_at:reply.created_at,...same_customer?{same_customer:true}:{}}]:[]}).slice(0,maxEarlier)
}

async function articlesThen(env:Env,projectId:string,userId:string,at:number,asked:string,allowed:string[]|null){
 const {results}=await env.DB.prepare(`SELECT a.id,h.snapshot_json then_json FROM knowledge_articles a LEFT JOIN knowledge_article_history h ON h.id=(SELECT id FROM knowledge_article_history
   WHERE project_id=a.project_id AND article_id=a.id AND created_at<=?2 ORDER BY created_at DESC,rowid DESC LIMIT 1)
  WHERE a.project_id=?1 AND a.status='published' AND (?3 IS NULL OR a.id IN (SELECT value FROM json_each(?3))) ORDER BY a.id LIMIT 300`)
  .bind(projectId,at,allowed&&JSON.stringify(allowed)).all<{id:string;then_json:string|null}>()
 const then=results.flatMap(row=>{const article=row.then_json&&JSON.parse(row.then_json) as {title:string;content:string;status:string}|null;return article&&article.status==='published'?[{id:row.id,title:article.title,content:articleWords(article.content).trim()}]:[]})
 const near=nearest(asked,then,article=>article.title+' '+article.title+' '+article.content).slice(0,maxArticles),readers=memberReaders(userId)
 const visible=await Promise.all(near.map(article=>articleVisible(env,projectId,article.id,readers)))
 // Only the version written since is held, so what the article said then is not known here.
 return {articles:near.filter((_,index)=>visible[index]).map(article=>({...article,content:article.content.slice(0,maxArticleText)})),articles_written_since:results.length-then.length}
}

const wordsOf=(text:string)=>new Set((text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)??[]).map(word=>word.slice(0,6)))
/** Those that share telling words with the question, closest first. A word most of them use tells little. */
function nearest<T>(asked:string,rows:T[],textOf:(row:T)=>string,weight:(row:T)=>number=()=>1){
 const wanted=wordsOf(asked),read=rows.map(row=>wordsOf(textOf(row))),uses=new Map<string,number>()
 for(const words of read)for(const word of words)if(wanted.has(word))uses.set(word,(uses.get(word)??0)+1)
 const tells=(word:string)=>Math.log((rows.length+1)/uses.get(word)!)
 return rows.map((row,index)=>({row,score:weight(row)*[...read[index]].reduce((sum,word)=>wanted.has(word)?sum+tells(word):sum,0)/Math.sqrt(8+read[index].size)}))
  .filter(item=>item.score>0).sort((a,b)=>b.score-a.score).map(item=>item.row)
}
