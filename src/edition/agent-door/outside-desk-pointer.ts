import type {Env} from '../../platform/env'
import type {MemberAccess} from '../../modules/access/gate'
import {lastLook} from '../../modules/outside-desk/report'
import {activeSql,vendorName,type DeskRow} from '../../modules/outside-desk/store'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {isOwnKeyAgent} from '../../vendor/agent-base/modules/agent-door/own-keys'
import {ANSWER_TOOL,LIST} from './outside-desk-names'
import {maySeeDesk} from './outside-desk-shared'

export const outsideDeskSchema={type:'object',description:`Only while the company keeps a Zendesk or Freshdesk beside HappyToHelp. Customers can wait there without being in this answer: ${LIST} names them. saved_waits counts the tickets that the last looks found waiting there, null before the first look. It is absent when you may not read that desk.`,
 properties:{desk:{type:'string'},saved_waits:{type:['integer','null']},meaning:{type:'string'}},required:['desk','meaning'],additionalProperties:false}

/** An agent that reads only the tickets kept here would say that nobody waits while customers wait in the desk the company keeps. So
 * what it reads first names that desk. An application connected by a workspace key learns of no ticket but its own, and hears nothing.
 * No time of a look: a read is compared with itself before it is answered, and that time moves every minute. */
export async function outsideDeskPointer(env:Env,ctx:ToolContext,access:MemberAccess,projectId:string){
 if(ctx.clientId?.startsWith('edition:')||!ctx.consent&&!isOwnKeyAgent(ctx.agent.id))return {}
 const row=await env.DB.prepare(`SELECT d.vendor,d.state,d.looked_at,d.before_json,d.look_error,(${activeSql('d.project_id')}) active,
   (SELECT count(*) FROM outside_tickets t WHERE t.project_id=d.project_id AND t.state='waiting') waits FROM outside_desks d WHERE d.project_id=?`)
  .bind(projectId).first<Pick<DeskRow,'vendor'|'state'|'looked_at'|'before_json'|'look_error'>&{active:number;waits:number}>()
 if(!row)return {}
 const desk=vendorName[row.vendor],kept=`The company also keeps ${desk}. Customers can wait there without being in happytohelp.conversations.list.`
 if(!maySeeDesk(ctx,access)||!ctx.scopes.includes(LIST))return {outside_desk:{desk,meaning:`${kept} You may not read that desk. Say so before you say who waits. The owner can look there, or give you access to ${LIST}.`}}
 const offer=isOwnKeyAgent(ctx.agent.id)&&ctx.scopes.includes(ANSWER_TOOL)&&row.active
  ?' When first offering drafts for the owner to approve, say “You can review the drafts together on one page and choose which replies, if any, to send.” Use outside_desk.answer with ask_owner to hold each for review. A private note in '+desk+' does not appear on that page. Offer any sheet edits separately.':''
 const looked=lastLook(row)!==null
 const trouble=row.state!=='connected'?` ${desk} no longer accepts the connection, so what is saved can be old. The owner connects it again on the page Your help desk.`
  :!row.active?' HappyToHelp is not looking there now, so what is saved can be old.'
  :!looked?' HappyToHelp has not finished a first look there, so who waits is not known yet.'
  :row.look_error?' The last look there failed, so what is saved can be old.':''
 return {outside_desk:{desk,saved_waits:looked?row.waits:null,meaning:`${kept} Call ${LIST} before you say who waits. Check owed and reply_checks on the ordinary list even when the saved wait count is zero.${trouble}${offer}`}}
}
