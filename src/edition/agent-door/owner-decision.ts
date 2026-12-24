import type {Person,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import type {ApprovalMark,ApprovalRecord,SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {grantStatements,type standingYes} from '../../vendor/agent-base/modules/agent-door/standing'
import {appendEvents} from '../../vendor/agent-base/modules/agent-door/events'
import {executeApproval,EFFECT_CHANGED,type ShownYes} from '../../vendor/agent-base/modules/agent-door/approval-execution'
import {retire} from '../../vendor/agent-base/modules/agent-door/retired-refs'
import type {EffectGuard} from '../../vendor/agent-base/modules/agent-door/effect-types'
import {ARTICLE} from './customer-kinds'
import {markPublication} from './publication-standing'

type Grant=Awaited<ReturnType<typeof standingYes>>
interface Answer {
 row:ApprovalRecord; saved:SavedApproval; person:Person; marks:ApprovalMark[]; guard?:EffectGuard
 yes?:{lease:string;marked:ShownYes;standing:Grant}
 note?:string
}

/** Base grants reply permission with the mark. Publication grants only with the receipt.
 * A competing approval with the same next version must never authorize our grant statements. */
async function claim(rt:Runtime,mark:D1PreparedStatement,approval:ApprovalRecord,grant:Grant,person:Person){
 const db=rt.options.db
 if(!grant||grant.kind.surface===ARTICLE)return markPublication(db,mark,grant,person.id,approval)
 try{
  await db.batch([mark,db.prepare('INSERT INTO ik_d1_assertions(ok) SELECT 0 WHERE changes()<>1'),
   ...grantStatements(rt,{id:approval.id,version:approval.version+1},grant.kind,grant.business,grant.installation,person.id)])
  return db
 }catch(cause){
  if(String(cause).includes('IMPORT_ATOMIC_GUARD'))return null
  throw cause
 }
}

/** The local and relayed owner share the same mark, execution, standing grant and decision event.
 * Feedback belongs to the original manager's refused call, never to an event or a customer message. */
export async function decideOwner(rt:Runtime,{row,saved,person,marks,yes,guard,note}:Answer){
 const {db,origin}=rt.options,{id}=row,stored=await retire(db,marks)
 const rejected=note?await retire(db,{...saved.result,outcome:'refused',code:'approval_rejected',fields:{owner_note:note}}):null
 const mark=db.prepare(`UPDATE agent_door_approvals SET state=?,approvals=${stored.sql},version=version+1,result=${rejected?.sql??'NULL'}
   WHERE id=? AND version=? AND state='pending' AND approvals='[]' AND result IS NULL AND saved=?
   AND julianday(json_extract(saved,'$.expires_at'))>julianday('now')${guard?' AND ('+guard.sql+')':''}`)
  .bind(yes?'executing':'rejected',stored.value,...rejected?[rejected.value]:[],id,row.version,row.saved,...guard?.values??[])
 const execution=await claim(rt,mark,row,yes?.standing??null,person)
 if(!execution)return null
 const final=yes?await executeApproval({...rt,options:{...rt.options,db:execution}},id,saved,marks,yes.lease,undefined,yes.marked)
  :{state:'rejected',code:undefined}
 if(final.code!==EFFECT_CHANGED)await appendEvents(rt,[{type:'approval.decided',uri:`${origin}/agents/approvals/${id}`,
  actor:{kind:'person',person:{id:person.id,name:person.name}},
  data:{decision_id:saved.decision_id,classes:saved.classes,decision:'approval',state:final.state,...(final.code?{code:final.code}:{})}
 }],saved.decision_id)
 return final
}
