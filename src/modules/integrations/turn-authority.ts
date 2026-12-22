import {createHash} from 'node:crypto'
import {trust as businessTrust} from '../../vendor/agent-base/modules/business-settings/validation'
import type {Env} from '../../platform/env'
import type {Trust} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {installationTrust,isManagedInstallation} from '../../edition/agent-door/trust'
import {sponsorNativeOwner} from '../../edition/agent-door/owner-claim-status'
import {workspaceFactorMetSql} from '../identity/two-factor/workspace-policy'
import {realContactSql} from '../customers/no-requester'
import {mailService,rerSelected} from './rer-mail-contract'

/** Why an installation reports no counts, in words an agent can act on. */
const offWords={
 test_installation:'This is a local, demo or test installation. It never reports counts.',
 business_not_connected:'This installation is not connected to a Business.',
 no_business_mail:'The Business’s mail sender is not set here. Deploy with the settings and key from mail.sender. Another mail provider cannot report counts.',
 mailbox_key:'This installation uses the customer mailbox key from mail.mailbox. The Business does not accept counts with that key yet. Do not replace the key: customer mail needs it.',
 business_not_running:'The Business is stopped, paused or disconnected here, or its signed settings and policy are missing or out of date.',
 workspace_not_linked:'The Business is not linked to a workspace owned by the same person here.',
 owner_two_factor:'The workspace requires two-factor sign-in and its owner has not set it up.',
 workspace_excluded:'The linked workspace is a demo, test or training workspace, or it is suspended or deleted.',
 refused_by_business:'The Business refused the last report: it was stopped, or this mail key was replaced or revoked. Counting resumes after Resume or a deploy with the current key.',
}
type Off=keyof typeof offWords
interface Door {url:URL;hosted:boolean;trust:Trust;binding:string}

/** The one address for this installation's counts. The mail key decides which Business a report belongs to, so the
 * address follows the kind of key: a hosted installation's own, or the sender the Business issued for this tool. */
function reportingDoor(env:Env):Door|{off:Off}{
 if(env.H2H_LOCAL==='true'||env.RER_DEMO==='1'||env.ENABLE_SYNTHETIC_EVALUATION==='true')return {off:'test_installation'}
 try{
  const origin=String(env.APP_ORIGIN??''),trust=installationTrust(env,origin)
  if(!trust)return {off:'business_not_connected'}
  const business=businessTrust(String(env.RER_BUSINESS_TRUST))
  if(business.issuer!==trust.issuer||business.audience!==origin||business.subject!==trust.installationId)return {off:'business_not_connected'}
  if(!rerSelected(env)||env.MAIL_PROVIDER!=='rer'||!/^[A-Za-z0-9_-]{40,100}$/.test(env.MAIL_API_KEY??''))return {off:'no_business_mail'}
  const relay=mailService(env.MAIL_RELAY_URL).href,mailbox=relay===trust.issuer+'/api/managed-mail/happytohelp/v1/send'
  if(!mailbox&&relay!==trust.issuer+'/api/managed-mail/send')return {off:'no_business_mail'}
  const hosted=isManagedInstallation(env)
  if(mailbox&&!hosted)return {off:'mailbox_key'}
  const url=new URL(hosted?`/api/installations/${encodeURIComponent(trust.installationId)}/events`:'/api/managed-mail/events',trust.issuer)
  return {url,hosted,trust,binding:createHash('sha256').update(JSON.stringify([url.href,env.MAIL_API_KEY])).digest('hex')}
 }catch{return {off:'business_not_connected'} }
}

const signed=(document:string,name:string)=>`json_extract(${document},'$.${name}')`
/** One row: the linked workspace, the exact signed state a count is made under, and why counting is off (NULL when on).
 * A refusal blocks only the signed state it answered, so Resume starts counting again without a deploy. */
