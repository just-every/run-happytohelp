import type {Env} from '../../platform/env'
import {authorEvidence,authorSql} from '../conversations/author-read'
import {agentMessageMailSql,recordedMessageMail} from '../integrations/message-mail-status'
import {messagesData} from '../management/dashboard-messages'
import {knownThen} from './known'
import {moneyOnlyIn} from './money'
import {onePairSql,orderOf,person,readableTurnSql,turnsSql,views,type View} from './turns-sql'

export const pageSize=20
const day=86400000
type Totals=Record<'turns'|'looked_at'|'reply'|'act'|'hold'|'none'|'here'|'outside'|'not_answered'|'unknown'|'reply_here'|'reply_outside'|'reply_unknown'|'needs'|'well'|'different'|'wrong'|'to_compare'|'no_answer'|'money'|'money_wrong'|'rewritten'|'left_out'|'better_old'|'better_new'|'better_same'|'nobody_can_tell'|'not_judged',number>
interface Row {message_id:string;conversation_id:string;created_at:number;subject:string;channel:string;reply_id:string|null
 would:string|null;left_out:number|null;reply:string;action:string;needs:string;proposed_at:number|null;rewritten:number|null;verdict:string|null;verdict_why:string|null;better:string|null;money:number
 outside:'answered'|'not_answered'|null;outside_text:string;outside_at:number|null;outside_by:string|null;customer:string;before:string|null}
interface Reply {id:string;conversation_id:string;content:string;created_at:number;erased_at:number|null;actor_role:string;channel:string;imported:number;author_json:string|null;mail:string|null;email_status:unknown;channel_status:unknown}

const count=(name:string,where:string)=>`count(*) FILTER(WHERE ${where}) ${name}`
const known='would IS NOT NULL AND '
const totalsSql=`count(*) turns,${[
 count('looked_at','would IS NOT NULL'),...(['reply','act','hold','none'] as const).map(would=>count(`"${would}"`,`would='${would}'`)),
 count('here',known+'reply_id IS NOT NULL'),count('outside',known+"reply_id IS NULL AND outside='answered'"),
 count('not_answered',known+"reply_id IS NULL AND outside='not_answered'"),count('unknown',views.unknown),
 count('reply_here',"would='reply' AND reply_id IS NOT NULL"),count('reply_outside',views.outside),
 count('reply_unknown',"would='reply' AND reply_id IS NULL AND outside IS NULL"),"count(DISTINCT nullif(needs,'')) needs",
 ...(['well','different','wrong','to_compare','money','better_old','better_new','better_same','nobody_can_tell','not_judged'] as const).map(view=>count(view,views[view])),count('money_wrong',"money=1 AND verdict='wrong'"),
 count('no_answer',"would IN ('reply','act','none') AND verdict IS NULL AND NOT has_answer"),count('rewritten','would IS NOT NULL AND rewritten=1'),count('left_out',views.left_out),
].join(',')}`

// The customer's whole turn: every message since the last one that was not theirs or was answered somewhere else,
// without automatic mail before it.
export const customerSql=`(SELECT group_concat(part.content,char(10)||char(10) ORDER BY part.revision) FROM messages part
 WHERE part.conversation_id=turns.conversation_id AND part.actor_role='contact' AND part.erased_at IS NULL AND part.revision<=turns.revision
 AND (part.revision=turns.revision OR ${person('part')})
 AND part.revision>coalesce((SELECT max(before.revision) FROM messages before WHERE before.conversation_id=turns.conversation_id
  AND before.revision<turns.revision AND (before.actor_role NOT IN ('contact','system')
   OR EXISTS(SELECT 1 FROM switch_on_turns told WHERE told.message_id=before.id AND told.outside='answered'))),0))`

// What the team had last told them by then: "it is cancelled" reads as invented to whoever does not see it was.
const beforeSql=`(SELECT earlier.content FROM messages earlier WHERE earlier.conversation_id=turns.conversation_id AND earlier.revision<turns.revision
 AND earlier.actor_role NOT IN ('contact','system') AND earlier.erased_at IS NULL ORDER BY earlier.revision DESC LIMIT 1)`

/** What the manager would have done with recent customer messages, beside this tool's own record of what happened. */
export async function readSwitchOn(env:Env,projectId:string,userId:string,{days=14,view='looked',page=1}:{days?:number;view?:View;page?:number},now=Date.now(),size=pageSize){
 const bound=[projectId,userId,now-days*day]
 const [totals,needs,rows]=await env.DB.batch([
  env.DB.prepare(`WITH ${turnsSql} SELECT ${totalsSql} FROM turns`).bind(...bound),
  env.DB.prepare(`WITH ${turnsSql} SELECT needs text,count(*) count FROM turns WHERE needs<>'' GROUP BY needs ORDER BY count(*) DESC,max(created_at) DESC LIMIT 20`).bind(...bound),
  env.DB.prepare(`WITH ${turnsSql} SELECT turns.*,${customerSql} customer,${beforeSql} before FROM turns WHERE ${views[view]} ${orderOf(view)} LIMIT ?4 OFFSET ?5`).bind(...bound,size+1,(page-1)*size),
 ])
 const shown=(rows.results as Row[]).slice(0,size),replies=await readReplies(env,projectId,shown.flatMap(row=>row.reply_id??[]))
 return {days,view,totals:totals.results[0] as Totals,needs:needs.results as {text:string;count:number}[],
  turns:shown.map(row=>({message_id:row.message_id,conversation_id:row.conversation_id,subject:row.subject,channel:row.channel,created_at:row.created_at,customer:row.customer,before:row.before,
   manager:row.would?{would:row.would,reply:row.reply,action:row.action,needs:row.needs,recorded_at:row.proposed_at,rewritten:!!row.rewritten}:null,
   left_out:row.left_out?row.action:null,
   compared:row.verdict||row.better?{verdict:row.verdict,better:row.better,why:row.verdict_why,money:!!row.money}:null,
   actual:actual(row,row.reply_id?replies.get(row.reply_id):undefined)})),
  next_page:rows.results.length>size?page+1:null}
}

