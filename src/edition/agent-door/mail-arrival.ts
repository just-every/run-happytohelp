import type {Env} from '../../platform/env'
import {localMailOrigin} from '../local-mail/configuration'
import {providerMailHeld} from '../../modules/integrations/provider-mail-hold'
import {receivingState,resolveMx,type Receiving} from '../../modules/integrations/inbound-capability'

type Step={next_step:string;who:string}
const admin='The workspace owner or an admin'
const reconnect:Step={next_step:'Open Settings, Email in HappyToHelp, read the receiving route and choose Retry connection if it is not active.',who:admin+'. You cannot do this from here.'}
const steps:Readonly<Record<Exclude<Receiving['reason'],'ready'>,Step>>={
 no_address:{next_step:'Give HappyToHelp a receiving address in Settings, Email, then forward the company\'s public support address to it.',who:admin+'. With Run Edit Run, whoever deploys this app can instead take a customer mailbox with the Business\'s mail.mailbox and deploy the settings it gives.'},
 no_token:{next_step:'Set INBOUND_EMAIL_TOKEN on the installation, or connect a mailbox in Settings, Email.',who:'Whoever deploys this app.'},
 workers_dev:{next_step:'Use a receiving address on a domain that takes mail. A workers.dev address cannot.',who:admin+', with whoever runs the company\'s domain.'},
 no_mx:{next_step:'Add the mail records for the receiving address\'s domain, or use an address on a domain that has them.',who:'Whoever runs the company\'s domain.'},
 dns_unknown:{next_step:'The mail records could not be checked just now. Read happytohelp.integrations.read again in a few minutes.',who:'You.'},
 managed_pending:{...reconnect,next_step:'The mailbox is still being connected. Wait a few minutes. '+reconnect.next_step},
 managed_failed:reconnect,
 local:{next_step:'This is a local or development installation. Customer mail reaches only a deployed one.',who:'Whoever deploys this app.'},
}
const forward=(address:string):Step=>({
 next_step:`In the mailbox customers write to today, turn on forwarding to ${address}, or give customers that address. Then have a message sent to the public address from outside and list the tickets again.`,
 who:'Whoever runs that mailbox, usually the owner. Ask them, unless you hold its settings yourself.'})
const connectedOnly:Step={next_step:'A mailbox is connected in Settings, Email. Have a message sent to it from outside, wait a few minutes and list the tickets again. If nothing arrives, check that customers write to that mailbox and that its connection shows no error.',who:admin+'.'}
/** While the business answers somewhere else, reading there comes before any change to its mail. */
const elsewhere:Readonly<Record<string,string>>={intercom:'Intercom',helpscout:'Help Scout',freshdesk:'Freshdesk'}
const orRead=(step:Step,last:number|null,movedFrom:string|null=null):Step=>{
 if(last!==null)return step
 const desk=elsewhere[movedFrom??'']
 return {...step,next_step:`${step.next_step} While people still answer customers in ${desk??'Zendesk'} or in their own mailbox, HappyToHelp can first read that and send nothing: ${desk?`happytohelp.import.upload takes the files of ${desk}`:'happytohelp.import.zendesk.pull says how for Zendesk'}, and Settings, Email, Read a mailbox you still answer from is the way for a mailbox.`}
}
const day=86_400_000
const heldBack:Step={
 next_step:'Read happytohelp.held_mail.list. If mail from real customers is there, the forwarding changes messages on their way, so new mail keeps being held: have it forward messages unchanged, or give customers the receiving address. Then have a message sent to the public address from outside and check that it becomes a ticket.',
 who:'You read the list. Whoever runs the forwarding mailbox, usually the owner, changes the forwarding.'}

