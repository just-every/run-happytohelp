import React from 'react';
const labels = {
 sent: 'Email sent to provider · delivery not confirmed',
 suppressed: 'Email not sent: email is off on this computer',
 sending: 'Email send in progress',
 rate_limited: 'Email not sent · outbound notice rate limit reached; no automatic retry',
 consent_refused: 'Email not sent · requester unavailable or email notices disabled; no automatic retry',
 recipient_unverified: 'Email stopped',
 recipient_changed: 'Email stopped',
 mail_changed: 'Email stopped',
 failed: 'Email failed · check the delivery before following up',
 uncertain: 'Email outcome unknown · check your provider before resending',
 not_configured: 'Email not sent · configure an email provider',
 disabled: 'Email not sent · workspace email is disabled',
 no_recipient: 'Email not sent · no eligible recipient',
 do_not_write: 'Email not sent · this person asked not to be written to',
 sent_directly: 'Email not sent again · it went straight to the customer',
 sender_address: 'Email not sent · the visitor’s address matches the reply sender’s',
 not_recorded: 'No email attempt recorded',
};
// The requester recorded at publication, shown unless they plainly got an accepted copy and still hold the ticket.
const requesterNote = copy => copy && copy.reason !== 'not_recorded' && !(copy.audience === 'included' && copy.accepted === true && copy.current_requester) ? copy.detail : null;
export default function MessageMailStatus({status,chatCustomer}) {
 if (!status && !chatCustomer) return null;
 const note = requesterNote(status?.requester_copy);
 return <small className="d-block text-muted mt-1" role="status">{chatCustomer && <>Shown in {chatCustomer}'s chat{status && <br/>}</>}{status && (status.state==='uncertain'&&status.reason?`Email outcome unknown · ${status.reason}`:labels[status.state] || 'Email status unknown')}{status?.detail&&<> · {status.detail}</>}{note&&<><br/>{note}</>}</small>;
}
