import type {Actor,Env} from '../../platform/env'
import type {SqlGuard} from '../../platform/integration-authority'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import type {ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {articleDigest,ownPublication,PUBLISH,type Article} from './editorial-access'
import {afterId,idPage,nextCursor,pageSize} from './id-page'

// The door keeps the original request and marks. An author ending it is a
// separate operation, never an answer on behalf of a reviewer.
export const WITHDRAWN_ARTICLE='withdrawn_by_agent'
export const withdrawnArticleNext='You withdrew this publication request. Its draft was not published. Read the current article before proposing any new work.'

// Earlier requests bound the project in the public path in the signed summary.
// Article ids are immutable across projects and retired on deletion.
function forArticle(project:string,id:string):SqlGuard{
 return {sql:`json_extract(saved,'$.tool')=? AND json_extract(saved,'$.tombstone') IS NULL
  AND json_extract(saved,'$.args.id')=? AND json_extract(saved,'$.summary.nativeTarget.kind')='article'
  AND json_extract(saved,'$.summary.nativeTarget.id')=? AND json_extract(saved,'$.result.approval.id')=id
  AND json_extract(saved,'$.result.decision.id')=json_extract(saved,'$.decision_id')
  AND (json_extract(saved,'$.args.article_project')=? OR json_type(saved,'$.args.article_project') IS NULL
   AND EXISTS(SELECT 1 FROM json_each(saved,'$.summary.items') WHERE instr(value,?)=1))`,
 params:[PUBLISH,id,id,project,'Public help article at /help/'+project+'/']}
}
function ownRequests(actor:Actor,ctx:ToolContext,id:string):SqlGuard{
 const article=forArticle(actor.projectId,id)
 return {sql:article.sql+` AND json_extract(saved,'$.principal.agent.id')=? AND json_extract(saved,'$.principal.person.id')=?`,
  params:[...article.params,ctx.agent.id,actor.id]}
}

/** A fresh key cannot carry out a pending request or retry a refusal by
 * re-saving identical words. A different draft is independent. */
export function publicationConflict(project:string,id:string,revision:number,words:string):SqlGuard{
 const scope=forArticle(project,id)
 return {sql:`SELECT state FROM agent_door_approvals WHERE state IN ('pending','executing','rejected') AND ${scope.sql}
  AND (json_extract(saved,'$.args.source_revision')=? OR json_extract(saved,'$.args.words_sha256')=?)
  UNION ALL SELECT r.state FROM agent_door_reviews r JOIN h2h_agent_operations op
   ON json_extract(op.result_json,'$.decision_id')=json_extract(r.saved,'$.decision_id')
   WHERE r.state='flagged' AND op.project_id=? AND op.tool=? AND op.target_type='article'
   AND op.target_id=? AND json_extract(op.result_json,'$.words_sha256')=?`,
  params:[...scope.params,revision,words,project,PUBLISH,id,words]}
}

export async function checkPublication(env:Env,project:string,id:string,revision:number,words:string){
 const check=publicationConflict(project,id,revision,words)
 const conflict=await env.DB.prepare(check.sql).bind(...check.params).first<string>('state')
 if(conflict)throw new ToolRefusal(conflict==='rejected'||conflict==='flagged'?'approval_rejected':'publication_pending',undefined,
  {reason:'This version or its text already has a pending or adverse decision. Check publication_requests in happytohelp.articles.read. Do not retry under another key.'})
}

/** The stored answer to the exact withdrawn call precedes the normal
 * stale-revision refusal. Other calls still need their own current draft. */
export async function withdrawnCall(env:Env,actor:Actor,ctx:ToolContext,id:string){
 const scope=ownRequests(actor,ctx,id)
 return ctx.idempotencyKey&&await env.DB.prepare(`SELECT 1 FROM agent_door_approvals WHERE ${scope.sql}
  AND state='expired' AND json_extract(result,'$.code')=? AND json_extract(saved,'$.key')=?`)
  .bind(...scope.params,WITHDRAWN_ARTICLE,ctx.idempotencyKey).first()
}

interface RequestInfo {
 id:string;state:string;code:string|null;untouched:number;expires_at:string
 source_revision:number;article_version:string|null;words_sha256:string|null
}
const fields=`id,state,json_extract(result,'$.code') code,json_extract(saved,'$.expires_at') expires_at,
 (result IS NULL AND json_array_length(approvals)=0 AND json_type(saved,'$.returned') IS NULL) untouched,
 json_extract(saved,'$.args.source_revision') source_revision,json_extract(saved,'$.args.article_version') article_version,
 json_extract(saved,'$.args.words_sha256') words_sha256`

export function compareDraft(article:Article,words:string,revision:number,version:unknown,digest:unknown){
 const same_text=typeof digest==='string'?digest===words:null
 const current_draft=article.status==='draft'&&revision===article.source_revision&&(!version||version===article.publication_version)&&same_text!==false
 return {same_text,current_draft}
}

function requestStatus(row:RequestInfo,article:Article,words:string,now:number){
 const {same_text,current_draft}=compareDraft(article,words,row.source_revision,row.article_version,row.words_sha256)
 const state=row.code===WITHDRAWN_ARTICLE?'withdrawn':row.state==='pending'&&Date.parse(row.expires_at)<=now?'expired':row.state
 const withdrawable=state==='pending'&&!!row.untouched&&Date.parse(row.expires_at)>now&&!current_draft
 return {approval_id:row.id,state,source_revision:row.source_revision,expires_at:row.expires_at,same_text,current_draft,withdrawable}
}

export const publicationFields={
 publication_operation:{type:['string','null'],description:'The operation for your unchanged publication, if any. The current grant and policy still decide whether you can take it down.'},
 publication_requests:{type:'array',maxItems:pageSize,description:'Your publication requests for this article. Compare source_revision with the article. same_text compares the saved slug, title, summary and body and is null when the old request cannot prove them. current_draft also checks the version and draft status. Only a stale, unanswered request can be withdrawn.',
  items:{type:'object',properties:{approval_id:{type:'string'},state:{type:'string'},source_revision:{type:'integer'},expires_at:{type:'string'},same_text:{type:['boolean','null']},current_draft:{type:'boolean'},withdrawable:{type:'boolean'}}}},
 next_cursor:nextCursor,
}

/** Only a publishing agent sees its own requests. No old text, reviewer
 * identities, admission keys or private decision evidence leave the door. */
export async function publicationInfo(env:Env,actor:Actor,ctx:ToolContext,article:Article,cursor?:string){
 if(!ctx.consent||ctx.clientId?.startsWith('edition:')||!ctx.scopes.includes(PUBLISH))return {}
 const search=JSON.stringify([PUBLISH,actor.projectId,actor.id,ctx.agent.id,article.id])
 const scope=ownRequests(actor,ctx,article.id),words=await articleDigest(article)
 const rows=await env.DB.prepare(`SELECT ${fields} FROM agent_door_approvals WHERE id>? AND ${scope.sql} ORDER BY id LIMIT ?`)
  .bind(await afterId(search,cursor),...scope.params,pageSize+1).all<RequestInfo>()
 const {page,next_cursor}=await idPage(search,rows.results)
 const own=ownPublication(actor,ctx,article,words)
 const publication_operation=article.status==='published'?await env.DB.prepare(own.sql).bind(...own.params).first<string>('id'):null
 return {publication_operation,publication_requests:page.map(row=>requestStatus(row,article,words,ctx.now())),next_cursor}
}

export async function staleRequest(env:Env,actor:Actor,ctx:ToolContext,article:Article,id:string){
 const scope=ownRequests(actor,ctx,article.id)
 const row=await env.DB.prepare(`SELECT ${fields},saved,version FROM agent_door_approvals WHERE id=? AND ${scope.sql}`)
  .bind(id,...scope.params).first<RequestInfo&Pick<ApprovalRecord,'saved'|'version'>>()
 if(!row)throw new ToolRefusal('not_found')
 const status=requestStatus(row,article,await articleDigest(article),ctx.now())
 if(!status.withdrawable)throw new ToolRefusal(status.state==='pending'&&status.current_draft?'current_draft':'already_answered',undefined,
  {reason:'Only your obsolete, unanswered publication request can be withdrawn. Check publication_requests in happytohelp.articles.read.'})
 return {row,saved:JSON.parse(row.saved) as SavedApproval}
}