function actual(row:Row,reply:Reply|undefined){
 const outside=row.outside?{state:row.outside,text:row.outside_text,at:row.outside_at,recorded_by:row.outside_by}:null
 return {state:reply?'answered_here':row.outside==='answered'?'answered_outside':row.outside??'unknown',outside,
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

type PairRow=Pick<Row,'would'|'proposed_at'|'reply'|'action'|'outside'|'outside_text'|'outside_at'|'outside_by'|'reply_id'> & {real:string}

/** The recorded answer to one message beside the real one: what a verdict is about. */
export async function readPair(env:Env,projectId:string,userId:string,messageId:string){
 const row=await env.DB.prepare(`WITH ${onePairSql} SELECT * FROM pair`).bind(projectId,userId,messageId).first<PairRow>()
 if(!row)return null
 const {real,outside,outside_text,outside_at,outside_by,reply_id}=row
 // An answer that waits for the owner promises nothing by itself.
 return {would:row.would,of:row.proposed_at,real,outside,outside_text,outside_at,outside_by,reply_id,money:!!real&&(row.would==='reply'||row.would==='act')&&moneyOnlyIn(row.reply+'\n'+(row.would==='act'?row.action:''),real)}
}

/** The conversation as it stood when the customer wrote, with what the company knew by
 * then, so a proposal need not see the answer that followed. */
export async function readTurnAsItStood(env:Env,projectId:string,userId:string,messageId:string,seesArticles=false){
 // A ticket edit can keep both the last message and its revision. Only the event that admitted
 // this message records its title and channel then. Older or imported messages may have no event.
 const turn=await env.DB.prepare(`SELECT m.id message_id,m.conversation_id,m.revision,m.created_at,
  CASE WHEN json_type(e.after_json,'$.subject')='text' THEN json_extract(e.after_json,'$.subject') END subject,
  CASE WHEN json_type(e.after_json,'$.channel')='text' THEN json_extract(e.after_json,'$.channel') END channel
  FROM conversations c JOIN messages m ON m.id=?3
  LEFT JOIN workflow_events e ON e.event_key=CASE WHEN m.revision=1 THEN 'created:'||c.id ELSE 'message:'||m.id END
   AND e.kind=CASE WHEN m.revision=1 THEN 'created' ELSE 'customer_reply' END
   AND e.project_id=m.project_id AND e.conversation_id=m.conversation_id AND e.last_message_id=m.id
   AND e.revision=m.revision AND e.at=m.created_at
   AND CASE WHEN json_valid(e.after_json) THEN json_extract(e.after_json,'$.last_message_id')=m.id
    AND json_extract(e.after_json,'$.revision')=m.revision AND json_extract(e.after_json,'$.actor_role')='contact' END
  WHERE ${readableTurnSql('?1','?2')}`)
  .bind(projectId,userId,messageId).first<{message_id:string;conversation_id:string;revision:number;created_at:number;subject:string|null;channel:string|null}>()
 if(!turn)return null
 const {results}=await env.DB.prepare(`SELECT id,CASE actor_role WHEN 'contact' THEN 'customer' WHEN 'ai' THEN 'assistant' WHEN 'system' THEN 'system' ELSE 'staff' END "from",content,created_at,
  (SELECT count(*) FROM media f WHERE f.message_id=messages.id) attachments,
  actor_role='contact' AND EXISTS(SELECT 1 FROM contacts writer JOIN conversations c ON c.id=messages.conversation_id WHERE writer.id=messages.actor_id AND writer.id NOT IN (c.contact_id,coalesce(c.requester_id,c.contact_id))) another_person
  FROM messages WHERE conversation_id=? AND erased_at IS NULL AND revision<=? AND created_at<=? ORDER BY revision DESC LIMIT 50`).bind(turn.conversation_id,turn.revision,turn.created_at).all<{from:string;content:string;another_person:number}>()
 const {revision:_revision,subject,channel,...head}=turn
 const messages=results.reverse().map(({another_person,...message})=>({...message,...another_person?{another_person:true}:{}}))
 const questions=messages.filter(message=>message.from==='customer').slice(-3).map(message=>message.content)
 if(subject)questions.unshift(subject)
 const known=await knownThen(env,projectId,userId,turn,questions.join('\n'),seesArticles)
 return {...head,...subject!==null&&{subject},...channel!==null&&{channel},messages,known}
}
