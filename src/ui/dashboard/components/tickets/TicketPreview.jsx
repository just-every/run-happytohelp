import React, { useLayoutEffect, useRef } from 'react';
import { ticketReference } from '../../../../modules/tickets/reference';
import { label } from './ticket-model';
import { matchPreview } from './queue-selection';

function difference(ticket, latest) {
    if (!latest) return 'Outside the loaded list';
    if (ticket.ticket_version == null || latest.ticket_version == null) return 'Version unavailable';
    if (ticket.state && latest.state && ticket.state !== latest.state) return `${ticket.state} → ${latest.state}`;
    if (ticket.priority && latest.priority && ticket.priority !== latest.priority) return `${label(ticket.priority)} → ${label(latest.priority)}`;
    if (ticket.subject !== latest.subject) return 'Subject changed';
    return ticket.ticket_version === latest.ticket_version ? 'Previous choice is out of date' : 'Changed since selection';
}

function UnselectedTickets({ loaded, atPreview }) {
    // Keep the two counts separate. Replacing one skipped ticket with a new match can
    // otherwise make the list look unchanged. Only show numbers for off-list tickets.
    const outside = new Set(atPreview);
    for (const ticket of loaded) outside.delete(ticket.id);
    return <>
        {loaded.length > 0 && <details className="ticket-unselected">
            <summary>{loaded.length} loaded but unselected</summary>
            <ul>{loaded.map(ticket => <li key={ticket.id}>
                {ticketReference(ticket.id)} {ticket.subject}
                {!atPreview.has(ticket.id) && <strong> · Loaded since preview</strong>}
            </li>)}</ul>
        </details>}
        {outside.size > 0 && <details className="ticket-unselected-outside">
            <summary>{outside.size} unselected at preview, now outside this list</summary>
            <ul>{[...outside].map(id => <li key={id}>{ticketReference(id)}</li>)}</ul>
        </details>}
    </>;
}

export default function TicketPreview({ review, response, refreshing, refreshFailed, onRefresh, onRemove, renderChanges, children }) {
    const { data: preview, unselected, error } = response ?? {};
    const top = useRef(null);
    // The form and its results share a short scroll area. Reveal a requested preview once,
    // without moving the reader on subsequent list refreshes.
    useLayoutEffect(() => {
        if (preview || error) top.current?.scrollIntoView({ block: preview ? 'start' : 'nearest' });
    }, [preview, error]);
    const { choices, duplicates, outdated, leftOut } = review;
    const { rows, ready, complete } = preview ? matchPreview(choices, preview.results) : { rows: outdated };
    const needsRefresh = refreshFailed || outdated.length > 0 || rows.some(row => row.result?.status === 'stale');
    if (!preview && !error && !needsRefresh) return null;

    return <div className="ticket-review" ref={top}>
        {error && <div className="text-danger" role="alert">
            <div>{error}</div>Check your choices and preview again.
        </div>}
        {(preview || needsRefresh) && <div className="ticket-preview-heading" role="status">
            {preview && <span>Preview — no changes applied</span>}
            {needsRefresh && <button type="button" className="btn btn-sm btn-link" disabled={refreshing} onClick={onRefresh}>Refresh list</button>}
        </div>}
        {preview && !complete && <p role="alert">The results don’t match this selection. Preview again.</p>}
        {refreshFailed && <p role="alert">Couldn’t check the current list. Refresh before continuing.</p>}
        {complete && !refreshFailed && <p role="status">
            <strong>{rows.length}</strong> selected · <strong>{ready}</strong> ready · <strong>{rows.length - ready}</strong> to review
        </p>}
        {preview && <UnselectedTickets loaded={leftOut} atPreview={unselected}/>}
        <ul className="ticket-result-list">
            {rows.map(({ ticket, latest, changed, result }) => {
                const number = ticketReference(ticket.id);
                const outdatedChoice = changed || !latest;
                return <li key={ticket.id}>
                    <strong>{number} {latest && ticket.subject}</strong>
                    {duplicates.has(number) && <div>Several tickets have this number. Compare their details.</div>}
                    {outdatedChoice && <div>{difference(ticket, latest)} · choose again</div>}
                    {preview && !result && <div>Missing, incomplete or repeated result</div>}
                    {result && (!outdatedChoice || result.status !== 'ready') && <>
                        <div>{refreshFailed && result.status === 'ready' ? 'Awaiting refresh' : label(result.status)}</div>
                        {renderChanges(result, ticket)}
                    </>}
                    {(outdatedChoice || result?.status === 'stale') && <button type="button" className="btn btn-sm btn-link"
                        onClick={() => onRemove(ticket.id)} aria-label={`Remove ${number} from selection`}>Remove from selection</button>}
                </li>;
            })}
        </ul>
        {needsRefresh && <p role="status">After refreshing, reselect changed tickets and preview again.</p>}
        {complete && ready > 0 && !outdated.length && !refreshFailed && !refreshing && children}
    </div>;
}
