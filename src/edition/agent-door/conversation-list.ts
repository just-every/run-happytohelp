import type {Env} from '../../platform/env'
import {hashToken} from '../../platform/auth'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {memberAccess} from '../../modules/access/gate'
import {currentGrant} from './local-credentials'
import {actorFor,redacted} from './read'
import {issueSql,visibleTicketSql,waitingTurnSql} from './waiting-turn'

type ListArgs={q?:string;needs_reply?:boolean;cursor?:string;limit?:number}
type Frontier={id:string;revision:number;ticket_version:number;needs_reply_message_id:string|null}
const restart=():never=>{throw new ToolRefusal('queue_restart_required','Discard prior pages and start again without a cursor.')}

// The cursor contains no text, identities or authority. Validate the entire
// consumed prefix, since a mutable sort key can jump over a keyset boundary
// without moving the boundary row itself.
async function continuation(scope:unknown,rows:Frontier[]){
 const keys=rows.map(r=>[r.id,r.revision,r.ticket_version,r.needs_reply_message_id])
 return 'v1.'+keys.length+'.'+await hashToken(JSON.stringify([scope,keys]))
}

export async function conversationList(env:Env,ctx:ToolContext,args:ListArgs){
 const actor=await actorFor(env,ctx)
 let targets:string|null=null
 if(ctx.clientId?.startsWith('edition:')){
  const grant=await currentGrant(env,ctx.clientId.slice(8))
  if(!grant||grant.principal_id!==ctx.person.id||grant.project_id!==actor.projectId)throw new ToolRefusal('insufficient_scope')
  targets=grant.targets
 }
 const access=await memberAccess(env.DB,actor.projectId,actor.id)
 if(!access)throw new ToolRefusal('not_found')
 const {q='',needs_reply=false,limit=100,cursor}=args
 const scope=[ctx.origin,ctx.seed,ctx.grant?.business,ctx.grant?.installation,actor.projectId,actor.id,
  access.key,access.ticketScope,ctx.door,ctx.agent.id,ctx.clientId,ctx.consent,
  [...ctx.scopes].sort(),targets,q,needs_reply,limit]
 const offset=cursor===undefined?0:Number(/^v1\.([1-9]\d{0,14})\.[0-9a-f]{64}$/.exec(cursor)?.[1])
 if(!Number.isSafeInteger(offset)||offset%limit!==0)restart()
 const source=`FROM conversations c WHERE ${visibleTicketSql}
  AND (? IS NULL OR 'projects/'||c.project_id||'/conversations/'||c.id IN (SELECT value FROM json_each(?)))
  ${needs_reply?'AND needs_reply_message_id IS NOT NULL':''}
  ORDER BY c.updated_at DESC,c.id`
 const params=[actor.projectId,q,actor.id,targets,targets]
 // One D1 snapshot for verification and the next page. Only this page
 // hydrates ticket details. Look ahead through the same visibility filter.
 const page=env.DB.prepare(`SELECT page.*,turn.created_at waiting_since,turn.revision needs_reply_message_revision
  FROM (SELECT ${issueSql},c.updated_at,
   (SELECT count(*) FROM conversation_notes n WHERE n.conversation_id=c.id) note_count,
   ${waitingTurnSql} needs_reply_message_id ${source} LIMIT ? OFFSET ?) page
  LEFT JOIN messages turn ON turn.id=page.needs_reply_message_id AND turn.conversation_id=page.id AND turn.project_id=?
  ORDER BY page.updated_at DESC,page.id`).bind(...params,limit+1,offset,actor.projectId)
 const prefix=env.DB.prepare(`SELECT c.id,c.revision,c.ticket_version,${waitingTurnSql} needs_reply_message_id
  ${source} LIMIT ?`).bind(...params,offset)
 const [prior,current]=await env.DB.batch<Frontier>([prefix,page])
 if(cursor!==undefined&&(prior.results.length!==offset||cursor!==await continuation(scope,prior.results)))restart()
 const conversations=current.results.slice(0,limit)
 const next_cursor=current.results.length>limit?await continuation(scope,[...prior.results,...conversations]):null
 return redacted({conversations,next_cursor})
}
