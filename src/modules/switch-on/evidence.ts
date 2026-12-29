// verdict_why already stores the service judgment and its reason together. Keep the first
// proposal in the same row, under the same ticket access, export and erasure rules.
// Older reasons are plain text or {better,why}. Never promote an old rewrite to a first try.
export const evidence=(row:string)=>`CASE WHEN json_valid(${row}.verdict_why) THEN
 CASE WHEN json_type(${row}.verdict_why,'$.better')='text' OR json_extract(${row}.verdict_why,'$.format')='switch-on/1'
 THEN ${row}.verdict_why END END`
const saved=evidence('switch_on_turns')
const original=`CASE WHEN rewritten=1 THEN json_extract(${saved},'$.first') END`

// Evaluated inside the upsert, against the row before any of its fields change.
export const onRewrite=`json_object('format','switch-on/1','first',json(CASE
 WHEN rewritten=1 THEN ${original}
 WHEN would IS NOT NULL AND left_out=0 THEN json_object(
  'would',would,'reply',reply,'action',action,'needs',needs,'recorded_at',proposed_at,
  'compared',CASE WHEN verdict_of=proposed_at THEN json_object('verdict',verdict,'better',json_extract(${saved},'$.better'),
   'why',coalesce(json_extract(${saved},'$.why'),verdict_why),'money',money,
   'unbound',json_type(${saved},'$.reply_id') IS NULL,'reply_id',json_extract(${saved},'$.reply_id')) END)
 END))`

export const onJudgment=`json_object('format','switch-on/1','first',json(${original}),'better',?,'why',?,'reply_id',?)`

// A correction can invalidate either comparison, but cannot change either proposal.
// A judgment made against a saved native reply is independent of a second outside mark.
const native=`json_extract(${saved},'$.reply_id') IS NOT NULL`
const keptFirst=`CASE WHEN json_extract(${original},'$.compared.reply_id') IS NOT NULL THEN ${original}
 ELSE json_remove(${original},'$.compared') END`
export const onCorrection=(changed:string)=>`
 verdict=CASE WHEN (${changed}) AND NOT (${native}) THEN NULL ELSE verdict END,
 verdict_of=CASE WHEN (${changed}) AND NOT (${native}) THEN NULL ELSE verdict_of END,
 money=CASE WHEN (${changed}) AND NOT (${native}) THEN 0 ELSE money END,
 verdict_why=CASE WHEN ${changed} THEN json_set(CASE WHEN ${native} THEN verdict_why ELSE json_object('format','switch-on/1') END,
  '$.first',json(${keptFirst})) ELSE verdict_why END`
