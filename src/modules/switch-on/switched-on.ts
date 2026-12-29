import type {Env} from '../../platform/env'
import {amounts} from '../conversations/money/amounts'
import {mentionsMoney,readMoney,speaksOfGiving} from '../conversations/money/judge'
import {newSum} from '../conversations/money/shown'
import {plain} from '../conversations/money/text'
import {publishedPrices} from '../conversations/money/ticket'
import {workspaceMailMode} from '../integrations/email-provider'
import {businessReplyChannel} from '../integrations/notification-recipients'
import type {HoldCounts,HoldFlags} from './holds'
import {comparisonColumns,comparisonOf,type ComparisonRow} from './comparison'
import {policyColumns} from './read'
import {turnsSql} from './turns-sql'

const day=86400000
/** Permissions under which an ordinary reply leaves without a yes, at the latest after the owner's first. */
const open=new Set(['allowed','allowed_with_review','first_reply_asks'])
interface Row extends HoldFlags,ComparisonRow {channel:string;customer:string|null}
export interface SwitchedOn extends HoldCounts {
 comparison:ReturnType<typeof comparisonOf>['comparison']
 /** Replies that would leave without anybody's yes. */by_itself:number
 /** Written answers that would wait, including held drafts. */waits:number
 hold_without_draft:number
 /** Compatibility alias for hold_without_draft. No handoff is recorded. */handed:number
 /** Of those that wait, the ones held whatever the manager says of them: a sum nobody published, or a policy that holds
  * every mention of money. */money:number
 /** Of those that leave, the ones whose manager would be asked to look at the money once more. */money_asked:number
 /** Whether the policy holds every mention of money. */mentions_held:boolean
 no_reply:number
 /** What the policy in force says about an ordinary reply. */permission:string
 /** Whether outbound email is on in this workspace now. */mail:boolean
 /** The team's own typical time to an answer, over the messages it answered at a known time. */team:{seconds:number;answers:number}|null
}

/** What would leave if sending were on: the answers the manager recorded, under the rules that decide a real reply today. What the
 * manager would say about money is not recorded, so nothing is held for that. `mentionsHeld`: the policy holds every mention of money.
 * It reads and counts, and asks nobody. */
export async function readSwitchedOn(env:Env,projectId:string,userId:string,permission:string,mentionsHeld:boolean,days:number,now=Date.now()):Promise<SwitchedOn>{
 const {results:rows}=await env.DB.prepare(`WITH ${turnsSql} SELECT ${comparisonColumns},${policyColumns} FROM turns`)
  .bind(projectId,userId,now-days*day).all<Row>()
 return applyPolicy(env,projectId,permission,mentionsHeld,rows,comparisonOf(rows).comparison)
}

// The agent's replay applies the policy to the same proposals it just counted.
export async function applyPolicy(env:Env,projectId:string,permission:string,mentionsHeld:boolean,rows:Row[],comparison:SwitchedOn['comparison']):Promise<SwitchedOn>{
 const results=rows.filter(row=>row.would)
 const replies=results.filter(row=>row.would==='reply'),sent=replies.filter(row=>businessReplyChannel(row.channel))
 const [published,settings]=await Promise.all([publishedPrices(env,projectId,sent.flatMap(row=>amounts(plain(row.reply)))),
  env.DB.prepare('SELECT is_enabled FROM email_settings WHERE project_id=?').bind(projectId).first<{is_enabled:number}>()])
 const read=sent.map(({reply,customer})=>{
  const wrote=customer?[customer]:[],asks=!!customer&&speaksOfGiving(customer),{gives}=readMoney(reply,{customer:wrote,asks},published)
  const held=!!newSum(reply,wrote,published,asks?[]:wrote.flatMap(words=>amounts(plain(words))))||mentionsHeld&&(gives||mentionsMoney(reply))
  return {held,asked:gives&&!held}
 })
 const money=read.filter(row=>row.held).length
 const by_itself=open.has(permission)?sent.length-money:0,holds=results.filter(row=>row.would==='hold')
 const hold_draft=holds.filter(row=>row.hold_draft).length,hold_owner=holds.filter(row=>row.hold_owner).length
 const hold_action_only=holds.filter(row=>row.hold_action&&!row.hold_owner).length,hold_both=holds.filter(row=>row.hold_owner&&row.hold_action).length
 const hold_without_draft=holds.length-hold_draft
 return {by_itself,waits:replies.length-by_itself+hold_draft,hold_without_draft,handed:hold_without_draft,
  hold_draft,hold_owner,hold_both,hold_action_only,hold_unspecified:holds.length-hold_owner-hold_action_only,
  money,money_asked:open.has(permission)?read.filter(row=>row.asked).length:0,mentions_held:mentionsHeld,no_reply:results.length-replies.length-holds.length,permission,mail:workspaceMailMode(env,settings?.is_enabled??null)!=='unavailable',
  comparison,team:comparison.team}
}