// One failed look is made up for a few minutes later. After this long the provider is not handing mail over.
const LATE_MS=10*60000
/** The connected mailbox from which no mail comes in now, and what to do. Null while every mailbox is read. */
export async function stoppedMailbox(env:Env,projectId:string){
 const row=await env.DB.prepare(`SELECT m.address,m.status,coalesce(m.last_sync_at,m.created_at) read_at FROM mailbox_connections m
  WHERE m.project_id=?1 AND m.provider<>'forwarding' AND coalesce(json_extract(m.cursor_json,'$.mode'),'live')='live' AND (m.status IN ('reconnect_required','needs_backfill')
   OR m.status='connected' AND m.error_code IS NOT NULL AND coalesce(m.last_sync_at,m.created_at)<=?2
   OR m.status='disconnected' AND NOT EXISTS(SELECT 1 FROM mailbox_connections other WHERE other.project_id=?1 AND other.status='connected')
   AND NOT EXISTS(SELECT 1 FROM inbound_emails e WHERE e.project_id=?1 AND e.created_at>m.updated_at)) ORDER BY m.status='connected',m.updated_at DESC LIMIT 1`)
  .bind(projectId,Date.now()-LATE_MS).first<{address:string;status:string;read_at:number}>()
 if(!row)return null
 if(row.status==='connected')return {explanation:`The mail provider of ${row.address} has not let HappyToHelp read that mailbox since ${new Date(row.read_at).toISOString()}. HappyToHelp keeps trying and takes in everything that arrived meanwhile. Until then new customer mail, and answers people write in the mailbox itself, do not show here.`,
  next_step:'Nothing in HappyToHelp. Look again in a few minutes. Urgent mail can be read in the mailbox itself.',who:'You. For the mailbox itself, whoever answers from it.'}
 return {explanation:`HappyToHelp can no longer read the mailbox ${row.address}. Customer mail to it stays in that mailbox and does not come in here, and replies cannot be sent from it.`,
  next_step:'Open Settings, Email in HappyToHelp, choose the mailbox and do what it asks: Reconnect, or Backfill history.',who:admin+'. You cannot do this from here.'}
}

/** Whether customer mail reaches this workspace at all, and the next step while it does not. Ready settings alone
 * prove nothing: the public address may never have been pointed here. Only a received message does. */
