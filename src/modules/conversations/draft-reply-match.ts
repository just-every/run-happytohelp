import type {Actor,Env} from '../../platform/env'
import {listMacros} from '../macros/store'
import {redactRepositoryContent} from '../integrations/repository'

const commonWords=new Set('a an and are as at be by can do does for from help how i in is it me my of on or our please reply saved support the to with you your'.split(' '))

function terms(text:string){
 const words=text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
 return new Set(words.filter(word=>!commonWords.has(word)))
}

interface ReplySource {id:string;version:number;topics:Set<string>;brands:string[]}

// A standalone self-service instruction can be used without asserting that a
// teammate checked an account, issued a refund, sent a file, or ran a macro.
function selfServiceReply(content:string){
 if(!content.trim()||/[{}⟦⟧]|<[^>]+>|\[[^\]]+\]/u.test(content)||redactRepositoryContent(content)!==content)return false
 if(/\b(?:I|we|guarantee\w*|promise\w*)\b|\b(?:you(?:['’]ll| will)|has been|have been)\b/i.test(content))return false
 return /^(?:open|select|choose|click|tap|visit|go to|navigate to|sign in|log in|enter|use|follow|check|download|upload|turn on|turn off|look for|you can)\b/i.test(content.trim())
}

export async function draftReplySources(env:Env,actor:Actor){
 const sources:ReplySource[]=[]
 for(let page=1;;page++){
  const replies=await listMacros(env,actor,'',page,100)
  for(const reply of replies.data){
   if(Object.keys(reply.actions).some(key=>key!=='reply_type')||reply.actions.reply_type==='note'||!selfServiceReply(reply.content))continue
   const topics=terms(reply.title)
   if(topics.size>=2)sources.push({id:reply.id,version:reply.version,topics,brands:reply.scope.brands})
  }
  if(!replies.pagination.hasMore)return sources
 }
}

export function matchDraftReply(message:string,brand:string,sources:ReplySource[]){
 if(!/\?|\b(how|where|please|need|cannot|unable|help)\b|can['’]t/i.test(message))return null
 if(/\b(never ?mind|no longer|already (fixed|resolved)|figured it out|ignore (this|my)|do not need|don['’]t need)\b/i.test(message))return null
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
