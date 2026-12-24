import type {Env} from '../../platform/env'
import type {SqlGuard} from '../../platform/integration-authority'
import type {EffectGuard} from '../../vendor/agent-base/modules/agent-door/effect-types'
import type {NativeRecord} from '../../vendor/agent-base/modules/agent-door/native-approval-record'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {digest} from '../../vendor/agent-base/modules/agent-door/execution'
import {effectOwner} from './effect-owner'
import type {OwnerPress} from './native-press-wire'

/** Reserve a verified answer, including one refused during a pause. A later unpause cannot revive it.
 * Keep only the nonce and version digests and reception time in the existing receiver inbox. */
export async function reservePress(rt:Runtime,c:OwnerPress){
 const id=await digest([c.iss,c.sub,c.jti]),now=rt.now()
 const db=rt.options.db
 const [,insert]=await db.batch([
  db.prepare("DELETE FROM integration_replays WHERE namespace='native-approval-press' AND received_at<=?").bind(now-60_000),
  db.prepare(`INSERT INTO integration_replays(namespace,id,fingerprint,envelope,received_at)
   VALUES('native-approval-press',?,?,'{}',?) ON CONFLICT(namespace,id) DO NOTHING`).bind(id,c.version,now),
 ])
 return insert.meta.changes===1
}

const standingGeneration=`SELECT json_array(count(*),count(revoked_at)) FROM agent_door_standing_approvals
 WHERE business=? AND installation=? AND surface=?`

/** Read the native and Business identities together. The same predicates protect the mark and the native write. */
export async function pressAuthority(env:Env,record:NativeRecord,sequence:number,expires:number){
 const {grant,saved}=record,{principal}=saved
 const owner=await effectOwner(env,grant.business,grant.installation)
 if(!owner||owner.owner!==grant.subject||owner.nativeOwner!==principal.person.id||!principal.consent)return null
 const scope=[grant.business,grant.installation,saved.standing?.surface??'']
 const state=await env.DB.prepare(`SELECT envelope,(${standingGeneration}) generation FROM agent_door_state
  WHERE id=1 AND local_paused=0 AND json_extract(envelope,'$.paused')=0
  AND json_extract(envelope,'$.seq')=? AND json_extract(envelope,'$.exp')*1000=? AND json_extract(envelope,'$.exp')>unixepoch()
  AND json_extract(envelope,'$.business')=? AND json_extract(envelope,'$.sub')=?`)
  .bind(...scope,sequence,expires,grant.business,grant.installation).first<{envelope:string;generation:string}>()
 if(!state)return null
 const guard:SqlGuard={sql:`${owner.guard.sql}
  AND EXISTS(SELECT 1 FROM agent_door_state d JOIN agent_door_agents a ON a.id=? AND a.revoked=0 AND a.sponsor=?
   WHERE d.id=1 AND d.local_paused=0 AND d.envelope=? AND json_extract(d.envelope,'$.exp')>unixepoch()
   AND NOT EXISTS(SELECT 1 FROM json_each(d.envelope,'$.revoked.consents') WHERE value=?)
   AND NOT EXISTS(SELECT 1 FROM json_each(d.envelope,'$.revoked.agents') WHERE value=a.id))
  AND EXISTS(SELECT 1 FROM agent_door_audit audit WHERE audit.id=? AND audit.agent=? AND json_extract(audit.row,'$.approval.id')=?
   AND json_type(audit.row,'$.tombstone') IS NULL)
  AND EXISTS(SELECT 1 FROM users WHERE id=? AND email=? COLLATE NOCASE)`,
  params:[...owner.guard.values,principal.agent.id,owner.nativeOwner,state.envelope,principal.consent,saved.decision_id,principal.agent.id,record.id,owner.nativeOwner,grant.email]}
 const generation={sql:'('+standingGeneration+')=?',params:[...scope,state.generation]}
 return {project:owner.project,guard,generation}
}

export function combine(...guards:(SqlGuard|EffectGuard|undefined)[]):SqlGuard{
 const all=guards.filter((g):g is SqlGuard|EffectGuard=>!!g)
 return {sql:all.map(g=>'('+g.sql+')').join(' AND '),params:all.flatMap(g=>'values' in g?g.values:g.params)}
}
