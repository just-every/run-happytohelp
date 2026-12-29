import type {Env} from '../../platform/env'
import {ToolRefusal,type AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {articleDigest,publicationTarget,PUBLISH} from './editorial-access'
import {compareDraft,WITHDRAWN_ARTICLE} from './publication-requests'
import {actorFor} from './read'

/** Compare beside the original, reviewed summary. Never replace its words
 * or hash, and never show the current draft to a reader of the request. */
export async function withPublicationView(env:Env,options:AgentDoorOptions,request:Request,row:ApprovalRecord|null,response:Response){
 if(!row||!response.ok||request.method!=='GET')return response
 const saved:SavedApproval=JSON.parse(row.saved)
 if(saved.tool!==PUBLISH||'tombstone' in saved||saved.result.approval?.id!==row.id)return response
 const {args}=saved,requested_revision=Number(args.source_revision)
 if(!Number.isSafeInteger(requested_revision)||typeof args.id!=='string')return response
 const person=await options.people.session(request)
 if(!person?.active)return response
 let article
 try{
  const actor=await actorFor(env,{person,scopes:[]},'knowledge.read')
  if(args.article_project!==undefined&&args.article_project!==actor.projectId)return response
  article=await publicationTarget(env,actor,args.id)
 }catch(error){
  // Permission to review a request does not grant access to the current article.
  if(error instanceof ToolRefusal)return response
  throw error
 }
 const comparison=compareDraft(article,await articleDigest(article),requested_revision,args.article_version,args.words_sha256)
 const publication={requested_revision,current_revision:article.source_revision,current_status:article.status,...comparison}
 if(!response.headers.get('content-type')?.startsWith('text/html')){
  const body=await response.json() as {approval?:{id:string;summary_sha256:string}}
  if(body.approval?.id===row.id&&body.approval.summary_sha256===saved.summary_sha256)Object.assign(body.approval,{publication})
  return Response.json(body,response)
 }
 const page=await response.text()
 const withdrawn=page.includes(`data-approval-code="${WITHDRAWN_ARTICLE}"`)
 const state=article.status==='draft'?'draft':'published page'
 const words=comparison.same_text===null?'The saved text cannot be compared.':comparison.same_text?'The text is unchanged.':'The text has changed.'
 const warning=withdrawn?'The author withdrew this request. It cannot publish anything.':
  !comparison.current_draft&&page.includes('data-approval-state="pending"')?'This request cannot publish the current version.':''
 const note=`<p data-publication-revision="${requested_revision}">This request shows revision ${requested_revision}. The current ${state} is revision ${article.source_revision}. ${words}${warning?' <strong>'+warning+'</strong>':''}</p>`
 const shown=withdrawn?page.replace('<strong>Expired</strong>','<strong>Withdrawn by the author</strong>'):page
 return new Response(shown.replace('<div data-approval-summary',found=>note+found),response)
}
