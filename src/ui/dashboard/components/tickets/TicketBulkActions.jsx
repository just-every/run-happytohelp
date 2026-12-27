import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChatContext } from '../../contexts/ChatContext';
import { nativeRequest } from '../../../native/transport';
import ProblemBulkLink from './ProblemBulkLink';
import BulkMacros from '../macros/BulkMacros';
import { json, label, priorities, ticketPath } from './ticket-model';
import { selectedTicket, selectionInputId, selectionLimit } from './queue-selection';
import TicketPreview from './TicketPreview';
import './tickets.css';

function BulkChanges({ projectId, selection, review, onClear, onApplied, onRemove, onRefresh, refreshing, refreshFailed }) {
    const { agentsFor } = useContext(ChatContext);
    const selected = Object.values(selection);
    const [settings, setSettings] = useState(null), [tags, setTags] = useState([]), [changes, setChanges] = useState({});
    const [response, setResponse] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
    const base = ticketPath(projectId);
    // Each choice or form edit produces a new object. A late response belongs to those exact inputs,
    // even if the reader changed them back while the request was in flight.
    const current = response && response.selection === selection && response.changes === changes;
    const preview = current ? response.data : null;
    const applied = current && response.applied;
    useEffect(() => { let active = true; Promise.all([nativeRequest(`${base}/ticket-settings`), nativeRequest(`${base}/tags`)]).then(([definitions, availableTags]) => { if (active) { setSettings(definitions.data); setTags(availableTags.data); } }).catch(failure => { if (active) setError(failure.message); }); return () => { active = false; }; }, [base]);
    const change = (key, value) => { setChanges(current => { const next = { ...current }; if (value === undefined) delete next[key]; else next[key] = value; return next; }); setResponse(null); };
    const run = async apply => {
        setBusy(true); setError('');
        if (!apply) setResponse(null);
        try {
            const result = await nativeRequest(`${base}/tickets/bulk/${apply ? 'apply' : 'preview'}`, json('POST', { tickets: selected.map(item => ({ id: item.id, expected_version: item.ticket_version })), changes }));
            const unselected = !apply && new Set(review.leftOut.map(ticket => ticket.id));
            setResponse({ data: result.data, selection, changes, applied: apply, unselected });
            if (apply) onApplied();
        } catch (failure) {
            if (apply) setError(failure.message);
            else setResponse({ error: failure.message, selection, changes });
        } finally { setBusy(false); }
    };
    const select = (key, title, options) => <div className="w-100" key={key}><label className="form-label" htmlFor={`ticket-bulk-${key}`}>{title}</label><select id={`ticket-bulk-${key}`} className="form-select" value={changes[key] === null ? '__none' : changes[key] || ''} onChange={event => change(key, event.target.value === '__none' ? null : event.target.value || undefined)}><option value="">No change</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>;
    const describe = (key, value) => {
        if (key === 'status_id') return settings.statuses.find(status => status.id === value)?.name || value;
        if (key === 'agent_id' || key === 'assigned_to') return value ? agentsFor(projectId).find(agent => agent.id === value)?.name || value : 'Unassigned';
        if (Array.isArray(value)) return value.map(id => tags.find(tag => tag.id === id)?.name || id).join(', ');
        return label(value);
    };
    const renderChanges = (result, ticket) => <>
        {result.changes && <div>{Object.entries(result.changes)
            .filter(([key, value]) => !key.startsWith('expected_') && (!Array.isArray(value) || value.length))
            .map(([key, value]) => {
                const previous = key === 'priority' ? label(ticket?.priority) : key === 'status_id' ? ticket?.state : '';
                const next = describe(key, value);
                return <div key={key}>{label(key === 'agent_id' ? 'Assignee' : key === 'status_id' ? 'Status' : key)}: {previous && previous !== next && `${previous} → `}{next}</div>;
            })}</div>}
        {result.reason || result.error ? ` — ${result.reason || (typeof result.error === 'string' ? result.error : result.error.message)}` : ''}
    </>;
    return <div className="ticket-queue-tools" role="region" aria-label="Bulk ticket changes">
        <details open><summary>Bulk changes</summary>
            {error && <p role="alert" className="text-danger">{error}</p>}
            {settings && <>
                {select('assigned_to', 'Assign to', [{ value: '__none', label: 'Unassigned' }, ...(agentsFor(projectId) || []).filter(agent => agent.access_role !== 'collaborator').map(agent => ({ value: agent.id, label: agent.name }))])}
                {select('priority', 'Priority', priorities.map(value => ({ value, label: label(value) })))}
                {select('status_id', 'Status', settings.statuses.filter(status => status.active).map(status => ({ value: status.id, label: status.name })))}
                {['add_tags', 'remove_tags'].map(key => <div className="w-100" key={key}><label className="form-label" htmlFor={`ticket-bulk-${key}`}>{label(key)}</label><select id={`ticket-bulk-${key}`} className="form-select" multiple value={changes[key] || []} onChange={event => change(key, [...event.target.selectedOptions].map(option => option.value))}>{tags.map(tag => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select></div>)}
                <div className="ticket-queue-actions"><button className="btn btn-sm btn-white" type="button" disabled={busy || refreshFailed || refreshing || review.outdated.length > 0 || !Object.keys(changes).length} onClick={() => run(false)}>{busy ? 'Working…' : 'Preview changes'}</button><button className="btn btn-sm btn-link" type="button" disabled={busy} onClick={onClear}>Clear selection</button></div>
                {response && !current && !response.applied && <p role="status">Your choices changed. Preview again to check this selection.</p>}
                {applied ? <>
                    <p className="mt-2" role="status">Bulk update results</p>
                    <ul className="ticket-result-list">{preview.results.map(result => <li key={result.id}>
                        <strong>{selected.find(ticket => ticket.id === result.id)?.subject || result.id}</strong>: {label(result.status)}{renderChanges(result)}
                    </li>)}</ul>
                </> : <TicketPreview review={review} response={current ? response : null} refreshing={refreshing} refreshFailed={refreshFailed}
                    onRefresh={onRefresh} onRemove={onRemove} renderChanges={renderChanges}>
                    <button className="btn btn-sm btn-primary" type="button" disabled={busy} onClick={() => run(true)}>Apply to eligible tickets</button>
                </TicketPreview>}
            </>}
        </details>
    </div>;
}

export default function TicketBulkActions({ projectId, loaded, selected, review, refreshing, refreshFailed, onRefresh, onSelect, onDone, onApplied }) {
    const count = useRef(null);
    const removed = useRef(null);
    // The remove button disappears. Return to that ticket's now unchecked row, or to
    // the count if it left the list. Never focus a namesake in its place.
    useLayoutEffect(() => {
        if (!removed.current) return;
        const input = document.getElementById(selectionInputId(removed.current));
        removed.current = null;
        count.current?.scrollIntoView({ block: 'nearest' });
        (input ?? count.current)?.focus();
    }, [selected]);
    const tickets = Object.values(selected).map(({id, subject, ticket_version}) => ({id, subject, ticket_version}));
    const limited = loaded.length > selectionLimit;
    const selectLoaded = () => onSelect(Object.fromEntries(loaded.slice(0, selectionLimit).map(item => [item.id, selectedTicket(item)])));
    const remove = id => {
        removed.current = id;
        const next = { ...selected };
        delete next[id];
        onSelect(next);
    };
    return <div className="ticket-bulk-bar">
        <div className="ticket-bulk-bar-head">
            <span className="ticket-bulk-count" role="status" ref={count} tabIndex={-1}>
                {tickets.length} selected{review.outside > 0 && ` (${review.outside} outside this list)`} · {review.leftOut.length} unselected here
                {review.outdated.length > 0 && ` · ${review.outdated.length} to review`}
            </span>
            <button type="button" className="btn btn-sm btn-white" disabled={!loaded.length} onClick={selectLoaded}>
                {limited ? `Select first ${selectionLimit} loaded` : 'Select loaded tickets'}
            </button>
            <button type="button" className="btn btn-sm btn-link" onClick={onDone}>Done</button>
        </div>
        {!tickets.length && <p className="ticket-view-summary">Choose up to {selectionLimit} tickets. Changing views or filters clears your selection.</p>}
        {tickets.length > 0 && <>
            <BulkChanges projectId={projectId} selection={selected} onClear={() => onSelect({})} onApplied={onApplied}
                review={review} onRemove={remove} onRefresh={onRefresh} refreshing={refreshing} refreshFailed={refreshFailed}/>
            <ProblemBulkLink projectId={projectId} selectedIds={tickets} onApplied={onApplied}/>
            <BulkMacros projectId={projectId} ticketNames={Object.fromEntries(tickets.map(ticket=>[ticket.id,ticket.subject || ticket.contact?.display_name || 'Selected ticket']))} selectedTickets={tickets.map(ticket => ({ id: ticket.id, expected_version: ticket.ticket_version }))} onApplied={onApplied}/>
        </>}
    </div>;
}
