import {createHash} from 'node:crypto'
import {trust as businessTrust} from '../../vendor/agent-base/modules/business-settings/validation'
import type {Env} from '../../platform/env'
import {installationTrust,isManagedInstallation} from '../../edition/agent-door/trust'
import {sponsorNativeOwner} from '../../edition/agent-door/owner-claim-status'
import {workspaceFactorMetSql} from '../identity/two-factor/workspace-policy'
import {realContactSql} from '../customers/no-requester'
import {mailService,rerSelected} from './rer-mail-contract'

const off={sql:'NULL',params:[] as string[],url:null}

// Both admission and the dispatch claim evaluate this against the exact
// message m. An agent bearer, contact session or mail setting alone cannot
// activate reporting. Never derive the destination from an incoming request.
export function turnAuthority(env:Env){
 try{
  // There is no installation-bound measurement grant in mail setup.
  // A deployment must independently restrict reporting to a previously
  // authorized Business sender and workspace. No setup path sets this.
  const restriction=env.H2H_TURN_REPORTING
  if(typeof restriction!=='string'||!env.RER_VERSION?.id||!isManagedInstallation(env)||
   env.H2H_LOCAL==='true'||env.RER_DEMO==='1'||env.ENABLE_SYNTHETIC_EVALUATION==='true'||
   !rerSelected(env)||env.MAIL_PROVIDER!=='rer'||env.RER_MAILBOX_ID||env.H2H_RER_MAIL_VERSION||
   !env.MAIL_API_KEY||!/^[A-Za-z0-9_-]{40,100}$/.test(env.MAIL_API_KEY)||!env.MAIL_FROM?.trim())return off
  const origin=String(env.APP_ORIGIN??''),trust=installationTrust(env,origin)
  const relay=mailService(env.MAIL_RELAY_URL)
  if(!trust||relay.href!==trust.issuer+'/api/managed-mail/send')return off
  const pin=JSON.parse(restriction)
  if(pin.allow!==true||Object.keys(pin).length!==8||pin.installation!==trust.installationId||pin.origin!==origin||pin.issuer!==trust.issuer||
   typeof pin.project!=='string'||typeof pin.business!=='string'||!Number.isSafeInteger(pin.until)||
   pin.sender_sha256!==createHash('sha256').update(env.MAIL_API_KEY).digest('hex'))return off
  const binding=createHash('sha256').update(JSON.stringify([restriction,env.RER_VERSION.id,env.RER_BUSINESS_TRUST,
   env.RER_OWNER_CLAIM_PUBLIC_KEYS])).digest('hex')
  const business=businessTrust(String(env.RER_BUSINESS_TRUST))
  if(business.issuer!==trust.issuer||business.audience!==origin||business.subject!==trust.installationId)return off
  const owner=sponsorNativeOwner(env)
  return {binding,url:new URL('/api/managed-mail/events',relay),sql:`SELECT json_array(bs.rev,json_extract(bs.settings,'$.jti'),?,native.id,d.seq) FROM
   (SELECT *,CASE WHEN json_valid(document) THEN document END AS settings FROM bs_settings) bs
   JOIN (${owner.sql}) native ON native.email=json_extract(bs.settings,'$.email') COLLATE NOCASE
   JOIN h2h_business_project link ON link.singleton=1 AND link.owner_user_id=native.id AND link.project_id=m.project_id
   JOIN (SELECT *,json_extract(envelope,'$.seq') seq FROM agent_door_state WHERE id=1 AND local_paused=0) d
   JOIN conversations c ON c.project_id=m.project_id AND c.id=m.conversation_id
   JOIN contacts author ON author.project_id=m.project_id AND author.id=m.actor_id
   JOIN contacts requester ON requester.project_id=m.project_id AND requester.id=c.contact_id
   LEFT JOIN project_settings ps ON ps.project_id=m.project_id
   WHERE (bs.singleton=1 AND bs.stopped=0 AND bs.rev>0 AND bs.owner_id=json_extract(bs.settings,'$.owner_id')
   AND json_extract(bs.settings,'$.iss')=? AND json_extract(bs.settings,'$.aud')=? AND json_extract(bs.settings,'$.sub')=?
   AND json_extract(bs.settings,'$.detached') IS NOT 1
   AND json_extract(bs.settings,'$.business')=? AND m.project_id=? AND unixepoch()<?
   AND NOT EXISTS(SELECT 1 FROM customer_turn_blocks WHERE binding=?)
   ) AND (d.seq IS NOT NULL AND CASE WHEN json_valid(d.envelope) THEN
    json_extract(d.envelope,'$.paused')=0 AND json_extract(d.envelope,'$.document') IS NOT NULL
    AND json_extract(d.envelope,'$.exp')>unixepoch()
    AND json_extract(d.envelope,'$.business')=json_extract(bs.settings,'$.business')
    AND json_extract(d.envelope,'$.iss')=json_extract(bs.settings,'$.iss')
    AND json_extract(d.envelope,'$.aud')=json_extract(bs.settings,'$.aud')
    AND json_extract(d.envelope,'$.sub')=json_extract(bs.settings,'$.sub') END
   ) AND (${workspaceFactorMetSql('m.project_id','native.id')}
   AND json_extract(ps.settings_json,'$.is_demo') IS NOT 1 AND json_extract(ps.settings_json,'$.is_synthetic') IS NOT 1
   AND json_extract(ps.settings_json,'$.deleted_at') IS NULL AND json_extract(ps.settings_json,'$.suspended_at') IS NULL
   AND NOT EXISTS(SELECT 1 FROM training_workspaces WHERE project_id=m.project_id)
   AND m.erased_at IS NULL AND m.actor_role='contact' AND ${realContactSql('author')}
   AND NOT EXISTS(SELECT 1 FROM move_in_message_sources src WHERE src.message_id=m.id)
   AND NOT EXISTS(SELECT 1 FROM legacy_import_state src WHERE src.target_table='messages' AND src.target_key=m.id)
   ) ${['author','requester'].map(a=>'AND ('+['is_erasing','is_erased','is_deleted','is_demo','is_synthetic','is_test'].map(flag=>
    `json_extract(${a}.metadata_json,'$.${flag}') IS NOT 1`).join(' AND ')+')').join(' ')}
   AND NOT EXISTS(SELECT 1 FROM contact_erasures e WHERE e.project_id=m.project_id AND e.contact_id IN (author.id,requester.id))`,
   params:[binding,...owner.params,trust.issuer,origin,trust.installationId,pin.business,pin.project,pin.until,binding]}
 }catch{return off}
}
