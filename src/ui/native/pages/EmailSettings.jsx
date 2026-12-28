import ManagedEmail from './email/ManagedEmail';
import {Link} from '@tanstack/react-router';
import React from 'react';
import OwnerTestMail from '../activation/OwnerTestMail';
import { Section } from './forms';
import Mailboxes from './email/Mailboxes';
import AgentMail from './email/AgentMail';
import EmailAiAnswersNote from './AiAnswersNote';
import DeveloperHandoff from '../setup-help/DeveloperHandoff';
import LocalMailBanner from '../setup-help/LocalMailBanner';

const receivingShown = receiving => receiving.ready && !receiving.lastReceivedAt ? 'unconfirmed' : receiving.reason;
const providers = {rer:'Run Edit Run',resend: 'Resend', sendgrid: 'SendGrid', cloudflare: 'Cloudflare Email Sending', mailgun: 'Mailgun'};
const domainOf = address => String(address || '').split('@')[1] || '';

function BeforeYouSwitchOn({projectId}) {
 return <Link to={`/projects/${projectId}/switch-on`}>See what your manager would have replied</Link>;
}

function Sending({sending, installation, role, projectId}) {
 if (sending?.mode === 'local') return null;
 if (sending?.mode === 'remote') return <><div className="sh-state" data-sending="ready"><span className="h2h-chip"><i className="fe fe-check" aria-hidden="true"/>Working</span><p>Sending is set up: mail goes out through {providers[sending.provider] || 'your email service'}{sending.from ? <> from <b>{sending.from}</b></> : null}.</p></div>{role === 'owner' && <OwnerTestMail projectId={projectId}/>}</>;
 if (sending?.ownerSignin) return <p data-sending="owner-only">Sign-in links are sent to the owner only. All other email is off. <BeforeYouSwitchOn projectId={projectId}/></p>;
 if (sending?.heldOff) return <p data-sending="held-off">{sending.heldOff} <BeforeYouSwitchOn projectId={projectId}/></p>;
 return <p data-sending="missing">Sending email is off. Ask your technical person to connect your email service. <BeforeYouSwitchOn projectId={projectId}/></p>;

}

