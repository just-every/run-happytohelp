import type {standingYes} from '../../vendor/agent-base/modules/agent-door/standing'
import {ARTICLE,WORKFLOW_NOTICE} from './customer-kinds'

// Bind the saved first ask to the owner's mark, its completed receipt and
// the operation committed with the article. Replay keys expire and the
// article can subsequently be edited, unpublished or deleted. Older native
// operations stored {}. New ones also identify the decision and revision.
// Group predicates to stay within D1's expression depth when nested.
const confirmed=`EXISTS (
 SELECT 1 FROM agent_door_approvals a
 JOIN h2h_agent_operations o ON o.id=json_extract(a.result,'$.result.operation')
 WHERE (a.id=s.granted_by_approval AND a.state='executed'
 AND json_extract(a.saved,'$.standing.surface')=s.surface
 AND json_extract(a.saved,'$.standing.rule')=s.rule
 AND json_extract(a.saved,'$.standing.classes')=s.classes
 AND json_extract(a.saved,'$.standing.owner') IN ('',s.owner))
 AND (json_extract(a.saved,'$.tombstone') IS NULL AND json_extract(a.result,'$.code') IS NULL
 AND json_extract(a.saved,'$.approvers')=json_array(json_extract(a.approvals,'$[0].ref'))
 AND json_extract(a.saved,'$.result.decision.id')=json_extract(a.saved,'$.decision_id')
 AND json_extract(a.saved,'$.summary.nativeTarget.kind')='article'
 AND json_extract(a.saved,'$.result.approval.id')=a.id)
 AND (json_extract(a.saved,'$.summary.nativeTarget.id')=o.target_id
 AND json_extract(a.saved,'$.args.id')=o.target_id
 AND json_type(a.saved,'$.args.source_revision')='integer' AND json_extract(a.saved,'$.args.source_revision')>0
 AND json_extract(a.saved,'$.tool')=o.tool AND o.tool='happytohelp.articles.publish'
 AND o.target_type='article' AND o.agent_id=json_extract(a.saved,'$.principal.agent.id')
 AND o.sponsor_id=json_extract(a.saved,'$.principal.person.id'))
 AND (json_array_length(o.approvers_json)=1 AND json_extract(o.approvers_json,'$[0].id')=s.native_owner
 AND (o.result_json='{}' OR (json_extract(o.result_json,'$.decision_id')=json_extract(a.saved,'$.decision_id')
  AND json_extract(o.result_json,'$.source_revision')=CAST(json_extract(a.saved,'$.args.source_revision') AS TEXT)))
 AND json_array_length(a.approvals)=1 AND json_extract(a.approvals,'$[0].person')=s.native_owner
 AND json_extract(a.approvals,'$[0].ref') IN ('role:owner','person:'||s.owner))
 AND (json_extract(a.result,'$.decision.id')=json_extract(a.saved,'$.decision_id')
 AND json_type(a.result,'$.decision.revision')='integer'
 AND json_extract(a.result,'$.receipt.id') IS NOT NULL
 AND json_extract(a.result,'$.outcome')='done'
 AND json_extract(a.result,'$.receipt.approval_id')=a.id
 AND json_extract(a.result,'$.receipt.decision_id')=json_extract(a.saved,'$.decision_id')
 AND json_extract(a.result,'$.receipt.approved_by')=json_array(s.native_owner)
 AND json_extract(a.result,'$.result.article.status')='published'
 AND json_extract(a.result,'$.result.article.id')=o.target_id))`

// All consumers (MCP admission, owner pages and signed readback) see the
// same grants. A legacy proposal with no proof isn't an active grant. Reads
// never rewrite history. Verify the same evidence inside a standing write.
const eligible=`s.surface<>'${ARTICLE}' OR ${confirmed}`
export const confirmedPublication=`EXISTS(SELECT 1 FROM agent_door_standing_approvals s
 WHERE s.id=? AND s.surface='${ARTICLE}' AND s.revoked_at IS NULL AND ${confirmed})`

