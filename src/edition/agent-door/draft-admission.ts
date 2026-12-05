import type {SqlGuard} from '../../platform/integration-authority'

// Base reads a resource to classify its projection, then reads again after
// admitting it. A write always needs an existing decision. Once a decision
// exists, both paths require its exact current document and revision.
export function draftAdmission(member:SqlGuard,grant:SqlGuard,operationId:string,mode:'observe'|'execute'):SqlGuard{
 const policy=`SELECT 1 FROM agent_door_state s LEFT JOIN agent_door_audit a ON a.id=?
  WHERE s.id=1 AND (${mode==='observe'?'a.id IS NULL OR ':''}(
   json_extract(a.row,'$.revision')=coalesce(json_extract(s.envelope,'$.revision'),s.local_revision)
   AND json_extract(a.evidence,'$.document')=coalesce(json_extract(s.envelope,'$.document'),json(s.local_document))))`
 return {sql:`WITH member_access AS MATERIALIZED (${member.sql}),job_access AS MATERIALIZED (${grant.sql}),
  admitted_policy AS MATERIALIZED (${policy}) SELECT 1 FROM member_access,job_access,admitted_policy`,
  params:[...member.params,...grant.params,operationId]}
}
