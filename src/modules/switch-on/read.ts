import type {Env} from '../../platform/env'
import {authorEvidence,authorSql} from '../conversations/author-read'
import {agentMessageMailSql,recordedMessageMail} from '../integrations/message-mail-status'
import {messagesData} from '../management/dashboard-messages'
import type {HoldCounts,HoldFlags} from './holds'
import {knownThen} from './known'
import {comparisonColumns,comparisonOf,elapsed,firstProposal,moneyReview,type ComparisonRow} from './comparison'
import {earlyOutsideSql,oneTurnSql,orderOf,person,readableTurnSql,turnsSql,views,type View} from './turns-sql'

export const pageSize=20
const day=86400000
type Totals=HoldCounts&Record<'turns'|'looked_at'|'reply'|'act'|'hold'|'none'|'here'|'outside'|'not_answered'|'unknown'|'reply_here'|'reply_outside'|'reply_unknown'|'needs'|'well'|'different'|'wrong'|'to_compare'|'no_answer'|'money'|'money_wrong'|'rewritten'|'left_out'|'better_old'|'better_new'|'better_same'|'nobody_can_tell'|'not_judged',number>
interface Review extends HoldFlags,ComparisonRow {channel:string;customer:string|null;verdict_why:string|null}
interface Row extends Review {conversation_id:string;subject:string;source:string|null
 left_out:number|null;needs:string;proposed_at:number|null
 /** Null where the recorded answer is older than the message; outside_early then says so. */
 outside:'answered'|'not_answered'|null;outside_early:number;outside_text:string;outside_at:number|null;outside_by:string|null;customer:string;before:string|null}
interface Reply {id:string;conversation_id:string;content:string;created_at:number;erased_at:number|null;actor_role:string;channel:string;imported:number;author_json:string|null;mail:string|null;email_status:unknown;channel_status:unknown}

const count=(name:string,where:string)=>`count(*) FILTER(WHERE ${where}) ${name}`
const known='would IS NOT NULL AND '
const totalsSql=`count(*) turns,${[
 count('looked_at','would IS NOT NULL'),...(['reply','act','hold','none'] as const).map(would=>count(`"${would}"`,`would='${would}'`)),
 count('hold_owner','hold_owner'),count('hold_both','hold_owner AND hold_action'),count('hold_action_only','hold_action AND NOT hold_owner'),
 count('hold_unspecified',"would='hold' AND NOT hold_owner AND NOT hold_action"),count('hold_draft','hold_draft'),
 count('here',known+'reply_id IS NOT NULL'),count('outside',known+"reply_id IS NULL AND outside='answered'"),
 count('not_answered',known+"reply_id IS NULL AND outside='not_answered'"),count('unknown',views.unknown),
 count('reply_here',"would='reply' AND reply_id IS NOT NULL"),count('reply_outside',views.outside),
 count('reply_unknown',"would='reply' AND reply_id IS NULL AND outside IS NULL"),"count(DISTINCT nullif(needs,'')) needs",
 count('to_compare',views.to_compare),
 count('no_answer',views.no_answer),count('rewritten',views.rewritten),count('left_out',views.left_out),
].join(',')}`

// The customer's whole turn: every message since the last one that was not theirs or was answered somewhere else,
// without automatic mail before it.
export const customerSql=`(SELECT group_concat(part.content,char(10)||char(10) ORDER BY part.revision) FROM messages part
 WHERE part.conversation_id=turns.conversation_id AND part.actor_role='contact' AND part.erased_at IS NULL AND part.revision<=turns.revision
 AND (part.revision=turns.revision OR ${person('part')})
 AND part.revision>coalesce((SELECT max(before.revision) FROM messages before WHERE before.conversation_id=turns.conversation_id
  AND before.revision<turns.revision AND (before.actor_role NOT IN ('contact','system')
   OR EXISTS(SELECT 1 FROM switch_on_turns told WHERE told.message_id=before.id AND told.outside='answered' AND NOT ${earlyOutsideSql('told','before')}))),0))`

// What the team had last told them by then: "it is cancelled" reads as invented to whoever does not see it was.
const beforeSql=`(SELECT earlier.content FROM messages earlier WHERE earlier.conversation_id=turns.conversation_id AND earlier.revision<turns.revision
 AND earlier.actor_role NOT IN ('contact','system') AND earlier.erased_at IS NULL ORDER BY earlier.revision DESC LIMIT 1)`

