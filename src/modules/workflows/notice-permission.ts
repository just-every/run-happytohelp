// A first yes used to create the standing row before the ticket change.
// Keep that row for its giver. Only a completed change can authorize a
// different request. Its delivery may independently have stopped.
// The standing row is s, including when proposed in the receipt batch.
// Use row comparisons to keep the nested delivery claim within D1 depth.
export const noticeReceiptJoin=`JOIN agent_door_approvals a
 ON (a.id,a.state,json_extract(a.saved,'$.standing.surface'),json_extract(a.saved,'$.standing.rule'),
     json_extract(a.saved,'$.standing.classes'),json_array_length(a.approvals),json_extract(a.approvals,'$[0].person'))
  = (s.granted_by_approval,'executed',s.surface,s.rule,s.classes,1,s.native_owner)
 AND json_extract(a.saved,'$.standing.owner') IN ('',s.owner)
 JOIN h2h_agent_operations o
 ON (o.id,o.target_type,o.target_id,o.tool,o.agent_id,o.sponsor_id,json_extract(o.result_json,'$.decision_id'))
  = (json_extract(a.result,'$.result.operation'),'conversation',json_extract(a.saved,'$.args.id'),json_extract(a.saved,'$.tool'),
     json_extract(a.saved,'$.principal.agent.id'),json_extract(a.saved,'$.principal.person.id'),json_extract(a.saved,'$.decision_id'))
 AND (json_extract(a.result,'$.outcome'),json_extract(a.result,'$.receipt.approval_id'),
      json_extract(a.result,'$.receipt.decision_id'),json_extract(a.result,'$.receipt.approved_by'))
  = ('done',a.id,json_extract(a.saved,'$.decision_id'),json_array(s.native_owner))
 AND json_extract(a.result,'$.receipt.id') IS NOT NULL`

// Older completed changes can prove permission for future requests, never
// recipients for a queued notice. Every new first change must prove both.
export const noticePermissionSql=`EXISTS(SELECT 1 FROM (SELECT 1) ${noticeReceiptJoin})`
export const firstNoticeSql=`EXISTS(SELECT 1 FROM (SELECT 1) ${noticeReceiptJoin}
 WHERE json_array_length(o.result_json,'$.notice_proofs')>0)`