// Preserve the native owner's history, including older attempts which never
// earned authority. Annotate only rows the authenticated door has returned.
interface Entry {id:string; surface:string; in_force:boolean; code?:string}
export async function publicationHistory(db:D1Database,response:Response){
 const body=await response.clone().json<{standing:Entry|Entry[]}>()
 const articles=(Array.isArray(body.standing)?body.standing:[body.standing]).filter(row=>row.surface===ARTICLE)
 if(!articles.length)return response
 const {results}=await db.prepare(`SELECT s.id FROM agent_door_standing_approvals s
  WHERE s.id IN (SELECT value FROM json_each(?)) AND s.surface=? AND NOT ${confirmed}`)
  .bind(JSON.stringify(articles.map(row=>row.id)),ARTICLE).all<{id:string}>()
 if(!results.length)return response
 for(const entry of articles)if(results.some(row=>row.id===entry.id)){
  entry.in_force=false
  entry.code='publication_unconfirmed'
 }
 return Response.json(body,{headers:{'Cache-Control':'no-store'}})
}

// A first workflow yes may cover future changes only when the requested
// change actually committed with its own audience. Never replace an earlier
// standing decision or derive one from pre-upgrade wording.
const changedWithAudience=`(a.state='executed' AND json_extract(a.saved,'$.standing.surface')=s.surface
 AND json_extract(a.result,'$.outcome')='done' AND json_extract(a.result,'$.receipt.approval_id')=a.id
 AND json_extract(a.result,'$.receipt.decision_id')=json_extract(a.saved,'$.decision_id')
 AND json_extract(a.result,'$.receipt.approved_by')=json_array(s.native_owner)
 AND EXISTS(SELECT 1 FROM h2h_agent_operations op WHERE op.id=json_extract(a.result,'$.result.operation')
  AND op.tool=json_extract(a.saved,'$.tool') AND op.target_type='conversation'
  AND op.target_id=json_extract(a.saved,'$.args.id') AND json_array_length(op.result_json,'$.notice_proofs')>0))`

type Proposal={surface:string;id:string;business:string;installation:string;owner:string;native:string;rule:string;classes:string;approval:string;version:number;saved:string}
type Snapshot={seq:number;generation:number}
// Standing rows are immutable except for take-back. Counting even revoked
// rows detects a competing grant that came AND went during this execution.
const generation=`(SELECT count(*) FROM agent_door_standing_approvals WHERE business=? AND installation=? AND surface=?)`

// changes()=1: it follows the write of the outcome, and counts only where that
// run ended the request itself. One that comes back after somebody else looked
// up how it ended grants nothing: the owner was told that nothing stands.
function completion(db:D1Database,p:Proposal,snapshot:Snapshot){
 const scope=[p.business,p.installation,p.surface]
 return db.prepare(`INSERT INTO agent_door_standing_approvals
   (id,business,installation,owner,native_owner,surface,rule,classes,granted_at,granted_by_approval)
   SELECT s.id,s.business,s.installation,s.owner,s.native_owner,s.surface,s.rule,s.classes,?,s.granted_by_approval
   FROM (SELECT ? id,? business,? installation,? owner,? native_owner,? surface,? rule,? classes,? granted_by_approval) s
   JOIN agent_door_approvals a ON a.id=s.granted_by_approval AND a.version=? AND a.saved=?
   JOIN agent_door_state d ON d.id=1 AND d.local_paused=0
   JOIN bs_settings b ON b.singleton=1 AND b.stopped=0 AND b.owner_id=s.owner
   JOIN h2h_business_project link ON link.singleton=1 AND link.owner_user_id=s.native_owner
   JOIN memberships m ON m.project_id=link.project_id AND m.user_id=s.native_owner AND m.role='owner'
   WHERE changes()=1 AND julianday(json_extract(a.saved,'$.expires_at'))>julianday('now')
    AND json_extract(d.envelope,'$.business')=s.business AND json_extract(d.envelope,'$.sub')=s.installation
    AND json_extract(d.envelope,'$.seq')>=? AND json_extract(d.envelope,'$.paused')=0
    AND json_extract(d.envelope,'$.revision')=json_extract(a.result,'$.decision.revision')
    AND json_extract(d.envelope,'$.exp')>unixepoch()
    AND EXISTS(SELECT 1 FROM h2h_agent_operations op WHERE op.id=json_extract(a.result,'$.result.operation')
     AND op.project_id=link.project_id AND json_extract(op.result_json,'$.decision_id')=json_extract(a.saved,'$.decision_id'))
    AND EXISTS(SELECT 1 FROM agent_door_agents ag WHERE ag.id=json_extract(a.saved,'$.principal.agent.id')
     AND ag.sponsor=json_extract(a.saved,'$.principal.person.id') AND ag.revoked=0)
    AND EXISTS(SELECT 1 FROM agent_door_calls c
      WHERE c.agent=json_extract(a.saved,'$.principal.agent.id') AND c.key=json_extract(a.saved,'$.claimKey')
      AND c.decision_id=json_extract(a.saved,'$.decision_id') AND c.digest=json_extract(a.saved,'$.digest')
      AND c.state='done' AND c.outcome=a.result)
    AND ${generation}=? AND ${p.surface===WORKFLOW_NOTICE?changedWithAudience:confirmed}
    AND NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals WHERE granted_by_approval=s.granted_by_approval)
    AND NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals WHERE business=s.business AND installation=s.installation
     AND surface=s.surface AND revoked_at IS NULL)`)
   .bind(new Date().toISOString(),p.id,p.business,p.installation,p.owner,p.native,p.surface,p.rule,p.classes,p.approval,
    p.version,p.saved,snapshot.seq,...scope,snapshot.generation)
}