export async function mailArrival(env:Env,projectId:string,known?:Receiving){
 const row=await env.DB.prepare(`SELECT (SELECT e.inbound_address FROM email_settings e WHERE e.project_id=?1) address,
  (SELECT e.is_enabled FROM email_settings e WHERE e.project_id=?1) enabled,
  EXISTS(SELECT 1 FROM mailbox_connections m WHERE m.project_id=?1 AND m.status='connected' AND coalesce(json_extract(m.cursor_json,'$.mode'),'live')='live') connected,
  (SELECT group_concat(m.address,', ') FROM mailbox_connections m WHERE m.project_id=?1 AND m.status='connected' AND json_extract(m.cursor_json,'$.follow')=1) followed,
  (SELECT desk.value FROM json_each('["zendesk","freshdesk","intercom","helpscout"]') desk WHERE EXISTS(SELECT 1 FROM move_in_conversations moved WHERE moved.project_id=?1 AND moved.vendor=desk.value) LIMIT 1) moved_from,
  (SELECT max(at) FROM (SELECT max(created_at) at FROM inbound_emails WHERE project_id=?1 UNION ALL SELECT last_inbound_at FROM rer_mailboxes WHERE project_id=?1)) last,
  EXISTS(SELECT 1 FROM inbound_emails h WHERE h.project_id=?1 AND h.state='suspended' AND h.error='authentication_failed' AND h.created_at>?2
   AND NOT EXISTS(SELECT 1 FROM inbound_emails i JOIN conversations c ON c.id=i.conversation_id WHERE i.project_id=?1 AND i.state='delivered' AND i.created_at>h.created_at AND c.created_at>=i.created_at)) held`)
  .bind(projectId,Date.now()-day).first<{address:string|null;enabled:number|null;connected:number;followed:string|null;moved_from:string|null;last:number|null;held:number}>()
 const last=row?.last??null,seen={last_received_at:last},stopped=await stoppedMailbox(env,projectId)
 if(stopped)return {arriving:false,...seen,...stopped}
 if(row?.followed&&!row.connected&&last===null)return {arriving:false,...seen,explanation:`People answer customers in ${row.followed}, and HappyToHelp only reads that mail. Who waits there is in happytohelp.conversations.list with needs_reply. Nothing is received or sent from here.`,next_step:null,who:null}
 if(!row?.connected&&localMailOrigin(env))return {arriving:false,...seen,explanation:'This local copy does not receive customer email.',...steps.local}
 // Mail that arrived shows the domain takes it, so only an address that never received needs the lookup.
 const state=known??await receivingState(env,row?.address,last===null?resolveMx:async()=>['received'])
 if(row?.address&&!row.enabled&&!row.connected)return {arriving:false,...seen,explanation:'Email is switched off for this workspace, so customer mail is not taken in.',next_step:'Switch email on in Settings, Email.',who:admin+'.'}
 if(!row?.connected&&state.reason!=='ready')
  return {arriving:false,...seen,explanation:last===null?'Customer mail does not reach HappyToHelp yet.':'Customer mail reached HappyToHelp before, but the receiving address is not ready now.',...orRead(steps[state.reason],last,row?.moved_from)}
 if(last===null)return {arriving:false,...seen,explanation:'No customer mail has ever arrived here, and settings that look ready do not prove that it can. An empty list does not mean that nobody wrote.',...orRead(state.ready&&state.address?forward(state.address):connectedOnly,last,row?.moved_from)}
 if(row?.held)return {arriving:true,...seen,explanation:'Mail arrives, but in the last 24 hours some of it was held back because its sender check failed. Held mail makes no ticket and is deleted after 14 days.',...heldBack}
 return {arriving:true,...seen,explanation:'Customer mail reaches HappyToHelp. last_received_at is when the latest message arrived.',next_step:null,who:null}
}
/** The newest mails this workspace sent, while none of them is known to have left. A single reply says so on its own
 * message; this says it once for all, where an agent looks first. The newest rows of the installation bound the read. */
export async function mailNotLeaving(env:Env,projectId:string){
 const rows=(await env.DB.prepare('SELECT state,error,created_at FROM (SELECT project_id,state,error,created_at FROM email_deliveries ORDER BY rowid DESC LIMIT 200) WHERE project_id=?').bind(projectId).all<{state:string;error:string|null;created_at:number}>()).results
 const left=rows.findIndex(row=>row.state==='sent'),stuck=rows.slice(0,left<0?undefined:left).filter(row=>row.state==='uncertain'||row.state==='sending'&&row.error===providerMailHeld||row.state==='failed'&&/^Provider HTTP (401|403|429|5\d\d)$/.test(row.error??''))
 if(!stuck.length)return {}
 return {not_leaving:{messages:stuck.length,since:stuck[stuck.length-1].created_at,
  explanation:'The mail provider has not confirmed these messages, and none has left since. Customers may not have them. HappyToHelp sends a reply again by itself only while its email_status is sending, for up to 23 hours after the provider refused it.',
  next_step:'Read email_status on the replies sent since then. Before more replies go out, find out whether the mail provider works. Do not write a reply again while it is marked sending. A reply marked uncertain may still have arrived, so check before sending it again.',
  who:'Whoever runs the mail provider account of this installation. Tell the owner.'}}
}
const words={type:['string','null']}
export const mailArrivalSchema={type:'object',description:'Whether customer mail reaches HappyToHelp at all. arriving is true once a message has arrived and the address is ready. last_received_at is in Unix milliseconds, null when nothing ever arrived. A message that is held back counts as arrived: explanation then says so. next_step and who say what is missing and who can do it.',
 properties:{arriving:{type:'boolean'},last_received_at:{type:['integer','null']},explanation:{type:'string'},next_step:words,who:words},
 required:['arriving','last_received_at','explanation','next_step','who'],additionalProperties:false}
