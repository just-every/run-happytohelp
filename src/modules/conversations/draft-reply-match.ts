import type {Actor,Env} from '../../platform/env'
import {listMacros} from '../macros/store'
import {redactRepositoryContent} from '../integrations/repository'

const commonWords=new Set('a an and are as at be by can do does for from help how i in is it me my of on or our please reply saved support the to with you your'.split(' '))

function terms(text:string){
 const words=text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
 return new Set(words.filter(word=>!commonWords.has(word)))
}

interface ReplySource {id:string;version:number;title:string;topics:Set<string>;brands:string[]}

// A standalone self-service instruction can be used without asserting that a
// teammate checked an account, issued a refund, sent a file, or ran a macro.
export function standaloneReply(content:string){
 if(!content.trim()||/[{}⟦⟧<>]|\[[^\[\]\r\n]{1,200}\](?!\(https?:)/u.test(content)||redactRepositoryContent(content)!==content)return false
 // A reusable policy or instruction may start with a greeting or explanation.
 // Exclude claims about work, delivery or account state that need case verification.
 const caseOutcome=/\b(?:refund|payment|charge|order|subscription|account|request|ticket)\s+(?:(?:is|was|has been|will be)\s+)?(?:now\s+)?(?:complete[d]?|issued|processed|approved|cancelled|canceled|closed|activated|refunded|resolved)\b/i
 if(caseOutcome.test(content))return false
 return !/\b(?:I|we|our team)(?:['’](?:ll|ve)|\s+(?:will|have|already|just|sent|issued|processed|approved|cancelled|canceled|refunded|updated|escalated|checked|confirmed|applied|fixed|resolved))\b|\b(?:you(?:['’]ll| will) receive|(?:has|have) been|guarantee\w*|promise\w*)\b/i.test(content)
}

export async function draftReplySources(env:Env,actor:Actor){
 const sources:ReplySource[]=[]
 for(let page=1;;page++){
  const replies=await listMacros(env,actor,'',page,100)
  for(const reply of replies.data){
   if(Object.keys(reply.actions).some(key=>key!=='reply_type')||reply.actions.reply_type==='note'||!standaloneReply(reply.content))continue
   const topics=terms(reply.title)
   if(topics.size>=2)sources.push({id:reply.id,version:reply.version,title:reply.title,topics,brands:reply.scope.brands})
  }
  if(!replies.pagination.hasMore)return sources
 }
}

export function actionableRequest(message:string){
 if(/\b(never ?mind|no longer|already (fixed|resolved)|figured it out|ignore (this|my)|do not need|don['’]t need)\b/i.test(message))return false
 return /[?？]|\b(how|where|please|need|cannot|unable|help|fail\w*|stuck|missing|error|trouble)\b|can['’]t|doesn['’]t work/i.test(message)
}

export function matchDraftReply(message:string,brand:string,sources:ReplySource[]){
 const words=terms(message)
 let best:ReplySource|null=null,score=0,ambiguous=false
 for(const source of sources){
  if(source.brands.length&&!source.brands.includes(brand))continue
  if(source.topics.size<score||![...source.topics].every(term=>words.has(term)))continue
  if(source.topics.size===score){ambiguous=true;continue}
  best=source
  score=source.topics.size
  ambiguous=false
 }
 return ambiguous?null:best
}
