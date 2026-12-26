import type {Env} from '../../platform/env'
import type {SqlGuard} from '../../platform/integration-authority'
import type {readPair} from './read'
import {onePairSql,readableTurnSql} from './turns-sql'

export interface Proposal {/** left_out: the writer is not a customer today, which action explains. */would:'reply'|'act'|'hold'|'none'|'left_out';reply?:string;action?:string;needs?:string}
export interface Outside {state:'answered'|'not_answered';text?:string;at?:number|null}
export interface Verdict {/** The two answers. */verdict:'well'|'different'|'wrong'|null;/** The two services as a whole. unknown: nobody can tell. */better:'old'|'new'|'same'|'unknown'|null;why:string}
type Pair=NonNullable<Awaited<ReturnType<typeof readPair>>>
interface Turn {projectId:string;userId:string;messageId:string;conversationId?:string}
const allowed:SqlGuard={sql:'SELECT 1',params:[]}
// The message, the member's ticket access and the caller's own authority are checked by the write itself.
const target=(guard:SqlGuard)=>`FROM conversations c JOIN messages m ON m.id=? WHERE ${readableTurnSql('?','?')} AND (? IS NULL OR c.id=?) AND EXISTS(${guard.sql})`
const bound=({projectId,userId,messageId,conversationId}:Turn,guard:SqlGuard)=>[messageId,projectId,userId,conversationId??null,conversationId??null,...guard.params]

/** Keep what the manager would have done. A later record of the same message replaces it. */
export async function recordProposal(env:Env,turn:Turn,{would,reply='',action='',needs=''}:Proposal,guard=allowed){
 const saved=await env.DB.prepare(`INSERT INTO switch_on_turns(message_id,project_id,conversation_id,would,left_out,reply,action,needs,proposed_at)
  SELECT m.id,c.project_id,c.id,?,?,?,?,?,? ${target(guard)}
  ON CONFLICT(message_id) DO UPDATE SET would=excluded.would,left_out=excluded.left_out,reply=excluded.reply,action=excluded.action,needs=excluded.needs,proposed_at=max(excluded.proposed_at,coalesce(switch_on_turns.proposed_at,0)+1),
   rewritten=switch_on_turns.would IS NOT NULL AND (switch_on_turns.left_out=0 OR switch_on_turns.rewritten=1)`)
  .bind(would==='left_out'?'none':would,would==='left_out'?1:0,reply.trim(),action.trim(),needs.trim(),Date.now(),...bound(turn,guard)).run()
 return saved.meta.changes>0
}

/** Compare only the pair we read, including the words used to calculate money. Check access,
 * the proposal and both sources of the actual answer in the same statement as the write. */
export async function recordVerdict(env:Env,turn:Required<Turn>,pair:Pair,{verdict,better,why}:Verdict,guard=allowed){
 const saved=await env.DB.prepare(`WITH ${onePairSql}
  UPDATE switch_on_turns SET verdict=?,verdict_why=?,money=?,verdict_of=proposed_at
  WHERE message_id=?3 AND proposed_at=? AND EXISTS(SELECT 1 FROM pair WHERE conversation_id=?
   AND outside IS ? AND outside_text=? AND outside_at IS ? AND outside_by IS ? AND reply_id IS ? AND real=?)
   AND EXISTS(${guard.sql})`)
  .bind(turn.projectId,turn.userId,turn.messageId,verdict,JSON.stringify({better,why:why.trim(),reply_id:pair.reply_id}),pair.money?1:0,
   pair.of,turn.conversationId,pair.outside,pair.outside_text,pair.outside_at,pair.outside_by,pair.reply_id,pair.real,...guard.params).run()
 return saved.meta.changes>0
}

// Repeating an unchanged observation keeps its judgement. A change takes back all of it,
// including any judgement of the service alone. Never advance the proposal's timestamp here.
const invalidate=(changed:string)=>`verdict=CASE WHEN ${changed} THEN NULL ELSE verdict END,
 verdict_of=CASE WHEN ${changed} THEN NULL ELSE verdict_of END,
 verdict_why=CASE WHEN ${changed} THEN '' ELSE verdict_why END,
 money=CASE WHEN ${changed} THEN 0 ELSE money END`
const outsideChanged=['outside','outside_text','outside_at','outside_by'].map(name=>`${name} IS NOT excluded.${name}`).join(' OR ')

/** Keep what happened outside HappyToHelp. An agent never replaces what a person recorded. */
export async function recordOutside(env:Env,turn:Turn,{state,text='',at=null}:Outside,by:'person'|'agent',guard=allowed){
 const saved=await env.DB.prepare(`INSERT INTO switch_on_turns(message_id,project_id,conversation_id,outside,outside_text,outside_at,outside_by)
  SELECT m.id,c.project_id,c.id,?,?,?,? ${target(guard)}
  ON CONFLICT(message_id) DO UPDATE SET outside=excluded.outside,outside_text=excluded.outside_text,outside_at=excluded.outside_at,outside_by=excluded.outside_by,
   ${invalidate(outsideChanged)}
  WHERE excluded.outside_by='person' OR switch_on_turns.outside_by IS NOT 'person'`)
  .bind(state,text.trim(),at,by,...bound(turn,guard)).run()
 return saved.meta.changes>0
}

/** Take back what was recorded about outside HappyToHelp; the manager's side stays. */
export async function clearOutside(env:Env,{projectId,userId,messageId}:Turn){
 const readable=`message_id=?1 AND EXISTS(SELECT 1 FROM conversations c JOIN messages m ON m.id=?1 WHERE ${readableTurnSql('?2','?3')})`
 const [removed,cleared]=await env.DB.batch([
  env.DB.prepare(`DELETE FROM switch_on_turns WHERE would IS NULL AND ${readable}`).bind(messageId,projectId,userId),
  env.DB.prepare(`UPDATE switch_on_turns SET outside=NULL,outside_text='',outside_at=NULL,outside_by=NULL,
   ${invalidate('outside IS NOT NULL')} WHERE ${readable}`).bind(messageId,projectId,userId),
 ])
 return removed.meta.changes+cleared.meta.changes>0
}
