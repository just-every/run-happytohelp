import {HTTPException} from 'hono/http-exception'
import type {Env} from '../../platform/env'
import {ticketScopeSql} from '../access/ticket-scope'
import {doNotWriteMarkSql} from '../customers/do-not-write'

/** A customer message that opened a matter. `id` and `subject` are null in a merged ticket the reader may not open. */
export interface UnansweredQuestion {id:string|null;subject:string|null;at:string}

/** The ticket took in more than the matter it was opened for: fresh mail that named no ticket
 * (`joined`, set by inbound-service.ts when it files such mail here), or a merged ticket. Every other ticket
 * solves without a further read. */
export const joinedMatterSql=(c:string)=>`(EXISTS(SELECT 1 FROM conversation_merges joined_ticket WHERE joined_ticket.project_id=${c}.project_id AND joined_ticket.target_id=${c}.id AND joined_ticket.undone_at IS NULL)
 OR EXISTS(SELECT 1 FROM inbound_emails joined_mail WHERE joined_mail.project_id=${c}.project_id AND joined_mail.conversation_id=${c}.id AND json_extract(joined_mail.evidence_json,'$.joined')=1))`

/** Mark mail that named no ticket as a matter of its own on the ticket it is filed on. */
export function joinedStatement(env:Env,recordId:string,claimToken:string,messageId:string){
 return env.DB.prepare(`UPDATE inbound_emails SET evidence_json=json_set(coalesce(evidence_json,'{}'),'$.joined',1)
  WHERE id=?1 AND claim_token=?2 AND EXISTS(SELECT 1 FROM messages WHERE id=?3)`).bind(recordId,claimToken,messageId)
}

/** The first customer message here that a later import's answer `m` came too late for. The other product gave that
 * answer before the customer wrote here, and it arrives after, with the newest revision. It answers only what
 * stood before that message, so it is never the latest turn. */
export const overtakenBySql=(m:string)=>`(SELECT asked.revision FROM messages asked WHERE ${m}.actor_role<>'contact'
 AND EXISTS(SELECT 1 FROM move_in_message_sources imported WHERE imported.message_id=${m}.id)
 AND asked.conversation_id=${m}.conversation_id AND asked.project_id=${m}.project_id
 AND asked.actor_role='contact' AND asked.revision<${m}.revision AND asked.created_at>${m}.created_at ORDER BY asked.revision LIMIT 1)`

interface Turn {id:string|null;subject:string|null;at:number;reply:boolean;matter:boolean}
interface Row {id:string;revision:number;created_at:number;reply:number;joined:number;subject:string|null;merged_after:number|null;ticket:string;reached:number;visible:number}

/** The matters that still wait. As many replies as open matters answer them all; fewer cannot
 * have. A customer's further message belongs to what is already open. */
function waiting<T extends Pick<Turn,'reply'|'matter'>>(turns:readonly T[]){
 let open:T[]=[],replies=0
 for(const turn of turns){
  if(!turn.reply){if(turn.matter||!open.length)open.push(turn)}
  else if(open.length&&++replies>=open.length){open=[];replies=0}
 }
 return open
}
/** The turns of one ticket since it was last solved that keep it from being solved. A single matter keeps nothing open.
 * The replay of imported mail (switch-on/handling) solves by it too. */
export function unansweredTurns<T extends Pick<Turn,'reply'|'matter'>>(turns:readonly T[]){
 const open=waiting(turns)
 return open.length>1||open.some(question=>question.matter)?open:[]
}

/** The message in which this ticket's customer asked not to be written to. */
export const refusedMessageSql=(c:string)=>`(SELECT json_extract(${doNotWriteMarkSql('ct')},'$.message_id') FROM contacts ct WHERE ct.id=${c}.contact_id AND ct.project_id=${c}.project_id)`

/** The customer questions that solving this ticket would close without a reply of their own.
 * Counted from the order of messages, never from their words, so it can name a question that one
 * reply answered together with another: whoever solves decides. A ticket with one matter gives none.
 * `replying` counts a public reply that is about to be sent. `viewer` is the member who reads the answer;
 * null is a credential for the whole workspace. */
