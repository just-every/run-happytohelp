import {HTTPException} from 'hono/http-exception'
import {hashToken} from '../../platform/auth'
import type {Env} from '../../platform/env'
import type {DeskPerson,DeskReviewer,OutsideDesk} from './contract'
import {accessSql} from '../access/gate'
import {activeSql,openDesk,sameDesk,type DeskRow} from './store'

interface Selection {person?:DeskPerson&{fingerprint:string};lost?:boolean}
const selection=(row:DeskRow):Selection=>JSON.parse(row.reviewer_json??'{}')
const fingerprint=(row:DeskRow,person:DeskReviewer)=>hashToken(JSON.stringify([row.project_id,row.account,row.access_ciphertext,person.id,person.name,person.email]))
const version=(row:DeskRow)=>hashToken(JSON.stringify([row.project_id,row.account,row.access_ciphertext,row.reviewer_json]))
const stale=()=>new HTTPException(409,{message:'The desk or colleague changed. Check the current choice and choose again.'})
function requireFreshdesk(row:DeskRow){
 if(row.vendor!=='freshdesk')throw new HTTPException(400,{message:'Only a connected Freshdesk can notify a colleague.'})
}
export async function reviewerSetting(env:Env,row:DeskRow,actor:string){
 if(!await env.DB.prepare(`SELECT 1 WHERE ${allowed}`).bind(row.project_id,actor).first())return
 const {person,lost}=selection(row)
 return {version:await version(row),current:person?{id:person.id,name:person.name}:null,lost:!!lost}
}
/** The chooser is private to the operator. A choice from another connection or before a
 * change of name or address will not match. No mailbox is accepted from a caller. */
async function choices(env:Env,row:DeskRow,actor:string){
 requireFreshdesk(row)
 if(!await env.DB.prepare(`SELECT 1 WHERE ${activeSql('?')}`).bind(row.project_id).first())
  throw new HTTPException(409,{message:'Agents are paused. Resume them before choosing a colleague.'})
 const desk=await openDesk(env,row),people=await desk.reviewers!()
 if(selection(row).person&&!await matchReviewer(env,row,people,actor))throw stale()
 return {version:await version(row),people:people&&await Promise.all(people.map(async person=>({...person,choice:await fingerprint(row,person)})))}
}
export function sameChoice(row:DeskRow){
 const same=sameDesk(row)
 return {sql:same.sql+' AND access_ciphertext=? AND reviewer_json IS ?',params:[...same.params,row.access_ciphertext,row.reviewer_json]}
}
// A staff lookup can take several seconds. Recheck the operator after that wait, including
// a custom admin whose import permission has just been removed.
const allowed=`EXISTS(${accessSql()} AND (m.role='owner' OR (m.role='admin' AND
 (mr.role_key IS NULL OR (pr.base='admin' AND EXISTS(SELECT 1 FROM json_each(pr.permissions_json) WHERE value='data.import'))))))`
export async function reviewerList(env:Env,row:DeskRow,actor:string){
 const list=await choices(env,row,actor),same=sameChoice(row)
 if(!await env.DB.prepare(`SELECT 1 FROM outside_desks WHERE ${same.sql} AND state='connected' AND ${activeSql('?')} AND ${allowed}`)
  .bind(...same.params,row.project_id,row.project_id,actor).first())throw stale()
 return list
}
/** Even turning the option off invalidates an earlier open chooser. */
const encoded=(record:Selection)=>JSON.stringify({...record,revision:crypto.randomUUID()})
export async function changeReviewer(env:Env,row:DeskRow,actor:string,given:Record<string,unknown>,record:D1PreparedStatement){
 requireFreshdesk(row)
 if(!given||given.version!==await version(row))throw stale()
 const off=given.choice===null
 if(Object.keys(given).some(key=>!['version','choice','allow_email'].includes(key))||
  !off&&(given.allow_email!==true||typeof given.choice!=='string'))
  throw new HTTPException(400,{message:'Choose one colleague from Freshdesk and confirm that they may receive the note by email.'})
 let next:Selection={}
 if(!off){
  const person=(await choices(env,row,actor)).people?.find(one=>one.choice===given.choice)
  if(!person)throw stale()
  next={person:{id:person.id,name:person.name,fingerprint:person.choice}}
 }
 const same=sameChoice(row)
 const [changed]=await env.DB.batch([env.DB.prepare(`UPDATE outside_desks SET reviewer_json=?,updated_at=? WHERE ${same.sql}
  AND (?=1 OR (state='connected' AND ${activeSql('?')}))
  AND ${allowed}`)
  .bind(encoded(next),Date.now(),...same.params,Number(off),row.project_id,row.project_id,actor),record])
 if(!changed!.meta.changes)throw stale()
}

/** A known loss of access ends the choice, including when an operator checks the list.
 * A concurrent change must not turn off a newer choice. */
async function matchReviewer(env:Env,row:DeskRow,people:DeskReviewer[]|null,actor?:string){
 const {person}=selection(row)
 if(!person)return
 const live=people?.find(one=>one.id===person.id)
 if(live&&await fingerprint(row,live)===person.fingerprint)return live
 const same=sameChoice(row)
 if(actor){
  same.sql+=' AND '+allowed
  same.params.push(row.project_id,actor)
 }
 await env.DB.prepare(`UPDATE outside_desks SET reviewer_json=?,updated_at=? WHERE ${same.sql}`)
  .bind(encoded({lost:true}),Date.now(),...same.params).run()
}

/** Check before the final ticket read. A transport failure stops the call before writing. */
export async function verifiedReviewer(env:Env,row:DeskRow,desk:OutsideDesk){
 if(!selection(row).person||!desk.reviewers)return
 return matchReviewer(env,row,await desk.reviewers())
}
