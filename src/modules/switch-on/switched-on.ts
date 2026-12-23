import type {Env} from '../../platform/env'
import {amounts} from '../conversations/money/amounts'
import {readMoney,speaksOfGiving} from '../conversations/money/judge'
import {plain} from '../conversations/money/text'
import {publishedPrices} from '../conversations/money/ticket'
import {workspaceMailMode} from '../integrations/email-provider'
import {businessReplyChannel} from '../integrations/notification-recipients'
import {customerSql} from './read'
import {turnsSql} from './turns-sql'

const day=86400000
/** Permissions under which an ordinary reply leaves without a yes, at the latest after the owner's first. */
const open=new Set(['allowed','allowed_with_review','first_reply_asks'])
interface Row {would:string;channel:string;reply:string;handed:number;customer:string|null;created_at:number;answered_at:number|null}
export interface SwitchedOn {
 /** Replies that would leave without anybody's yes. */by_itself:number
 /** Written answers that wait for a yes. */waits:number;/** Messages the manager hands to a person and wrote no answer for. */handed:number;/** Of those that wait, the ones HappyToHelp holds because of money. */money:number
 no_reply:number
 /** What the policy in force says about an ordinary reply. */permission:string
 /** Whether outbound email is on in this workspace now. */mail:boolean
 /** The team's own typical time to an answer, over the messages it answered at a known time. */team:{seconds:number;answers:number}|null
}

/** What would leave if sending were on: the answers the manager recorded, under the rules that decide a real reply today. It reads
 * and counts, and asks nobody. */
export async function readSwitchedOn(env:Env,projectId:string,userId:string,permission:string,days:number,now=Date.now()):Promise<SwitchedOn>{
 const {results}=await env.DB.prepare(`WITH ${turnsSql} SELECT would,channel,CASE WHEN would='reply' THEN reply ELSE '' END reply,would='hold' AND reply='' handed,CASE WHEN would='reply' THEN ${customerSql} END customer,created_at,
  coalesce((SELECT r.created_at FROM messages r WHERE r.id=turns.reply_id),CASE WHEN outside='answered' THEN outside_at END) answered_at FROM turns WHERE would IS NOT NULL`)
  .bind(projectId,userId,now-days*day).all<Row>()
 const replies=results.filter(row=>row.would==='reply'),sent=replies.filter(row=>businessReplyChannel(row.channel))
 const [published,settings]=await Promise.all([publishedPrices(env,projectId,sent.flatMap(row=>amounts(plain(row.reply)))),
  env.DB.prepare('SELECT is_enabled FROM email_settings WHERE project_id=?').bind(projectId).first<{is_enabled:number}>()])
 const money=sent.filter(({reply,customer})=>readMoney(reply,{customer:customer?[customer]:[],asks:!!customer&&speaksOfGiving(customer)},published).gives).length
 const by_itself=open.has(permission)?sent.length-money:0,holds=results.filter(row=>row.would==='hold').length,handed=results.filter(row=>row.handed).length
 const times=results.flatMap(row=>row.answered_at!==null&&row.answered_at>=row.created_at?[(row.answered_at-row.created_at)/1000]:[]).sort((a,b)=>a-b),half=times.length>>1
 return {by_itself,waits:replies.length-by_itself+holds-handed,handed,money,no_reply:results.length-replies.length-holds,permission,mail:workspaceMailMode(env,settings?.is_enabled??null)!=='unavailable',
  team:times.length?{seconds:times.length%2?times[half]!:(times[half-1]!+times[half]!)/2,answers:times.length}:null}
}
