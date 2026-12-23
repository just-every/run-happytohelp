import type {Env} from '../../platform/env'
import type {SqlGuard} from '../../platform/integration-authority'
import {readableTurnSql} from './turns-sql'

export interface Proposal {/** left_out: the writer is not a customer today, which action explains. */would:'reply'|'act'|'hold'|'none'|'left_out';reply?:string;action?:string;needs?:string}
export interface Outside {state:'answered'|'not_answered';text?:string;at?:number|null}
export interface Verdict {/** The two answers. */verdict:'well'|'different'|'wrong'|null;/** The two services as a whole. unknown: nobody can tell. */better:'old'|'new'|'same'|'unknown'|null;why:string;money:boolean;/** The recording it is about. */of:number}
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

/** Keep how the recorded answer compares with the real one, and which service served better. It holds only for the answer it was judged with. */
export async function recordVerdict(env:Env,turn:Turn,{verdict,better,why,money,of}:Verdict,guard=allowed){
 const saved=await env.DB.prepare(`UPDATE switch_on_turns SET verdict=?,verdict_why=?,money=?,verdict_of=? WHERE message_id=? AND proposed_at=? AND EXISTS(SELECT 1 ${target(guard)})`)
  .bind(verdict,better?JSON.stringify({better,why:why.trim()}):why.trim(),money?1:0,of,turn.messageId,of,...bound(turn,guard)).run()
 return saved.meta.changes>0
}

/** Keep what happened outside HappyToHelp. An agent never replaces what a person recorded. */
export async function recordOutside(env:Env,turn:Turn,{state,text='',at=null}:Outside,by:'person'|'agent',guard=allowed){
 const saved=await env.DB.prepare(`INSERT INTO switch_on_turns(message_id,project_id,conversation_id,outside,outside_text,outside_at,outside_by)
  SELECT m.id,c.project_id,c.id,?,?,?,? ${target(guard)}
  ON CONFLICT(message_id) DO UPDATE SET outside=excluded.outside,outside_text=excluded.outside_text,outside_at=excluded.outside_at,outside_by=excluded.outside_by
  WHERE excluded.outside_by='person' OR switch_on_turns.outside_by IS NOT 'person'`)
  .bind(state,text.trim(),at,by,...bound(turn,guard)).run()
 return saved.meta.changes>0
}

/** Take back what was recorded about outside HappyToHelp; the manager's side stays. */
export async function clearOutside(env:Env,{projectId,userId,messageId}:Turn){
 const readable=`message_id=?1 AND EXISTS(SELECT 1 FROM conversations c JOIN messages m ON m.id=?1 WHERE ${readableTurnSql('?2','?3')})`
 const [removed,cleared]=await env.DB.batch([
  env.DB.prepare(`DELETE FROM switch_on_turns WHERE would IS NULL AND ${readable}`).bind(messageId,projectId,userId),
  env.DB.prepare(`UPDATE switch_on_turns SET outside=NULL,outside_text='',outside_at=NULL,outside_by=NULL WHERE ${readable}`).bind(messageId,projectId,userId),
 ])
 return removed.meta.changes+cleared.meta.changes>0
}