export async function unansweredQuestions(env:Env,projectId:string,id:string,{replying=false,viewer=null}:{replying?:boolean;viewer?:string|null}={}):Promise<UnansweredQuestion[]>{
 // Automatic mail, the workspace's own away reply and the message recorded as "do not write to me" ask nothing.
 // What was there when a ticket was last solved was settled then.
 const {results}=await env.DB.prepare(`WITH thread AS MATERIALIZED (
   SELECT c.id,c.project_id,c.subject,c.resolved_at,NULL merged_after,1 reached,1 visible,${refusedMessageSql('c')} refused FROM conversations c WHERE c.project_id=?1 AND c.id=?2
   UNION ALL SELECT s.id,s.project_id,s.subject,s.resolved_at,merged.target_revision,
    s.contact_id=c.contact_id OR EXISTS(SELECT 1 FROM conversation_participants cp WHERE cp.conversation_id=c.id AND cp.contact_id=s.contact_id),
    ?3 IS NULL OR ${ticketScopeSql('?3','s')},${refusedMessageSql('s')}
   FROM conversation_merges merged JOIN conversations c ON c.id=merged.target_id AND c.project_id=merged.project_id JOIN conversations s ON s.id=merged.source_id AND s.project_id=merged.project_id
   WHERE merged.project_id=?1 AND merged.target_id=?2 AND merged.undone_at IS NULL
    AND NOT EXISTS(SELECT 1 FROM conversation_resolutions done WHERE done.conversation_id=c.id
     AND (done.resolved_revision>merged.target_revision OR done.resolved_revision=merged.target_revision AND done.resolved_at>=merged.created_at)))
  SELECT m.id,coalesce(${overtakenBySql('m')}-0.5,m.revision) revision,m.created_at,m.actor_role<>'contact' reply,coalesce(json_extract(mail.evidence_json,'$.joined'),0) joined,
   coalesce(nullif(trim(json_extract(mail.evidence_json,'$.subject')),''),nullif(trim(t.subject),'')) subject,t.merged_after,t.id ticket,t.reached,t.visible
  FROM thread t JOIN messages m ON m.project_id=t.project_id AND m.conversation_id=t.id
  LEFT JOIN inbound_emails mail ON mail.project_id=m.project_id AND mail.message_id=m.id
  WHERE m.actor_role<>'system' AND m.id IS NOT t.refused AND coalesce(mail.automatic,0)=0 AND (m.actor_role<>'contact' OR m.erased_at IS NULL)
   AND t.resolved_at IS NULL AND m.revision>coalesce((SELECT max(done.resolved_revision) FROM conversation_resolutions done WHERE done.conversation_id=t.id),0)
  ORDER BY 2,m.revision,m.id`).bind(projectId,id,viewer).all<Row>()
 const turn=(row:Row):Turn=>({id:row.visible?row.id:null,subject:row.visible?row.subject??'No subject':null,at:row.created_at,reply:Boolean(row.reply),matter:Boolean(row.joined)})
 const turns=results.filter(row=>row.ticket===id).map(row=>({after:row.revision,turn:turn(row)})),apart:Turn[]=[]
 for(const source of new Set(results.filter(row=>row.ticket!==id).map(row=>row.ticket))){
  const rows=results.filter(row=>row.ticket===source)
  // Replies sent before the merge answered only their own ticket. Replies after it go to this
  // ticket's people, so they never answer a merged ticket's customer who is not one of them.
  for(const open of waiting(rows.map(turn)))if(rows[0].reached)turns.push({after:rows[0].merged_after!,turn:{...open,matter:true}});else apart.push(open)
 }
 // A merged question comes after the message that was this ticket's last when it was merged.
 turns.sort((a,b)=>a.after-b.after)
 const open=unansweredTurns([...turns.map(entry=>entry.turn),...replying?[{id:'',subject:null,at:0,reply:true,matter:false}]:[]])
 return [...open,...apart].map(({id,subject,at})=>({id,subject,at:new Date(at).toISOString()}))
}

const named=(questions:UnansweredQuestion[])=>questions.slice(0,5).map(question=>question.subject===null?'a question on a merged ticket':`“${question.subject.slice(0,120)}”`).join(', ')+(questions.length>5?` and ${questions.length-5} more`:'')
export const unansweredItem=(questions:UnansweredQuestion[])=>'Leave without a reply of its own: '+named(questions)

/** Solving stops once and names the questions. `leave_unanswered` on the ticket change goes on. */
export class UnansweredQuestionsError extends HTTPException {
 readonly questions:UnansweredQuestion[]
 constructor(questions:UnansweredQuestion[]){
  const message=`Not every customer question on this ticket has a reply of its own: ${named(questions)}. Answer what still waits, or open the ticket and solve it there if all are answered.`
  super(400,{message,res:Response.json({error:message,code:'unanswered_questions',unanswered:questions},{status:400})})
  this.questions=questions
 }
}
