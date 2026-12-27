import React from 'react';
import moment from 'moment';
import { label } from '../tickets/ticket-model';
import { workflowTime } from './schedule-time';
import { slaDeadline } from './sla-deadline';
import './WorkflowDue.css';

// Snoozes keep the row's short form, with the full time in the tooltip.
const short = at => moment(at).format(moment(at).isSame(moment(), 'day') ? 'LT' : 'D MMM, LT');
const Due = ({ at }) => <time dateTime={new Date(at).toISOString()}>{short(at)}</time>;

export default function WorkflowDue({ sla, snooze, ...props }) {
    if (!sla && !snooze) return null;
    const deadline = sla?.due_at && !sla.pause_reason ? slaDeadline(sla.due_at) : null;
    const caption = sla?.pause_reason ? `SLA paused · ${label(sla.pause_reason)}`
        : deadline ? `${label(sla.metric)} ${sla.breached ? 'overdue' : 'due'}` : '';
    const slaText = deadline ? `${caption} ${deadline}` : caption;
    const snoozeText = snooze ? `Snoozed${snooze.due_at ? ` until ${workflowTime(snooze.due_at)}` : ''}${snooze.dependency_id ? ` · waiting for ticket ${snooze.dependency_id}` : ''}` : '';

    return <div
        className={caption ? 'workflow-inbox-due workflow-inbox-sla' : 'workflow-inbox-due'}
        title={[slaText, snoozeText].filter(Boolean).join(' · ')}
        {...props}
    >
        {caption && <span className={deadline && sla.breached ? 'text-danger' : undefined}>
            {caption}
            {deadline && <> <time dateTime={new Date(sla.due_at).toISOString()}>{deadline}</time></>}
        </span>}
        {snooze && <span>{caption ? ' · ' : ''}Snoozed{snooze.due_at ? <> until <Due at={snooze.due_at}/></> : null}{snooze.dependency_id ? ` · waiting for ticket ${snooze.dependency_id}` : ''}</span>}
    </div>;
}