export const policyColumns=`channel,hold_owner,hold_action,hold_draft,CASE WHEN would='reply' THEN ${customerSql} END customer`

/** One set of judgments and review flags for the whole window, independent of paging. */
export async function readComparison<Mode extends 'page'|'replay'>(env:Env,projectId:string,userId:string,days:number,now:number,mode:Mode){
 const bound=[projectId,userId,now-days*day]
 const [totals,needs,evidence]=await env.DB.batch([
  env.DB.prepare(`WITH ${turnsSql} SELECT ${totalsSql} FROM turns`).bind(...bound),
  env.DB.prepare(`WITH ${turnsSql} SELECT needs text,count(*) count FROM turns WHERE needs<>'' GROUP BY needs ORDER BY count(*) DESC,max(created_at) DESC LIMIT 20`).bind(...bound),
  env.DB.prepare(`WITH ${turnsSql} SELECT ${comparisonColumns}${mode==='replay'?`,${policyColumns},
   CASE WHEN verdict IS NOT NULL OR better IS NOT NULL THEN verdict_why END verdict_why`:''} FROM turns ORDER BY created_at DESC,message_id`).bind(...bound),
 ])
 const rows=evidence.results as (Mode extends 'replay'?Review:ComparisonRow)[],{comparison,flagged,money_wrong}=comparisonOf(rows)
 const {latest,service}=comparison
 return {rows,flagged,comparison,totals:{...totals.results[0] as Totals,money:flagged.length,money_wrong,
  well:latest.well,different:latest.different,wrong:latest.wrong,better_old:service.old,better_new:service.new,
  better_same:service.same,nobody_can_tell:service.unknown,not_judged:service.unjudged},needs:needs.results as {text:string;count:number}[]}
}

/** What the manager would have done with recent customer messages, beside this tool's own record of what happened. */
export async function readSwitchOn(env:Env,projectId:string,userId:string,{days=14,view='looked',page=1}:{days?:number;view?:View;page?:number},now=Date.now(),size=pageSize){
 const bound=[projectId,userId,now-days*day]
 const {comparison,totals,needs,flagged}=await readComparison(env,projectId,userId,days,now,'page')
 const rows=await env.DB.prepare(`WITH ${turnsSql} SELECT turns.*,${customerSql} customer,${beforeSql} before,
  (SELECT json_object('desk',i.vendor,'ticket',i.source_id,'message',src.source_id,'time_provenance',src.time_provenance) FROM move_in_conversations i
   LEFT JOIN move_in_message_sources src ON src.message_id=turns.message_id AND src.project_id=i.project_id
   WHERE i.conversation_id=turns.conversation_id AND i.project_id=?1) source FROM turns WHERE ${views[view]} ${orderOf(view)} LIMIT ?4 OFFSET ?5`)
  .bind(...bound,size+1,(page-1)*size,...(view==='money'||view==='looked'?[JSON.stringify(flagged)]:[])).all<Row>()
 const shown=(rows.results as Row[]).slice(0,size),replies=await readReplies(env,projectId,shown.flatMap(row=>row.reply_id??[]))
 return {days,view,comparison,totals,needs,
  turns:shown.map(row=>({message_id:row.message_id,conversation_id:row.conversation_id,subject:row.subject,channel:row.channel,source:row.source?JSON.parse(row.source):null,created_at:row.created_at,customer:row.customer,before:row.before,
   manager:row.would?{would:row.would,reply:row.reply,action:row.action,needs:row.needs,recorded_at:row.proposed_at,rewritten:!!row.rewritten,
    money_review:moneyReview(row,row.real,row.verdict),...row.rewritten&&{first:firstProposal(row)},
    ...row.would==='hold'&&{hold:{owner:!!row.hold_owner,action:!!row.hold_action,draft:!!row.hold_draft}}}:null,
   left_out:row.left_out?row.action:null,
   compared:row.verdict||row.better?{verdict:row.verdict,better:row.better,why:row.verdict_why,money:!!row.money}:null,
   actual:actual(row,row.reply_id?replies.get(row.reply_id):undefined)})),
  next_page:rows.results.length>size?page+1:null}
}

