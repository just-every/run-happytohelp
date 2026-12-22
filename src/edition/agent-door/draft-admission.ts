import type {SqlGuard} from '../../platform/integration-authority'
import type {EffectFence} from '../../vendor/agent-base/modules/agent-door/effect-types'

// A job retains its predecessor document only when Base admitted that installer
// grant against this head. Ordinary decisions keep the exact current document.
export function draftAdmission(member:SqlGuard,grant:SqlGuard&{grantId:string},operationId:string,mode:'observe'|'execute',fence?:EffectFence):SqlGuard{
 const predecessor=`json_extract(a.evidence,'$.effect.installerGrantId')=?
   AND json_extract(a.row,'$.client_id')='installer-grant:'||json_extract(a.evidence,'$.effect.installerGrantId')
   AND json_extract(a.evidence,'$.effect.seq')=json_extract(s.envelope,'$.seq')
   AND json_extract(a.evidence,'$.effect.policyDigest')=json_extract(s.envelope,'$.effect_adoption.document_sha256')
   AND json_extract(a.evidence,'$.effect.grant.policyDigest')=json_extract(s.envelope,'$.effect_adoption.predecessor.document_sha256')
   AND json_extract(a.evidence,'$.document')=json_extract(s.envelope,'$.effect_adoption.predecessor.document')`
 // An approved call keeps its operation and adds the audit of the policy it was decided under again: the latest is this run's.
 const decision=`SELECT run.id FROM agent_door_audit asked JOIN agent_door_audit run ON run.agent=asked.agent
  WHERE asked.id=? AND json_extract(run.row,'$.operation_id')=asked.id AND json_extract(run.row,'$.outcome')<>'replayed'
  ORDER BY run.sequence DESC LIMIT 1`
 const admitted=`SELECT 1 FROM agent_door_state s LEFT JOIN agent_door_audit a ON a.id=(${decision})
  WHERE s.id=1 AND (${mode==='observe'?'a.id IS NULL OR ':''}(
   json_extract(a.row,'$.revision')=coalesce(json_extract(s.envelope,'$.revision'),s.local_revision)
   AND (json_extract(a.evidence,'$.document')=coalesce(json_extract(s.envelope,'$.document'),json(s.local_document))
        OR (${predecessor}))))`
 const guards=[member,grant,{sql:admitted,params:[operationId,grant.grantId]}]
 if(fence){
  // The receiver and native candidate each have many parameters. Keep the
  // combined native INSERT below D1's bind limit using a single JSON binding.
  let index=0
  const predicate=fence.sql.replace(/'(?:''|[^'])*'|\?/g,token=>token==='?'?`json_extract(job_effect.params,'$[${index++}]')`:token)
  if(index!==fence.values.length)throw Error('invalid_draft_effect_fence')
  guards.push({sql:`SELECT 1 FROM (SELECT ? AS params) job_effect WHERE ${predicate}`,params:[JSON.stringify(fence.values)]})
 }
 const clauses=guards.map(({sql},i)=>`g${i} AS MATERIALIZED (${sql})`)
 return {sql:`WITH ${clauses.join(',')} SELECT 1 FROM ${guards.map((_,i)=>'g'+i).join(',')}`,params:guards.flatMap(guard=>guard.params)}
}