// A mail server for the domain is not a route to HappyToHelp: only mail that arrived proves one.
const receivingCopy = (receiving, domain) => ({
 ready: ['Receiving', <>Email to <b>{receiving.address}</b> arrives here. The last one came {new Date(receiving.lastReceivedAt).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'})}.</>],
 unconfirmed: ['Not confirmed yet', <>No email to <b>{receiving.address}</b> has reached HappyToHelp yet. Its domain has a mail server, which may not send mail on to here. Send it a test email. If it does not appear in your inbox, follow the <a href="/docs/integrations#receive-email">receiving setup guide</a>.</>],
 no_address: ['Not set up', <>Enter the address customers will write to. Changes save automatically.</>],
 local: ['Local trial', null],
 no_token: ['Not available', <>Receiving email needs to be connected. Send the steps above to your technical person.</>],
 workers_dev: ['Not available', <>This address can’t receive email. Use an address on a domain you own; send the setup steps to your technical person.</>],
 no_mx: ['Not set up', <><b>{receiving.address}</b> is not connected to a mail service yet. Send the setup steps to your technical person.</>],
 dns_unknown: ['Unknown', <>We couldn’t check the mail records for <code>{domain}</code> just now. Reload the page to try again.</>],
})[receivingShown(receiving)] || ['Waiting', 'The receiving route is being activated.'];

function RoutingSteps({receiving, installation, localTrial}) {
 if (localTrial || receiving.reason === 'local') return <details className="sh-guide" data-guide="receiving">
  <summary>How to receive email</summary>
  <div className="sh-steps">
   <p>A local trial cannot receive or send email. Use the website chat to try conversations on this computer.</p>
   <p>When you are ready, follow the <a href="/docs/email#hosted-installation">hosted email setup guide</a> to deploy HappyToHelp and connect a real mailbox or a receiving address on a domain you own.</p>
  </div>
 </details>;
 // A workers.dev domain can never be routed, so its steps use a domain of your own.
 const domain = receiving.reason !== 'workers_dev' && domainOf(receiving.address) || 'in.yourcompany.com', local = (receiving.address || 'support@').split('@')[0] || 'support';
 return <details className="sh-guide" data-guide="receiving">
  <summary>How to receive email</summary>
  <div className="sh-steps">
   <p>Mail reaches HappyToHelp through the receiving domain’s MX records. Use a subdomain such as <code>in.yourcompany.com</code> so your main mail is untouched. Pick one way:</p>
   <p><b>Cloudflare Email Routing</b> (the domain’s DNS is on Cloudflare)</p>
   <ol>
    <li>In Cloudflare, open the domain, then <b>Email</b>, <b>Email Routing</b>, and turn it on for <code>{domain}</code>. Cloudflare adds the MX records.</li>
    <li>Under <b>Routing rules</b>, add the custom address <code>{local}</code> (or a catch-all) with the action <b>Send to a Worker</b>, and choose {installation?.worker ? <code>{installation.worker}</code> : 'your HappyToHelp Worker'}.</li>
    <li>Save the receiving address above and send it a test email.</li>
   </ol>
   <p><b>SendGrid Inbound Parse</b> (any DNS provider)</p>
   <ol>
    <li>At your DNS provider, add an MX record: name <code>{domain}</code>, value <code>mx.sendgrid.net</code>, priority <code>10</code>.</li>
    <li>In SendGrid, open <b>Settings</b>, <b>Inbound Parse</b>, and configure authenticated forwarding to this installation. The <a href="/docs/integrations#receive-email">receiving setup guide</a> has the endpoint and private-credential steps.</li>
   </ol>
   <p className="sh-note">More detail, including your own gateway: <a href="/docs/integrations#receive-email">Receive email</a>.</p>
  </div>
 </details>;
}

/** Settings → Email: what sending and receiving can actually do on this installation, and the steps for each. */
export default function EmailSettings({data, status, field, role, projectId,onRefresh}) {
 const publicAddress = status?.publicSupportEmail && <p>Public support email: <b>{status.publicSupportEmail}</b>. <Link to={`/projects/${projectId}/edit`}>Edit contact details</Link></p>;
 if(status?.managed)return <>{publicAddress}<ManagedEmail managed={status.managed} {...{field,role,projectId,onRefresh}}/><AgentMail projectId={projectId}/></>;
 const receiving = status?.receiving || {reason: 'no_address', address: null}, domain = domainOf(receiving.address);
 const [chip, copy] = receivingCopy(receiving, domain), localTrial = status?.sending?.mode === 'local' || receiving.reason === 'local';
 const emailReady = status?.sending?.mode === 'remote' && receiving.ready;
 const steps = `1. Put this installation online before connecting email. Use an address on a domain you control, never a local-trial domain.
2. Choose an email provider in installation setup, verify your sending domain and install its private credentials. Publish the configuration; saving a workspace address alone does not enable email.
3. For Cloudflare Email Routing, enable Email Routing on the receiving domain and add the MX records it supplies. Under Routing rules, route the support address to this HappyToHelp Worker. Save that address in Settings → Email.
4. Alternatively, configure SendGrid Inbound Parse with an MX record pointing to mx.sendgrid.net (priority 10) and authenticated forwarding as described in the email guide. Do not replace existing mail records without checking the current mail service.
5. For Gmail or Microsoft, use Add mailbox and send the provider’s setup steps to the person managing that account. After configuration, authorize the mailbox and test sending and receiving.`;
 return <>
  {publicAddress}
  {localTrial && <LocalMailBanner/>}
  {emailReady ? <p>Sending email is set up. {receiving.lastReceivedAt ? <>Email to <b>{receiving.address}</b> arrives here.</> : <>No email to <b>{receiving.address}</b> has arrived yet.</>}</p> : <>
  <p>{localTrial ? 'To send and receive email, first put HappyToHelp online.' : <>{status?.sending?.mode !== 'remote' && 'Sending email needs to be connected. '}{!receiving.ready && <>To receive email at {receiving.address ? <b>{receiving.address}</b> : 'your support address'}, ask your technical person to connect it.</>}</>}</p>
  <DeveloperHandoff what={receiving.ready ? 'Sending email needs to be connected.' : 'Your domain’s email needs to be connected.'} unlocks={receiving.ready ? 'This lets you send email from HappyToHelp.' : 'This lets customers write to your support address.'} subject="Connect our support email to HappyToHelp" steps={steps}>
   <pre tabIndex={0}>{steps}</pre><p><a href="/docs/email#hosted-installation">Complete email setup guide</a></p>
   {!localTrial && <RoutingSteps receiving={receiving} installation={status?.installation} localTrial={false}/>}
  </DeveloperHandoff>
  </>}
  <Section title="Send Email">
   <Sending sending={status?.sending} installation={status?.installation} role={role} projectId={projectId}/>
   <div className="settings-grid">{field('email_from_address', 'Support Email From Address', 'email')}{field('email_from_name', 'Support Email From Name')}</div>
   <div className="mt-3">{field('is_enabled', 'Email customers and your team about conversations', 'checkbox')}</div>
   <p className="settings-note">On: customers who leave an email get your replies by email, and teammates get alerts. Off also stops receiving.</p>
   <p className="settings-note">Who gets alerts: the person a conversation is assigned to, when the customer writes and they have not read it. Unassigned conversations alert only people who turned on <b>Notify on unassigned conversation activity</b>, each set under <Link to={`/projects/${projectId}/agents`}>Team</Link> (open a person, including yourself). It is on for the owner who created the workspace, so a team of one hears about every new conversation; turn it on for whoever else should, or off for anyone who should not.</p>
  </Section>
  <Section title="Receive Email">
   {field('inbound_address', 'Receiving address', 'email')}
   <EmailAiAnswersNote projectId={projectId}/>
   <div className="sh-state" data-receiving={receivingShown(receiving)}><span className={`h2h-chip${receivingShown(receiving) === 'ready' ? '' : ' h2h-chip--muted'}`}>{receivingShown(receiving) === 'ready' && <i className="fe fe-check" aria-hidden="true"/>}{chip}</span><p>{copy}</p></div>
   {!receiving.ready && !localTrial && <p className="settings-note">Until receiving is ready, emails to customers carry no reply address: they ask the customer to answer in the chat on your website.</p>}
   {localTrial && <RoutingSteps receiving={receiving} installation={status?.installation} localTrial/>}
  </Section>
  <Mailboxes projectId={projectId} role={role}/>
  <AgentMail projectId={projectId} savedFromName={status?.savedFromName??data.from_name}/>
 </>;
}