// Only the winning owner mark can offer a grant. Snapshot even revoked
// generations so a competing yes followed by take-back wins permanently.
export async function markForReceipt(db:D1Database,mark:D1PreparedStatement,standing:Awaited<ReturnType<typeof standingYes>>,
 native:string,row:{id:string;version:number;saved:string}){
 if(!standing)return (await mark.run()).meta.changes?db:null
 const {kind,business,installation}=standing
 const surface=kind.surface,notice=surface===WORKFLOW_NOTICE
 const scope=[business,installation,surface]
 const [changed,observed]=await db.batch<Snapshot>([mark,db.prepare(`SELECT json_extract(envelope,'$.seq') seq,
  ${generation} generation FROM agent_door_state WHERE changes()=1 AND id=1 AND local_paused=0 AND json_extract(envelope,'$.paused')=0
  AND NOT EXISTS(SELECT 1 FROM agent_door_standing_approvals s WHERE business=? AND installation=? AND surface=?
   AND revoked_at IS NULL AND ${notice?'1':confirmed})`).bind(...scope,...scope),
  ...notice?[]:[
  db.prepare(`UPDATE agent_door_standing_approvals AS s SET revoked_at=?,revoked_by='system:publication-unconfirmed'
   WHERE changes()=1 AND business=? AND installation=? AND surface=? AND revoked_at IS NULL AND NOT ${confirmed}`)
   .bind(new Date().toISOString(),...scope)]])
 if(!changed!.meta.changes)return null
 const snapshot=observed!.results[0]
 if(!snapshot)return db
 const proposal={surface,id:crypto.randomUUID(),business,installation,native,owner:kind.owner,rule:kind.rule,
  classes:JSON.stringify(kind.classes),approval:row.id,version:row.version+1,saved:row.saved}
 // Base has no receipt-commit hook. Extend only this executeApproval's
 // transactions. The admission batch sees 'executing' and cannot grant.
 // The receipt and claim must both be durable in the completing batch.
 // Never reconsider the decision during subsequent audit/event writes.
 let finished=false
 async function batch(statements:D1PreparedStatement[]){
  if(finished)return db.batch(statements)
  // After a lost answer no later write may stand in for the outcome.
  finished=true
  const result=await db.batch([...statements,completion(db,proposal,snapshot),
   db.prepare("SELECT 1 FROM agent_door_approvals WHERE id=? AND state='executing'").bind(row.id)])
  finished=!result.at(-1)!.results.length
  return result.slice(0,statements.length)
 }
 return {prepare:db.prepare.bind(db),batch} as D1Database
}

// Base reads standing directly for MCP admission, signed readback and
// owner pages. Scope the filter to table reads. Native writes independently
// check the proof in their commit, including on catalogue 2.
export function publicationReads(db:D1Database):D1Database{
 const lookup=/FROM agent_door_standing_approvals\s+WHERE/i
 function prepare(sql:string){
  return db.prepare(sql.startsWith('SELECT ')?sql.replace(lookup,
   `FROM agent_door_standing_approvals s WHERE (${eligible}) AND`):sql)
 }
 return {prepare,batch:db.batch.bind(db)} as D1Database
}
