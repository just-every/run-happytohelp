import { useEffect, useMemo, useState } from 'react';
import { ticketReference } from '../../../../modules/tickets/reference';
import { statusName, statusNames } from './status-copy';
import { label } from './ticket-model';

export const selectionLimit = 100;
export const selectionInputId = id => `ticket-select-${id}`;

// Keep only what the reader chose. A newer row must never supply the version for an earlier choice.
export function selectedTicket(ticket) {
    const { id, subject, ticket_version, priority, status_id, status_category, status } = ticket;
    const state = status ? statusName(status) : statusNames[status_category] || label(status_category);
    return { id, subject, ticket_version, priority, status_id, state };
}

// Count the loaded page(s), not the whole saved view. A short number can refer to more than one
// ticket, including a new match that replaced a selection in the list. Only full ids join rows.
function reviewSelection(loaded, selected, expired) {
    const byId = new Map(loaded.map(ticket => [ticket.id, ticket]));
    const references = new Map();
    const duplicates = new Set();
    for (const id of [...byId.keys(), ...Object.keys(selected)]) {
        const number = ticketReference(id);
        if (references.has(number) && references.get(number) !== id) duplicates.add(number);
        references.set(number, id);
    }
    const choices = Object.values(selected).map(ticket => {
        const current = byId.get(ticket.id);
        const latest = current && selectedTicket(current);
        const changed = latest && (expired.has(ticket) || ticket.ticket_version == null || ticket.ticket_version !== latest.ticket_version
            || ticket.subject !== latest.subject || ticket.priority !== latest.priority
            || ticket.status_id !== latest.status_id || ticket.state !== latest.state);
        return { ticket, latest, changed };
    });
    const leftOut = loaded.filter(ticket => !Object.hasOwn(selected, ticket.id));
    const outdated = choices.filter(choice => choice.changed || !choice.latest);
    const outside = outdated.filter(choice => !choice.latest).length;
    return { choices, duplicates, outdated, leftOut, outside };
}

// Once a choice has gone stale, an older list arriving later must not revive it. Remember
// the choice itself, not its id: an explicit re-selection creates a fresh object for that id.
export function useQueueReview(enabled, loaded, selected) {
    const [expired, setExpired] = useState(() => new Set());
    const review = useMemo(() => enabled ? reviewSelection(loaded, selected, expired) : null, [enabled, loaded, selected, expired]);
    useEffect(() => {
        const outdated = review?.outdated ?? [];
        if (outdated.length !== expired.size || outdated.some(({ ticket }) => !expired.has(ticket))) {
            setExpired(new Set(outdated.map(({ ticket }) => ticket)));
        }
    }, [review, expired]);
    return review;
}

// Require one outcome per choice. Keep the choice order even if the preview returned
// its rows in another order.
export function matchPreview(choices, results) {
    const byId = new Map();
    const outcomes = Array.isArray(results) ? results : [];
    for (const result of outcomes) {
        if (!result?.id) continue;
        const valid = !byId.has(result.id) && typeof result.status === 'string' && result.status.trim();
        byId.set(result.id, valid ? result : null);
    }
    const rows = choices.map(choice => ({ ...choice, result: byId.get(choice.ticket.id) }));
    const complete = outcomes.length === choices.length && rows.every(row => row.result);
    const ready = rows.filter(row => row.latest && !row.changed && row.result?.status === 'ready').length;
    return { rows, complete, ready };
}
