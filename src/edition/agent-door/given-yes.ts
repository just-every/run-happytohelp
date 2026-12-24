import type {SqlGuard} from '../../platform/integration-authority'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {activeStanding,type StandingRow} from '../../vendor/agent-base/modules/agent-door/standing'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {publicationReads} from './publication-standing'

/** The lasting yes in force for the kind that a waiting request is the first ask of. The owner gave it on another request, so his
 * answer to this one covers these words alone. */
export async function givenYes(rt:Runtime,saved:SavedApproval):Promise<StandingRow|null>{
 const {standing,principal}=saved,{grant}=principal
 return standing&&grant?activeStanding({...rt,options:{...rt.options,db:publicationReads(rt.options.db)}},standing.surface,
  grant.business,grant.installation,{owner:grant.subject,nativeOwner:principal.person.id}):null
}
/** It still stands. For the mark and again for the write: taking it back in between refuses either. */
export const stillGiven=({id,until}:StandingRow):SqlGuard=>({
 sql:`EXISTS(SELECT 1 FROM agent_door_standing_approvals WHERE id=? AND revoked_at IS NULL)${until?" AND date('now')<=?":''}`,
 params:[id,...until?[until]:[]]})

/** The count of lasting yeses (press-authority.ts) as it was just before this one. The door itself makes room in the same step for one
 * whose last day had passed or that was never confirmed; nobody took that back. */
export async function countBefore(db:D1Database,{id,business,installation,surface}:StandingRow,now:string){
 const others=`FROM agent_door_standing_approvals WHERE business=? AND installation=? AND surface=? AND id<>?`,scope=[business,installation,surface,id]
 const last=await db.prepare(`SELECT revoked_by='system:publication-unconfirmed' OR revoked_by='system:ended'
   AND (SELECT json_extract(yes.approvals,'$[#-1].until') FROM agent_door_approvals yes WHERE yes.id=granted_by_approval)<substr(revoked_at,1,10) AS room
  ${others} ORDER BY revoked_at DESC LIMIT 1`).bind(...scope).first<{room:number|null}>()
 const [given,ended]=JSON.parse(now) as [number,number]
 return JSON.stringify([given-1,ended-Number(!!last?.room)])
}