function standingSql(env:Env,{binding,trust}:Door){
 const owner=sponsorNativeOwner(env)
 return {sql:`SELECT project_id,json_array(rev,jti,report_binding,native_id,seq) authority,CASE
   WHEN running IS NOT 1 THEN 'business_not_running'
   WHEN native_id IS NULL THEN 'workspace_not_linked'
   WHEN NOT factor_met THEN 'owner_two_factor'
   WHEN excluded THEN 'workspace_excluded'
   WHEN EXISTS(SELECT 1 FROM customer_turn_blocks WHERE binding=report_binding) THEN 'refused_by_business' END off
  FROM (SELECT link.project_id,native.id native_id,bs.rev,${signed('bs.document','jti')} jti,${signed('d.envelope','seq')} seq,
    here.binding||':'||bs.rev||':'||${signed('d.envelope','seq')} report_binding,
    bs.stopped=0 AND bs.rev>0 AND bs.owner_id=${signed('bs.document','owner_id')} AND ${signed('bs.document','detached')} IS NOT 1
     AND d.local_paused=0 AND ${signed('d.envelope','paused')}=0 AND ${signed('d.envelope','document')} IS NOT NULL
     AND ${signed('d.envelope','exp')}>unixepoch() AND ${signed('d.envelope','business')}=${signed('bs.document','business')}
     AND ${['bs.document','d.envelope'].map(from=>`${signed(from,'iss')}=here.issuer AND ${signed(from,'aud')}=here.origin AND ${signed(from,'sub')}=here.installation`).join(' AND ')} running,
    ${workspaceFactorMetSql('link.project_id','native.id')} factor_met,
    ${['is_demo','is_synthetic'].map(flag=>`${signed('ps.settings_json',flag)} IS 1`).join(' OR ')}
     OR ${['deleted_at','suspended_at'].map(field=>`${signed('ps.settings_json',field)} IS NOT NULL`).join(' OR ')}
     OR EXISTS(SELECT 1 FROM training_workspaces WHERE project_id=link.project_id) excluded
   FROM (SELECT ? binding,? issuer,? origin,? installation) here
   LEFT JOIN (SELECT rev,stopped,owner_id,CASE WHEN json_valid(document) THEN document END document FROM bs_settings WHERE singleton=1) bs ON true
   LEFT JOIN (SELECT local_paused,CASE WHEN json_valid(envelope) THEN envelope END envelope FROM agent_door_state WHERE id=1) d ON true
   LEFT JOIN h2h_business_project link ON link.singleton=1
   LEFT JOIN (${owner.sql}) native ON native.id=link.owner_user_id AND native.email=${signed('bs.document','email')} COLLATE NOCASE
   LEFT JOIN project_settings ps ON ps.project_id=link.project_id)`,
  params:[binding,trust.issuer,trust.appOrigin,trust.installationId,...owner.params]}
}

const personal=['is_erasing','is_erased','is_deleted','is_demo','is_synthetic','is_test']
/** Both admission and the dispatch claim evaluate this against the exact message m. The signed Business settings and
 * policy, the linked workspace and the Business's own mail key must all agree. No one of them turns counting on. */
export function turnAuthority(env:Env){
 const door=reportingDoor(env)
 if('off' in door)return {sql:'NULL',params:[] as string[],url:null}
 const standing=standingSql(env,door)
 return {url:door.url,params:standing.params,sql:`SELECT standing.authority FROM (${standing.sql}) standing
   JOIN conversations c ON c.project_id=m.project_id AND c.id=m.conversation_id
   JOIN contacts author ON author.project_id=m.project_id AND author.id=m.actor_id
   JOIN contacts requester ON requester.project_id=m.project_id AND requester.id=c.contact_id
   WHERE standing.off IS NULL AND standing.project_id=m.project_id
   AND m.erased_at IS NULL AND m.actor_role='contact' AND ${realContactSql('author')}
   AND NOT EXISTS(SELECT 1 FROM move_in_message_sources src WHERE src.message_id=m.id)
   AND NOT EXISTS(SELECT 1 FROM legacy_import_state src WHERE src.target_table='messages' AND src.target_key=m.id)
   ${['author','requester'].map(person=>'AND ('+personal.map(flag=>`${signed(person+'.metadata_json',flag)} IS NOT 1`).join(' AND ')+')').join(' ')}
   AND NOT EXISTS(SELECT 1 FROM contact_erasures e WHERE e.project_id=m.project_id AND e.contact_id IN (author.id,requester.id))`}
}

/** Whether new customer turns are counted in the Business now, for an agent to read. No key, address or identity. */
export async function turnReporting(env:Env){
 const off=(reason:Off)=>({state:'off',reason,explanation:offWords[reason]})
 const door=reportingDoor(env)
 if('off' in door)return off(door.off)
 const {hosted}=door,{sql,params}=standingSql(env,door)
 const standing=await env.DB.prepare(sql).bind(...params).first<{off:Off|null}>()
 if(standing?.off)return off(standing.off)
 return {state:'on',reason:null,explanation:'New tickets and customer replies are counted in the Business within a few minutes. '+
  (hosted?'Read them with product.events and this app’s installation_id. read_handover does not show them for an app hosted by Run Edit Run.':
   'read_handover shows the latest of each. product.events gives daily counts.')}
}
