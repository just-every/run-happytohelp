import type {ApprovalRecord} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {Person,Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {runningSql} from '../../modules/outside-desk/store'

/** An edit is another admission under the current policy. Couple the door's
 * creation of that one-off request to retiring this exact, still unused one.
 * A lost race or a suppressed insertion rolls the entire exchange back. */
export async function replaceAnswer(rt:Runtime,old:ApprovalRecord,person:Person){
 const {db,people,trust}=rt.options
 const owner=trust?(await people.businessMember?.(person))?.id:person.id
 const refs=['role:owner',...(owner?['person:'+owner]:[])]
 function prepare(sql:string){
  if(!/^INSERT INTO agent_door_approvals\b/i.test(sql))return db.prepare(sql)
  // Only the door's unguarded single-use insertion is eligible. Keep its
  // erasure check and reference suppression in the actual write.
  if(!sql.startsWith('INSERT INTO agent_door_approvals(id,state,saved) SELECT ?,?,'))throw new Error('revision_not_saved')
  return {bind(id:string,state:string,...values:unknown[]){
   if(state!=='pending')throw new Error('revision_not_saved')
   const insert=db.prepare(sql).bind(id,state,...values)
   return {async run(){
    const [, ,result]=await db.batch([
     insert,
     db.prepare(`UPDATE agent_door_approvals AS a SET state='rejected',version=version+1
      WHERE a.id=? AND a.state='pending' AND a.version=? AND a.saved=? AND a.result IS NULL AND json_array_length(a.approvals)=0
      AND json_extract(a.saved,'$.expires_at')>? AND changes()=1 AND ${runningSql}
      AND EXISTS(SELECT 1 FROM agent_door_approvals n WHERE n.id=? AND n.state='pending'
       AND json_extract(n.saved,'$.args.owner_revision')=a.id AND json_extract(n.saved,'$.args.id')=json_extract(a.saved,'$.args.id')
       AND json_extract(n.saved,'$.principal.agent.id')=json_extract(a.saved,'$.principal.agent.id')
       AND json_extract(n.saved,'$.principal.person.id')=json_extract(a.saved,'$.principal.person.id')
       AND json_extract(n.saved,'$.summary.recipients')=json_extract(a.saved,'$.summary.recipients')
       AND json_extract(n.saved,'$.standing') IS NULL AND json_extract(n.saved,'$.evidence.effect') IS NULL
       AND json_array_length(n.saved,'$.approvers') BETWEEN 1 AND 2
       AND NOT EXISTS(SELECT 1 FROM json_each(n.saved,'$.approvers') WHERE value NOT IN (SELECT value FROM json_each(?))))`)
      .bind(old.id,old.version,old.saved,new Date(rt.now()).toISOString(),id,JSON.stringify(refs)),
     db.prepare('INSERT INTO ik_d1_assertions(ok) SELECT 0 WHERE changes()<>1'),
    ])
    return result
   }}
  }}
 }
 return {prepare,batch:db.batch.bind(db)} as D1Database
}
