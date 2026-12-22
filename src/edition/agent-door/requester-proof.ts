import type {Env} from '../../platform/env'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index.ts'
import {contactWritableSql} from '../../platform/contact-state'
import {mailboxProofSql,portalMailboxSql,signedMailboxSql} from '../../modules/identity/mailbox'
import {typedAddressSql} from '../../modules/integrations/inbound-authority'
import {consumedReplyGrantSql} from '../../modules/integrations/notice-address-proof'
import {apiRequestChannel} from '../../modules/integrations/notification-recipients'
import {actorFor} from './read'

type Basis='portal'|'widget'|'mail'|'typed'|'form'|'form_answered'|'unauthenticated_mail'|'imported'|'recorded'
interface Row {id:string;name:string|null;email:string|null;channel:string;basis:Basis}

const facts:Record<Basis,{verified:boolean;basis:string;detail:string}>={
 portal:{verified:true,basis:'signed_in_session',detail:'The customer signed in to the customer portal with this address.'},
 widget:{verified:true,basis:'signed_in_session',detail:'Your website signed this customer in to the widget with this address.'},
 mail:{verified:true,basis:'authenticated_mail',detail:'The customer wrote from this address in mail that passed sender authentication.'},
 typed:{verified:false,basis:'typed',detail:'Someone typed this address in the widget. Nothing proves it is theirs.'},
 form:{verified:false,basis:'typed',detail:'Someone typed this address into another tool’s form. Nothing proves it is theirs.'},
 form_answered:{verified:false,basis:'typed',detail:'Someone typed this address into another tool’s form. Its mailbox has answered this ticket, which confirms it for this ticket only.'},
 unauthenticated_mail:{verified:false,basis:'unauthenticated_mail',detail:'Mail named this address as its sender without passing authentication. Nothing proves who sent it.'},
 imported:{verified:false,basis:'imported',detail:'This address came with imported records. Nothing here proves it belongs to this customer.'},
 recorded:{verified:false,basis:'recorded',detail:'This address was entered on the customer record. Nothing here proves it belongs to this customer.'},
}
const handedOver=' This request came through another tool’s form, which does not prove who sent it.'
const none={address:null,verified:false,basis:'no_address',detail:'No email address is recorded for this customer.'}

// mailboxProofSql is the only rule that verifies. The arms below it name which evidence it accepted, or why it did not.
const basisSql=`CASE WHEN ${mailboxProofSql('ct')} THEN CASE WHEN ${portalMailboxSql('ct')} THEN 'portal' WHEN ${signedMailboxSql('ct')} THEN 'widget' ELSE 'mail' END
 WHEN json_extract(ct.metadata_json,'$.unverified_sender')=1 OR json_extract(ct.metadata_json,'$.unusable_from')=1 OR ct.id=c.id AND c.ticket_source='email_review' THEN 'unauthenticated_mail'
 WHEN json_extract(ct.metadata_json,'$.email_unproven')=1 THEN 'typed'
 WHEN ${typedAddressSql('ct')} THEN CASE WHEN ${consumedReplyGrantSql('ct','c.id')} THEN 'form_answered' ELSE 'form' END
 WHEN EXISTS(SELECT 1 FROM move_in_origins origin WHERE origin.project_id=ct.project_id AND origin.target_kind='contact' AND origin.target_id=ct.id)
  OR EXISTS(SELECT 1 FROM legacy_import_state imported WHERE imported.target_table='contacts' AND imported.target_key=ct.id) THEN 'imported'
 ELSE 'recorded' END`

/** Who the ticket’s requester is and whether their address is proven, for a grant that may read customer identities.
 * Nothing is returned without that grant, or for a system, erased or erasing requester. */
export async function requesterProof(env:Env,ctx:ToolContext,ticketId:string){
 if(ctx.clientId?.startsWith('edition:')||!ctx.scopes.includes('happytohelp.people.read'))return null
 const actor=await actorFor(env,ctx)
 const row=await env.DB.prepare(`SELECT ct.id,ct.name,nullif(trim(ct.email),'') email,c.channel,${basisSql} basis FROM conversations c
  JOIN contacts ct ON ct.id=coalesce(c.requester_id,c.contact_id) AND ct.project_id=c.project_id
  WHERE c.id=? AND c.project_id=? AND ${contactWritableSql('ct')}`).bind(ticketId,actor.projectId).first<Row>()
 if(!row)return null
 const fact=facts[row.basis],detail=fact.verified&&apiRequestChannel(row.channel)?fact.detail+handedOver:fact.detail
 return {requester:{id:row.id,name:row.name,email:row.email},requester_email:row.email?{address:row.email,...fact,detail}:none}
}
/** The proof sits inside the ticket, beside the requester it describes. */
export async function withRequesterProof<T extends {ticket:object}>(env:Env,ctx:ToolContext,ticketId:string,read:T){
 const proof=await requesterProof(env,ctx,ticketId)
 return proof?{...read,ticket:{...read.ticket,requester_email:proof.requester_email}}:read
}
