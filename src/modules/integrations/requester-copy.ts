import {ticketContactRefSql} from '../conversations/author-read'
import {realContactSql} from '../customers/no-requester'
import {livePortalContact} from '../portal/identity'
import {portalTicketScopeSql} from '../portal/company-visibility'

// The publication records who was requester when the answer was committed.
// Each claimed copy records its own contact, and a refused sibling claim
// keeps that contact in its key. Nothing here is looked up from a current
// address, route or requester. A verified mailbox merge keeps the recorded
// account and only resolves who owns it now.
const kept=(alias:string)=>`json_extract(${alias}.metadata_json,'$.is_erasing') IS NOT 1
 AND json_extract(${alias}.metadata_json,'$.is_erased') IS NOT 1
 AND NOT EXISTS(SELECT 1 FROM contact_erasures gone WHERE gone.project_id=${alias}.project_id AND gone.contact_id=${alias}.id)`
const recorded=`FROM contacts r LEFT JOIN mailbox_contact_aliases link ON link.project_id=r.project_id AND link.contact_id=r.id
 JOIN contacts owner ON owner.project_id=r.project_id AND owner.id=coalesce(link.canonical_id,r.id)
 WHERE r.project_id=p.project_id AND r.id=p.requester_id AND ${realContactSql('r')} AND ${realContactSql('owner')}
 AND (link.canonical_id IS NULL OR json_extract(r.metadata_json,'$.mailbox_canonical')=link.canonical_id)
 AND ${kept('r')} AND ${kept('owner')} AND json_extract(owner.metadata_json,'$.is_deleted') IS NOT 1`

// Follows the attempts CTE of message-mail-status.ts, correlated with its message m.
// A stopped primary records a refusal before any recipient was chosen.
const stopped=`a.owner IS NULL AND a.keyed IS NULL AND a.intent_hash IN ('consent-refused','ai-reply-mode')`
// A separate CTE keeps D1's expression depth limit for the whole status read.
export const requesterCopyCte=(events:boolean)=>`requester AS (SELECT json_object(
 'available',EXISTS(SELECT 1 ${recorded}),
 'current',(SELECT owner.id=coalesce(t.requester_id,t.contact_id) ${recorded}),
 'ref',json_extract(${ticketContactRefSql('t.id','t.project_id','p.requester_id')},'$.ref'),
 'access',EXISTS(SELECT 1 ${recorded} AND ${livePortalContact('owner')} AND ${portalTicketScopeSql('owner.id','t')}),
 'opted_out',(SELECT json_extract(person.value,'$[6][4]')=0 FROM json_each(p.audience) person WHERE json_extract(person.value,'$[0]')=p.requester_id),
 'copies',json((SELECT json_group_array(json_object('state',a.state,'primary',a.is_primary,'route',a.route${events?",'delivery',a.outcome":''}))
  FROM attempts a WHERE coalesce(a.owner,a.keyed)=p.requester_id)),
 'stopped',EXISTS(SELECT 1 FROM attempts a WHERE ${stopped}),
 'unattributed',(SELECT count(*) FROM attempts a WHERE a.owner IS NULL AND a.keyed IS NULL AND NOT (${stopped}))) evidence
 FROM notification_publications p JOIN conversations t ON t.id=p.conversation_id AND t.project_id=p.project_id
 WHERE p.kind='message' AND p.work_id=m.id AND p.project_id=m.project_id AND p.conversation_id=m.conversation_id)`
export const requesterCopySql=`(SELECT json(evidence) FROM requester)`

type Copy={state:string;primary:number;route:string|null;delivery?:'delivered'|'bounced'|null}
export type RequesterEvidence={available:number;current:number|null;ref:string|null;access:number;opted_out:number|null;copies:Copy[];stopped:number;unattributed:number}
type Audience='included'|'excluded'|'unknown'
export type RequesterCopy={audience:Audience;reason?:string;copy?:{state:string;primary:boolean;route?:string;delivery?:'delivered'|'bounced'};
 accepted?:boolean;current_requester?:boolean;ref?:string;transcript_access?:boolean;detail:string}

const unknownReason={
 not_recorded:'No publication recorded who was requester for this answer.',
 unavailable:'The requester recorded for this answer is erased or unavailable.',
 stopped:'The send stopped before any recipient was chosen.',
 multiple_copies:'More than one copy is recorded for the requester. Check each with the provider.',
 unattributed:'A copy without a recorded recipient exists, so the requester’s copy cannot be identified.',
} as const

// accepted: true only for a provider-accepted copy; false when this copy, or
// every copy of the answer, failed or was never made; absent when unknown.
export function requesterCopy(evidence:RequesterEvidence|null,live:number):RequesterCopy{
 const noneAccepted=live===0?{accepted:false}:{}
 const unknown=(reason:keyof typeof unknownReason,extra={})=>({audience:'unknown' as const,reason,...extra,...noneAccepted,
  detail:unknownReason[reason]+(live===0?' No copy of this answer was accepted for anyone.':'')})
 if(!evidence)return unknown('not_recorded')
 if(!evidence.available)return unknown('unavailable')
 const person={current_requester:!!evidence.current,...(evidence.ref?{ref:evidence.ref}:{}),transcript_access:!!evidence.access}
 const access=evidence.access?' They can read this ticket in the customer portal now.':' They cannot read this ticket in the customer portal now.'
 const now=evidence.current?'':' They are no longer the requester.'
 if(evidence.copies.length>1)return unknown('multiple_copies',person)
 const [own]=evidence.copies
 if(own){
  const copy={state:own.state,primary:!!own.primary,...(own.route?{route:own.route}:{}),...(own.delivery?{delivery:own.delivery}:{})}
  const accepted=own.state==='sent'?true:['uncertain','sending'].includes(own.state)?undefined:false
  const outcome=own.state==='sent'?own.delivery==='delivered'?'The provider accepted it and reported delivery to the receiving mail server.':own.delivery==='bounced'?'The provider accepted it and then reported a bounce.':'The provider accepted it. Delivery is unconfirmed.'
   :own.state==='uncertain'?'Its provider acceptance is unknown, for example after a lost acknowledgement. Check with the provider before resending.'
   :own.state==='sending'?'It is still being submitted.':'It was not accepted.'
  return {audience:'included',copy,...(accepted===undefined?{}:{accepted}),...person,detail:'The requester at publication had their own copy. '+outcome+now+access}
 }
 if(evidence.unattributed)return unknown('unattributed',person)
 if(evidence.stopped&&!evidence.opted_out)return unknown('stopped',person)
 const reason=evidence.opted_out?'opted_out':'not_selected'
 return {audience:'excluded',reason,accepted:false,...person,
  detail:(evidence.opted_out?'The requester at publication had email notices turned off, so no copy was addressed to them.':'No copy was addressed to the requester at publication.')+now+access}
}
