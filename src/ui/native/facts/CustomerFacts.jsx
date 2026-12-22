import React, { useCallback, useEffect, useRef, useState } from 'react';
import FactRow from './FactRow';
import { contactFacts, day, markTold, matchFact, removeFact, ticketFacts } from './facts-api';
import './facts.css';

const shown = 3;
/**
 * What other tools said about a customer: beside a conversation (`conversationId`) or on their contact page.
 * It takes no room when no tool has said anything.
 */
export default function CustomerFacts({ projectId, contactId, conversationId, refreshKey }) {
    const [state, setState] = useState({ key: null, data: null, error: '' }), [busy, setBusy] = useState(false), [all, setAll] = useState(!conversationId);
    const key = `${projectId}/${conversationId || ''}/${contactId}`, latest = useRef(key);
    latest.current = key;
    const load = useCallback(async () => {
        try {
            const data = await (conversationId ? ticketFacts(projectId, conversationId) : contactFacts(projectId, contactId));
            if (latest.current === key) setState({ key, data, error: '' });
        } catch (failure) { if (latest.current === key) setState(current => ({ key, data: current.key === key ? current.data : null, error: failure.message })); }
    }, [key, projectId, contactId, conversationId]);
    useEffect(() => { load(); }, [load, refreshKey]);
    const run = async action => {
        setBusy(true);
        try { await action(); await load(); } catch (failure) { await load(); setState(current => ({ ...current, error: failure.message })); } finally { setBusy(false); }
    };
    if (state.key !== key) return null;
    const { data, error } = state;
    if (!error && !data?.facts.length && !data?.waiting.length) return null;
    const facts = data?.facts || [], visible = all ? facts : facts.slice(0, shown);
    const remove = fact => window.confirm(`Remove this fact?\n\n${fact.text}\n\n${fact.source} can record it again.`) && run(() => removeFact(projectId, fact.fact_id));
    return <section className="customer-facts" aria-labelledby="customer-facts-title" aria-busy={busy}>
        <h3 id="customer-facts-title" className="customer-facts__title">From other tools</h3>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {visible.length > 0 && <ul className="customer-facts__list">{visible.map(fact => <FactRow key={fact.fact_id} fact={fact}>
            <span className={fact.told ? 'customer-fact__state' : 'customer-fact__state is-new'}>{fact.told ? `Customer knows since ${day(fact.told.at)}` : 'Customer not told yet'}</span>
            {data.manage && <button type="button" className="btn btn-link" disabled={busy} onClick={() => run(() => markTold(projectId, fact.fact_id, !fact.told))}>{fact.told ? 'Mark as not told' : 'Mark as told'}</button>}
            {data.manage && !conversationId && <button type="button" className="btn btn-link" disabled={busy} onClick={() => remove(fact)}>Remove</button>}
        </FactRow>)}</ul>}
        {!all && facts.length > shown && <button type="button" className="btn btn-white customer-facts__more" onClick={() => setAll(true)}>Show {facts.length - shown} more</button>}
        {all && data?.more > 0 && <p className="customer-fact__meta">{data.more} older {data.more === 1 ? 'fact is' : 'facts are'} on the contact page.</p>}
        {data?.waiting.length > 0 && <div className="customer-facts__waiting">
            <h4>Not matched to this customer</h4>
            <p>These name this address, but nothing proves the address is theirs. Check before you tell them.</p>
            <ul className="customer-facts__list">{data.waiting.map(fact => <FactRow key={fact.fact_id} fact={fact}>
                {data.manage && <button type="button" className="btn btn-link" disabled={busy} onClick={() => run(() => matchFact(projectId, fact.fact_id, data.customer_id))}>This is their fact</button>}
            </FactRow>)}</ul>
        </div>}
    </section>;
}
