import {authorEvidence,authorSql,originalRequesterSql} from './author-read'
import type {Actor,Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {memberAccess} from '../access/gate'
import {ticketScopeSql} from '../access/ticket-scope'
import {writableConversationSql} from '../conversation-actions/merge-read'
import {redactRepositoryContent} from '../integrations/repository'
import {memberReaders} from '../knowledge/door'
import {referenceIds,renderKnowledgeFields} from '../knowledge/reference-store'
import {listMacros} from '../macros/store'
import {livePortalContact} from '../portal/identity'
import type {WaitingTicket} from './draft-candidates'

const stopWords=new Set(('a about after again all also am an and any are as at be been but by can could did do does doing '+
 'for from get got had has have hello help hi how i if im in into is it its just me my need no not now of on or our out '+
 'please so some than thank thanks that the their them then there these they this to too up us was we were what when '+
 'where which who why will with would you your yours').split(' '))
const limits={messages:30,messageText:4000,savedReplies:5,articles:3,articleText:4000,answers:3,answerText:1500,candidates:300}

// Context refs are opaque to callers. Keep ordinary IDs readable and use a
// reserved digest namespace for native IDs outside the citation alphabet.
async function sourceRef(projectId:string,kind:'saved_reply'|'article'|'answer',id:string){
 if(/^[A-Za-z0-9_-]{1,100}$/.test(id)&&!id.startsWith('sha256-'))return kind+':'+id
 return kind+':sha256-'+await hashToken(JSON.stringify([projectId,kind,id]))
}

/** Topic words for ranking only. Light plural folding keeps "invoices" with "invoice". */
export function topicTerms(text:string){
 const words=text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
 return new Set(words.filter(word=>word.length>=3&&!stopWords.has(word)).map(word=>word.length>4&&word.endsWith('s')&&!word.endsWith('ss')?word.slice(0,-1):word))
}
const overlap=(wanted:Set<string>,text:string)=>{let n=0;for(const term of topicTerms(text))if(wanted.has(term))n++;return n}
const clip=(text:string,max:number)=>text.length>max?text.slice(0,max)+'…':text
const iso=(at:number)=>new Date(at).toISOString()
const escapeRegExp=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')

/** Text that quotes a help article is stored as a reference to it. The specialist gets the words, under its sponsor's own article access. */
const inWords=async(env:Env,actor:Actor,text:string)=>referenceIds(text).length?renderKnowledgeFields(env,actor.projectId,text,memberReaders(actor.id)):text

/** Earlier tickets are the company's private record: the specialist gets the
 * team's words and the question they answered, never who asked. */
function scrubEarlier(text:string,person:{name:string|null;email:string|null}){
 // Contact details first, so a name inside an address cannot shield the rest of it.
 let out=text.replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu,'[redacted]')
 out=out.replace(/\+?\d[\d ().-]{6,}\d/g,match=>(match.match(/\d/g)?.length??0)>=9?'[redacted]':match)
 out=out.replace(/\b\d{6,}\b/g,'[redacted]')
 const names=[person.name,...(person.name??'').split(/\s+/),person.email,person.email?.split('@')[0]]
  .filter((value):value is string=>typeof value==='string'&&value.trim().length>=3)
  .sort((a,b)=>b.length-a.length)
 for(const name of names)out=out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name.trim())}(?![\\p{L}\\p{N}])`,'giu'),'[customer]')
 return redactRepositoryContent(out)
}

async function transcript(env:Env,actor:Actor,ticket:WaitingTicket){
 const rows=(await env.DB.prepare(`SELECT m.revision,m.actor_role,m.content,m.created_at,m.id=? waiting,${authorSql} author_json FROM (SELECT * FROM messages
  WHERE project_id=? AND conversation_id=? AND erased_at IS NULL AND actor_role<>'system' AND length(trim(content))>0
  ORDER BY revision DESC LIMIT ?) m ORDER BY revision`).bind(ticket.request_message_id,actor.projectId,ticket.id,limits.messages)
  .all<{actor_role:string;content:string;created_at:number;revision:number;waiting:number;author_json:string|null}>()).results
 return Promise.all(rows.map(async row=>({revision:row.revision,author:authorEvidence(row.author_json),waiting:!!row.waiting,from:row.actor_role==='contact'?'customer':'team',text:redactRepositoryContent(clip(await inWords(env,actor,row.content),limits.messageText)),at:iso(row.created_at)})))
}

async function savedReplies(env:Env,actor:Actor,wanted:Set<string>){
 const ranked:{score:number;id:string;title:string;content:string}[]=[]
 for(let page=1;;page++){
  const replies=await listMacros(env,actor,'',page,100)
  for(const reply of replies.data){
   if(reply.actions.reply_type==='note')continue
   const score=2*overlap(wanted,reply.title)+overlap(wanted,reply.content)
   if(score>0)ranked.push({score,id:reply.id,title:reply.title,content:String(reply.content)})
  }
  if(!replies.pagination.hasMore)break
 }
 return Promise.all(ranked.sort((a,b)=>b.score-a.score).slice(0,limits.savedReplies).map(async ({id,title,content})=>({
  ref:await sourceRef(actor.projectId,'saved_reply',id),title,content:redactRepositoryContent(await inWords(env,actor,content)),
 })))
}

async function articles(env:Env,actor:Actor,wanted:Set<string>){
 const access=await memberAccess(env.DB,actor.projectId,actor.id)
 if(!(access?.permissions.has('knowledge.read')||access?.permissions.has('knowledge.edit')))return []
 const rows=(await env.DB.prepare(`SELECT id,title,summary,content FROM knowledge_articles WHERE project_id=? AND status='published'
  AND EXISTS(SELECT 1 FROM json_each(?) term WHERE instr(lower(title||' '||summary||' '||content),term.value)>0)
  ORDER BY updated_at DESC LIMIT ?`).bind(actor.projectId,JSON.stringify([...wanted]),limits.candidates)
  .all<{id:string;title:string;summary:string;content:string}>()).results
 return Promise.all(rows.filter(row=>access.knowledgeArticleIds===null||access.knowledgeArticleIds.includes(row.id))
  .map(row=>({row,score:3*overlap(wanted,row.title)+2*overlap(wanted,row.summary)+overlap(wanted,row.content)}))
  .filter(item=>item.score>0).sort((a,b)=>b.score-a.score).slice(0,limits.articles)
  .map(async ({row})=>({ref:await sourceRef(actor.projectId,'article',row.id),title:row.title,summary:redactRepositoryContent(row.summary),content:redactRepositoryContent(clip(row.content,limits.articleText))})))
}

/** The team's best answers to what is asked in this conversation, best first. */
async function rankedAnswers(env:Env,actor:Actor,conversationId:string,wanted:Set<string>){
 // A team reply and the customer turn just before it, in another conversation
 // this sponsor may see. Erased, erasing, blocked or deleted customers, spam and
 // merged-away conversations never contribute.
 const rows=(await env.DB.prepare(`SELECT a.id,a.conversation_id,a.content AS answer,a.created_at,c.subject,ct.name,ct.email,
   (SELECT q.content FROM messages q WHERE q.project_id=a.project_id AND q.conversation_id=a.conversation_id
    AND q.actor_role='contact' AND q.erased_at IS NULL AND q.revision<a.revision ORDER BY q.revision DESC LIMIT 1) AS question
  FROM messages a
  JOIN conversations c ON c.id=a.conversation_id AND c.project_id=a.project_id
  JOIN contacts ct ON ct.id=c.contact_id AND ct.project_id=c.project_id
  WHERE a.project_id=? AND a.conversation_id<>? AND a.actor_role NOT IN ('contact','system','ai') AND a.erased_at IS NULL
  AND length(trim(a.content))>0 AND ${writableConversationSql('c')} AND ${livePortalContact('ct')}
  AND NOT EXISTS(SELECT 1 FROM move_in_conversations imported WHERE imported.conversation_id=c.id AND imported.project_id=c.project_id AND imported.source_state='spam')
  AND ${ticketScopeSql('?','c','c.group_id',false)}
  AND EXISTS(SELECT 1 FROM json_each(?) term WHERE instr(lower(c.subject||' '||a.content),term.value)>0)
  ORDER BY a.created_at DESC LIMIT ?`).bind(actor.projectId,conversationId,actor.id,JSON.stringify([...wanted]),limits.candidates)
  .all<{id:string;conversation_id:string;answer:string;created_at:number;subject:string|null;name:string|null;email:string|null;question:string|null}>()).results
 const best=new Map<string,{score:number;row:typeof rows[number]}>()
 for(const row of rows){
  if(!row.question?.trim())continue
  const asked=overlap(wanted,`${row.subject??''} ${row.question}`)
  const score=2*asked+overlap(wanted,row.answer)
  if(!asked||score<2)continue
  const key=`${row.subject}\u0000${row.question}`
  if((best.get(key)?.score??-1)<score)best.set(key,{score,row})
 }
 return [...best.values()].sort((a,b)=>b.score-a.score).map(({row})=>row)
}

/** The conversations in which the team answered what this customer asks, by id alone: no word of another customer. */
export async function answeredBefore(env:Env,actor:Actor,conversationId:string){
 const asked=await env.DB.prepare(`SELECT c.subject,m.content FROM conversations c JOIN messages m ON m.project_id=c.project_id AND m.conversation_id=c.id AND m.actor_role='contact' AND m.erased_at IS NULL
  WHERE c.project_id=? AND c.id=? ORDER BY m.revision DESC LIMIT 1`).bind(actor.projectId,conversationId).first<{subject:string|null;content:string}>()
 const found=asked?await rankedAnswers(env,actor,conversationId,topicTerms(`${asked.subject??''} ${asked.content}`)):[]
 return [...new Map(found.map(row=>[row.conversation_id,{id:row.conversation_id,answered_at:iso(row.created_at)}])).values()].slice(0,limits.answers)
}

async function earlierAnswers(env:Env,actor:Actor,conversationId:string,wanted:Set<string>){
 return Promise.all((await rankedAnswers(env,actor,conversationId,wanted)).slice(0,limits.answers).map(async row=>({
  // A chat's subject is often its first message; do not return it twice.
  ref:await sourceRef(actor.projectId,'answer',row.id),subject:row.subject===row.question?'':scrubEarlier(await inWords(env,actor,row.subject??''),row),question:scrubEarlier(clip(await inWords(env,actor,row.question!),limits.answerText),row),
  answer:scrubEarlier(clip(await inWords(env,actor,row.answer),limits.answerText),row),answered_at:iso(row.created_at),
 })))
}

/** What a specialist needs to answer one waiting customer turn in the company's own words.
 * `earlier` false leaves other customers' answers unselected: a caller whose result
 * is retained where their erasure cannot reach (an approved read) must not carry them. */
export async function specialistContext(env:Env,actor:Actor,ticket:WaitingTicket,{earlier}:{earlier:boolean}){
 const [project,conversation]=await Promise.all([
  env.DB.prepare('SELECT name FROM projects WHERE id=?').bind(actor.projectId).first<{name:string}>(),
  env.DB.prepare(`SELECT c.subject,${originalRequesterSql} requester_json FROM conversations c WHERE c.project_id=? AND c.id=?`).bind(actor.projectId,ticket.id).first<{subject:string|null;requester_json:string|null}>(),
 ])
 const wanted=topicTerms(`${conversation?.subject??''} ${ticket.content}`)
 const [subject,question,messages,replies,pages,answers]=await Promise.all([
  inWords(env,actor,conversation?.subject??''),inWords(env,actor,ticket.content),
  transcript(env,actor,ticket),savedReplies(env,actor,wanted),articles(env,actor,wanted),earlier?earlierAnswers(env,actor,ticket.id,wanted):[],
 ])
 return {
  company:{name:project?.name??''},
  conversation:{original_requester:authorEvidence(conversation?.requester_json),subject:redactRepositoryContent(subject),messages,question:redactRepositoryContent(clip(question,limits.messageText))},
  knowledge:{saved_replies:replies,articles:pages,earlier_answers:answers},
 }
}
