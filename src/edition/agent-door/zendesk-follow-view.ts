import type {Env} from '../../platform/env'
import type {ConnectionRow} from '../../modules/move-in/zendesk-connection/store'
import {follows} from '../../modules/move-in/zendesk-source/follow'
import type {PullRow} from '../../modules/move-in/zendesk-source/pull-store'
import {pullView} from '../../modules/move-in/zendesk-source/view'

const SHOWN=50,time=(at:number)=>new Date(at).toISOString()
/** Why a pull stopped, for somebody who has to decide what to do now. */
const STOPS:[RegExp,string][]=[
 [/^import_authority_revoked/,'It stopped because what allowed it ended: the owner took the yes back, Stop was on, your grant or the policy ended, or Zendesk was disconnected.'],
 [/^zendesk_reconnect_required|:?401$/,'Zendesk no longer accepts the sign-in. The owner connects it again on the Move in page.'],
 [/^zendesk_incremental_export_refused/,'Zendesk refused the ticket export. The person who connected it must be a Zendesk admin.'],
 [/^zendesk_(?:unreachable|request_failed|response_invalid)/,'Zendesk did not answer as it should. This often passes by itself.'],
 [/^batch_/,'One part could not be brought in. It is kept and tried again from where it stopped.'],
]
const why=(error:string)=>STOPS.find(([pattern])=>pattern.test(error))?.[1]??'It stopped before it was done. Nothing that came across is lost.'

/** One pull for the agent that started it: where it stands, what came across, and what to do now. */
export async function followView(env:Env,{connection,following,pull,page}:{connection:ConnectionRow|null;following:boolean;pull?:PullRow;page:string}){
 const zendesk={state:connection?.state==='connected'?'connected':connection?.state==='reconnect'?'sign_in_ended':'not_connected',account:connection?`${connection.subdomain}.zendesk.com`:null,page}
 const again='Call happytohelp.import.zendesk.pull'
 if(!pull)return {zendesk,following,pull:null,next:zendesk.state==='connected'?again+' to bring in what Zendesk holds.':`The owner connects Zendesk on ${page}. ${again} to hear the exact steps.`}
 const {totals,refusals,refusalsTotal,error,readsFrom}=await pullView(env,pull,{yours:true,canStop:false,canTakeOver:false}),mine=follows(pull)
 const done=pull.state==='applied',ended=pull.state==='abandoned',waits=!mine&&pull.state==='ready',wait=!done&&!ended&&!error&&pull.next_at>Date.now()
 const state=done?'done':ended?'stopped_by_owner':error?'stopped':waits?'waits_for_owner':wait?'zendesk_asked_to_wait':'running'
 const next=done?`List waiting customers with happytohelp.conversations.list and {"needs_reply":true,"oldest_first":true}. ${again} again in about an hour.`
  :ended?`${again} to start a new one. It begins where the last finished one stopped.`
  :error?(mine?`${again}: it goes on where this one stopped.`:`The owner started this pull. They choose Resume pull or Stop this pull on ${page}.`)
  :waits?`The owner started this pull and approves it on ${page}. Until then no other pull can run.`
  :wait?`Nothing to do. It goes on by itself at ${time(pull.next_at)}.`:'Read happytohelp.import.zendesk.status again in a minute.'
 return {zendesk,following,next,pull:{state,run_by:mine?'agent':'owner',started_at:time(pull.created_at),...(done||ended?{ended_at:time(pull.updated_at)}:{}),...(wait?{goes_on_at:time(pull.next_at)}:{}),
  ...(readsFrom?{read_from:readsFrom,older:`Tickets that nobody touched in Zendesk since ${readsFrom} are not here. The owner brings them with Pull everything on ${page}.`}:{}),
  ...(error?{stopped:{code:error,reason:why(error)}}:{}),
  came_across:{tickets:totals.tickets.imported,messages_and_notes:totals.replies.imported,statuses:totals.statuses.imported},
  refused:refusals.slice(0,SHOWN).map(({kind,sourceId,reason})=>({kind,source_id:sourceId,reason})),refused_total:refusalsTotal}}
}
