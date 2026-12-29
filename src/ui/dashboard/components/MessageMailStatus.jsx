import React from 'react';
import {mailStatusLine} from '../../../modules/integrations/mail-status-words';
// The requester recorded at publication, shown unless they plainly got an accepted copy and still hold the ticket.
const requesterNote = copy => copy && copy.reason !== 'not_recorded' && !(copy.audience === 'included' && copy.accepted === true && copy.current_requester) ? copy.detail : null;
export default function MessageMailStatus({status,chatCustomer}) {
 if (!status && !chatCustomer) return null;
 const note = requesterNote(status?.requester_copy);
 return <small className="d-block text-muted mt-1" role="status">{chatCustomer && <>Shown in {chatCustomer}'s chat{status && <br/>}</>}{status && mailStatusLine(status)}{note&&<><br/>{note}</>}</small>;
}