function actual(row:Row,reply:Reply|undefined){
 const outside=row.outside||row.outside_early?{state:row.outside??'answered',text:row.outside_text,at:row.outside_at,recorded_by:row.outside_by,...row.outside_early&&{before_message:true}}:null
 return {state:reply?'answered_here':row.outside==='answered'?'answered_outside':row.outside??'unknown',outside,elapsed_seconds:elapsed(row),
  reply:reply?{by:reply.actor_role==='ai'?'assistant':authorEvidence(reply.author_json).kind,text:reply.erased_at?null:reply.content,at:reply.created_at,imported:!!reply.imported,
   email:recordedMessageMail(reply.mail)??reply.email_status,channel:reply.channel_status,in_chat:reply.channel==='widget'&&!reply.erased_at}:null}
}

async function readReplies(env:Env,projectId:string,ids:string[]){
 if(!ids.length)return new Map<string,Reply>()
 const {results}=await env.DB.prepare(`SELECT m.*,c.channel,${authorSql} author_json,${agentMessageMailSql} mail,
  EXISTS(SELECT 1 FROM move_in_message_sources src WHERE src.message_id=m.id) OR EXISTS(SELECT 1 FROM legacy_import_state src WHERE src.target_table='messages' AND src.target_key=m.id) imported
  FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE m.project_id=? AND m.id IN (SELECT value FROM json_each(?))`).bind(projectId,JSON.stringify(ids)).all<Reply>()
 // The inbox's own answer covers a reply that no email was ever attempted for, such as while sending is off.
 const shown=await messagesData(env,results,new Map(results.map(reply=>[reply.conversation_id,reply.channel])))
 return new Map(results.map((reply,index)=>[reply.id,{...reply,email_status:shown[index].email_status,channel_status:shown[index].channel_status}]))
}

/** The recorded answer to one message beside the real one: what a verdict is about. */
export async function readPair(env:Env,projectId:string,userId:string,messageId:string){
 const row=await env.DB.prepare(`WITH ${oneTurnSql} SELECT * FROM turns`).bind(projectId,userId,messageId).first<Row>()
 if(!row)return null
 const real=row.real
 // A held draft promises nothing by itself.
 return {would:row.would,hasWords:row.would==='reply'&&!!row.reply,of:row.proposed_at,real,replyId:row.reply_id,outside:row.outside,outsideText:row.outside_text,outsideAt:row.outside_at,money:moneyReview(row,real,row.verdict)==='different'}
}

/** The conversation as it stood when the customer wrote, with what the company knew by
 * then, so a proposal need not see the answer that followed. */
export async function readTurnAsItStood(env:Env,projectId:string,userId:string,messageId:string,seesArticles=false){
 const turn=await env.DB.prepare(`SELECT m.id message_id,m.conversation_id,m.revision,m.created_at,c.subject,c.channel FROM conversations c JOIN messages m ON m.id=?3 WHERE ${readableTurnSql('?1','?2')}`)
  .bind(projectId,userId,messageId).first<{message_id:string;conversation_id:string;revision:number;created_at:number;subject:string;channel:string}>()
 if(!turn)return null
 const {results}=await env.DB.prepare(`SELECT id,CASE actor_role WHEN 'contact' THEN 'customer' WHEN 'ai' THEN 'assistant' WHEN 'system' THEN 'system' ELSE 'staff' END "from",content,created_at,
  (SELECT count(*) FROM media f WHERE f.message_id=messages.id) attachments,
  actor_role='contact' AND EXISTS(SELECT 1 FROM contacts writer JOIN conversations c ON c.id=messages.conversation_id WHERE writer.id=messages.actor_id AND writer.id NOT IN (c.contact_id,coalesce(c.requester_id,c.contact_id))) another_person
  FROM messages WHERE conversation_id=? AND erased_at IS NULL AND revision<=? AND created_at<=? ORDER BY revision DESC LIMIT 50`).bind(turn.conversation_id,turn.revision,turn.created_at).all<{from:string;content:string;another_person:number}>()
 const {revision:_revision,...head}=turn,messages=results.reverse().map(({another_person,...message})=>({...message,...another_person?{another_person:true}:{}})),asked=[turn.subject,...messages.filter(message=>message.from==='customer').slice(-3).map(message=>message.content)].join('\n')
 return {...head,messages,known:await knownThen(env,projectId,userId,turn,asked,seesArticles)}
}
