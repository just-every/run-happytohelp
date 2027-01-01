import {requestResolutionSchema} from './conversation-schema'
import {object} from './outside-desk-shared'

const text={type:'string'},maybe={type:['string','null']},when={type:['integer','null']},flag={type:'boolean'}
const scopes=['recent','open','pending','hold','promises']
export const followInput={
 follow_up:{enum:scopes,description:'On demand, check public threads for human follow-up. For a review of earlier promises use promises, including recent finished tickets and replies typed directly. Needs read and earlier. For unfinished tickets use recent, then open or pending for older tickets. hold is Zendesk only. No number needed. Separate from watch.'},
 offset:{type:'integer',minimum:0,maximum:999,description:'For follow_up only. Start at zero. Pass next_offset with the same scope to continue.'},
}
export const threadFields={
 provider_status:{...text,description:'Current desk status. Pending or Hold can be silent. Who changed it, when and why are unknown.'},
 status_code:maybe,updated_at:{...when,description:'Last ticket update of any kind.'},
 public_reply:{enum:['seen','none_seen','unknown'],description:'Company message in public after the latest customer message shown. It may be a receipt or address an older question. Check every request. Delivery and fulfilment are unknown. Unknown when the turn or order is unclear.'},
 request_resolution:requestResolutionSchema,
 unanswered_since:{...when,description:'First unanswered public message when visible, even during a hold. This does not measure an agreed service clock.'},
 older_messages:flag,messages:{type:'array',items:object({
  id:{...text,description:'Use with desk, account, ticket number and time. Freshdesk uses 0 for every opening.'},
  from:{enum:['customer','company','unknown']},author:maybe,author_id:{...maybe,description:'Desk account if known and visible. A script and a person may share it.'},
  public:flag,text,text_cut:flag,at:when,
 })},
}
export const followOutput={...object({
 desk:text,account:text,scope:{enum:scopes},checked_at:{type:'integer'},since:when,offset:{type:'integer'},next_offset:when,
 search_total:{...when,description:'Index count for this status search only. Null for recent changes.'},
 limited:flag,omitted:{type:'integer'},too_long:{type:'array',items:text},coverage:text,
 tickets:{type:'array',items:object({number:text,url:text,subject:text,...threadFields})},
}),description:'A separate check of up to ten tickets with the newest six public messages each. Read coverage and check older_messages and text_cut before judging. Never use these results as permission to act.'}
