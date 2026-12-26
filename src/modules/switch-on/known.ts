import type {Env} from '../../platform/env'
import {memberAccess} from '../access/gate'
import {articleWords} from '../draft-sources/read'
import {memberReaders,visibleArticleSql} from '../knowledge/door'
import {answered,readableTurnSql} from './turns-sql'

const maxQuestions=400,maxEarlier=6,maxArticles=5,maxText=1500,maxArticleText=6000
interface Turn {conversation_id:string;created_at:number}
interface Answer {customer:string;answer:string;answered_at:number;same_customer:number}

/** Revisions order a single ticket. Across tickets and articles, even distinct source times
 * can collapse to the same stored millisecond. Only strictly earlier evidence can rank. */
export async function knownThen(env:Env,projectId:string,userId:string,turn:Turn,asked:string,seesArticles:boolean){
 const access=seesArticles?await memberAccess(env.DB,projectId,userId):null
 const readsArticles=!!access&&(access.permissions.has('knowledge.read')||access.permissions.has('knowledge.edit'))
 const [earlier_answers,articles]=await Promise.all([earlierAnswers(env,projectId,userId,turn,asked),readsArticles?articlesThen(env,projectId,userId,turn.created_at,asked,access.knowledgeArticleIds):null])
 return {earlier_answers,...articles??{articles:[],not_looked_in:['articles']}}
}

async function earlierAnswers(env:Env,projectId:string,userId:string,turn:Turn,asked:string){
 // Bound the question scan first, then pair before scoring. Even the word frequencies
 // and shortlist must be independent of questions without an eligible answer.
 const {results}=await env.DB.prepare(`WITH questions AS MATERIALIZED (
  SELECT m.conversation_id,m.revision,substr(m.content,1,${maxText}) customer,
   c.contact_id=(SELECT contact_id FROM conversations WHERE id=?3) same_customer
  FROM messages m INDEXED BY switch_on_messages CROSS JOIN conversations c ON c.id=m.conversation_id
  WHERE m.project_id=?1 AND m.created_at<?4 AND c.id<>?3 AND ${readableTurnSql('?1','?2')}
  ORDER BY m.created_at DESC LIMIT ${maxQuestions})
  SELECT q.customer,q.same_customer,substr(r.content,1,${maxText}) answer,r.created_at answered_at
  FROM questions q CROSS JOIN messages r ON r.id=(SELECT r.id FROM messages r
   WHERE r.project_id=?1 AND r.conversation_id=q.conversation_id AND r.revision>q.revision
    AND r.created_at<?4 AND r.erased_at IS NULL AND ${answered} ORDER BY r.revision LIMIT 1)`)
  .bind(projectId,userId,turn.conversation_id,turn.created_at).all<Answer>()
 return nearest(asked,results,row=>row.customer,row=>row.same_customer?2:1).slice(0,maxEarlier)
  .map(({same_customer,...pair})=>({...pair,...same_customer?{same_customer:true}:{}}))
}

async function articlesThen(env:Env,projectId:string,userId:string,at:number,asked:string,allowed:string[]|null){
 // Check publication on the latest strictly earlier snapshot. A draft there must
 // not revive an older publication, and the article must still be readable today.
 const {results}=await env.DB.prepare(`SELECT a.id,h.snapshot_json then_json FROM knowledge_articles a LEFT JOIN knowledge_article_history h ON h.id=(SELECT id FROM knowledge_article_history
   WHERE project_id=a.project_id AND article_id=a.id AND created_at<?2 ORDER BY created_at DESC,rowid DESC LIMIT 1)
  WHERE a.project_id=?1 AND (?3 IS NULL OR a.id IN (SELECT value FROM json_each(?3)))
   AND ${visibleArticleSql('a',memberReaders(userId))} ORDER BY a.id LIMIT 300`)
  .bind(projectId,at,allowed&&JSON.stringify(allowed)).all<{id:string;then_json:string|null}>()
 const then=results.flatMap(row=>{const article=row.then_json&&JSON.parse(row.then_json) as {title:string;content:string;status:string}|null;return article&&article.status==='published'?[{id:row.id,title:article.title,content:articleWords(article.content).trim()}]:[]})
 const near=nearest(asked,then,article=>article.title+' '+article.title+' '+article.content).slice(0,maxArticles)
 return {articles:near.map(article=>({...article,content:article.content.slice(0,maxArticleText)})),articles_written_since:results.length-then.length}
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
