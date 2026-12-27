import React, {useContext} from 'react';
import AppContext from './context/AppContext';
import {ConnectContext} from './context/ConnectContext';
import {awayTiming} from './away-copy.js';

// Outside the team's hours, or with "Accept new conversations" off: say so, say when the team is back, and say where
// the reply will reach the visitor. The conversation is still created; the email field opens below (SendMessage).
export default function AwayNotice() {
    const context = useContext(AppContext);
    const {conversationSettings, contact} = useContext(ConnectContext);
    const availability = conversationSettings.availability;
    if (availability?.available !== false) return null;
    const text = context.text.away;
    const {notice} = awayTiming(context.text, availability.opensAt);
    const mail = conversationSettings.mailMode === 'remote';
    return <div className="happytohelp-away-notice" role="status">
        <strong>{text.title}</strong>
        {notice && <span style={{textWrap: 'balance'}}>{notice}</span>}
        {conversationSettings.mailMode === 'local' && <span>Local email is suppressed. Return to this chat for the team’s reply.</span>}
        {mail && <span>{contact.email ? text.email_known.replace('{email}', contact.email) : text.email_ask}</span>}
    </div>;
}
