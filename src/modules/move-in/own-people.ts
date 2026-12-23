import type {Env} from '../../platform/env'
import {contactWritableSql} from '../../platform/contact-state'
import type {SourceRecord} from '../import-kit/src/types'
import {mailboxProofSql} from '../identity/mailbox'
import {emailKey} from './contact-keys'
import {nativeId} from './readers/common'
import type {Run} from './types'

/** People of a Zendesk file who are already here, because they first wrote here or in both services: Zendesk person to
 * the person here. Their tickets come to that person, and the person stays exactly as this workspace has them.
 *
 * Whoever holds a conversation here can read it, in the chat or the portal. So an address joins only when something
 * proves that it belongs to the person here: a mail that passed its sender check, a sign-in or a signed widget. An
 * address that somebody typed proves nothing, or a visitor who typed another's address would be handed their tickets.
 * Two people who both proved it, and an address of the team's own, join nobody. A person blocked here stays blocked. */
export async function peopleHere(env:Env,run:Run,users:SourceRecord[]):Promise<Map<string,string>>{
 const project=run.project_id,here=new Map<string,string>(),wanted:{user:string;own:string;email:string|null;marked:string|null}[]=[]
 for(const {sourceId,payload} of users){
  const person=payload as any
  if(person?.role!=='end-user')continue
  const email=typeof person.email==='string'&&person.email.trim()?emailKey(project,person.email):null,marked=email===null&&typeof person.external_id==='string'?/^happytohelp:(.{1,300})$/i.exec(person.external_id.trim())?.[1]??null:null
  if(email||marked)wanted.push({user:sourceId,own:nativeId(project,'zendesk','contact',sourceId),email,marked})
 }
 for(let start=0;start<wanted.length;start+=100){
  // Somebody an earlier file brought from Zendesk is held under their Zendesk number, and stays there. A person
  // without any address is known by the mark that the copy in Zendesk carries, which only its team can write.
  const rows=(await env.DB.prepare(`SELECT json_extract(w.value,'$.user') user,min(p.id) contact FROM json_each(?2) w
   CROSS JOIN contacts p ON p.id IN (SELECT k.contact_id FROM move_in_contact_keys k WHERE k.project_id=?1 AND k.email_digest=json_extract(w.value,'$.email') UNION ALL SELECT json_extract(w.value,'$.marked'))
   WHERE p.project_id=?1 AND ${contactWritableSql('p')} AND coalesce(json_extract(p.metadata_json,'$.is_deleted'),0)!=1
   AND (json_extract(w.value,'$.marked') IS NOT NULL AND p.email IS NULL OR json_extract(w.value,'$.email') IS NOT NULL AND ${mailboxProofSql('p')})
   AND NOT EXISTS(SELECT 1 FROM contacts mine WHERE mine.id=json_extract(w.value,'$.own') AND mine.project_id=?1)
   AND NOT EXISTS(SELECT 1 FROM memberships team JOIN users teammate ON teammate.id=team.user_id WHERE team.project_id=?1 AND lower(trim(teammate.email))=lower(trim(p.email)))
   GROUP BY 1 HAVING count(DISTINCT p.id)=1`).bind(project,JSON.stringify(wanted.slice(start,start+100))).all<{user:string;contact:string}>()).results
  for(const row of rows)here.set(row.user,row.contact)
 }
 return here
}
