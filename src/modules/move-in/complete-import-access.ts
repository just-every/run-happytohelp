import type {Context} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv} from '../../platform/env'
import {enforceRole,memberAccess} from '../access/gate'
import {importActor} from './routes'

/** A whole-workspace import view (its census, progress and source ids) needs the import permission and a role no
 * ticket or article selection narrows; base owner/admin membership alone is not enough. */
export async function completeImportActor(c:Context<AppEnv>){
 const actor=await importActor(c)
 await enforceRole(c,c.get('actor'),'data.import')
 const access=await memberAccess(c.env.DB,actor.project_id,actor.actor_id)
 if(!access||!access.permissions.has('data.import')||access.ticketScope!==null||access.knowledgeArticleIds!==null)throw new HTTPException(403)
 return actor
}
