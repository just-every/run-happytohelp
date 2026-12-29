import type {Env} from '../../platform/env'
import {UNKNOWN} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {hasEnded} from '../../vendor/agent-base/modules/agent-door/standing-end'
import {isKind} from './answer-kind-names'
import {isAddress} from './address-yes'
import {ARTICLE,WORKFLOW_NOTICE} from './customer-kinds'
import {heldNoticeYes} from './notice-standing'

const day=(value:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(value))
/** A lasting yes counts from the moment it is given, also when the reply it was given on could then not be sent. The page and the JSON
 * of that request say so, because it otherwise reads as if nothing had come of the yes. One for articles counts only once its article is out. */
export async function withLastingYes(env:Env,id:string,response:Response){
 if(!response.ok)return response
 const yes=await env.DB.prepare(`SELECT s.id,s.surface,json_extract(a.approvals,'$[#-1].until') until,json_extract(a.result,'$.code')=? unknown FROM agent_door_approvals a JOIN agent_door_standing_approvals s ON s.granted_by_approval=a.id
  WHERE a.id=? AND a.state='refused' AND s.revoked_at IS NULL AND s.surface<>?`).bind(UNKNOWN,id,ARTICLE).first<{id:string;surface:string;until:string|null;unknown:number|null}>()
 if(!yes||hasEnded(yes,Date.now()))return response
 const words=yes.surface===WORKFLOW_NOTICE?heldNoticeYes:`${yes.unknown?'Your yes to later ones':'Nothing was sent, but your yes to later ones'}${isKind(yes.surface)?' of this kind':isAddress(yes.surface)?' to this address':''} counts${yes.until?` until ${day(yes.until)}`:''}: your manager does not ask you again for them.`,url='/agents/standing/'+encodeURIComponent(yes.id)
 if(!response.headers.get('content-type')?.startsWith('text/html')){
  const body=await response.json() as {approval?:object}
  if(body.approval)Object.assign(body.approval,{lasting_yes:{words,url}})
  return Response.json(body,response)
 }
 return new Response((await response.text()).replace('<details><summary>Details',found=>`<p data-lasting-yes>${words} <a href="${url}">See it or take it back</a></p>${found}`),response)
}
