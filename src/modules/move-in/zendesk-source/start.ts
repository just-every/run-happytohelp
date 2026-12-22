import type {Env} from '../../../platform/env'
import {followOf} from '../follow-authority'
import type {ImportActor} from '../routes'
import {enqueuePull} from './notify'
import {json,latestPulls} from './pull-store'

/** The agent's first pull reads the tickets that changed there in these days, so that a large account's waiting customers
 * are here within the hour. The date stays beside the cursors as `since` until the owner's own pull reads the whole account. */
const FIRST_DAYS=90

/** Start the workspace's one pull. It begins where the last applied pull stopped, so it reads only what is new or changed.
 * The agent's pull reads tickets first and ends there when none changed: people come with their tickets, and it leaves
 * articles and people without a ticket to the owner's own pull.
 *
 * Once a pulled batch was undone, the owner's next pull reads the whole account again, which brings back what the undo
 * took out. The agent's pull never brings back by itself what somebody took out: it goes on from where the last one
 * stopped and leaves the whole reading to the owner. */
export async function startPull(env:Env,actor:ImportActor,subdomain:string,records:(id:string,repeat:boolean)=>D1PreparedStatement[]=()=>[]):Promise<{id:string;started:boolean}>{
 const previous=(await latestPulls(env,actor.project_id,20)).results
 const running=previous.find(p=>!['applied','abandoned'].includes(p.state));if(running)return {id:running.id,started:false}
 const base=previous.find(p=>p.subdomain===subdomain&&p.state==='applied'&&p.resume_json),resume=json<Record<string,unknown>>(base?.resume_json,{})
 const undone=!!base&&(!!resume.undone||!!await env.DB.prepare("SELECT 1 FROM move_in_zendesk_pulls p CROSS JOIN move_in_zendesk_pull_runs pr ON pr.pull_id=p.id CROSS JOIN move_in_runs r ON r.id=pr.run_id WHERE p.project_id=? AND p.subdomain=? AND r.state NOT IN ('ready','completed','erased') AND r.updated_at>=? LIMIT 1").bind(actor.project_id,subdomain,base.created_at).first())
 const follows=!!followOf(actor.session_hash),since=Math.floor(Date.now()/1000)-FIRST_DAYS*86400
 const start=JSON.stringify(follows?base?{...resume,...(undone?{undone}:{})}:{since}:undone||resume.since?{}:resume)
 const id=crypto.randomUUID(),now=Date.now()
 try{await env.DB.batch([env.DB.prepare("INSERT INTO move_in_zendesk_pulls(id,project_id,actor_id,session_hash,subdomain,state,phase,start_json,created_at,updated_at) VALUES(?,?,?,?,?,'pulling',?,?,?,?)").bind(id,actor.project_id,actor.actor_id,actor.session_hash,subdomain,follows?'tickets':'fields',start,now,now),...records(id,start!=='{}')])}
 catch(error){
  // Somebody else started one in the same moment: there is one pull at a time.
  const won=(await latestPulls(env,actor.project_id,1)).results.find(p=>!['applied','abandoned'].includes(p.state));if(won)return {id:won.id,started:false}
  throw error
 }
 await enqueuePull(env,{id,project_id:actor.project_id})
 return {id,started:true}
}
