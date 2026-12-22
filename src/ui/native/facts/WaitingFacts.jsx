import React, { useCallback, useEffect, useState } from 'react';
import { identityName, searchContacts } from '../pages/companies/identity-link-api';
import FactRow from './FactRow';
import { matchFact, removeFact, waitingFacts } from './facts-api';
import './facts.css';

const reasons = {
    no_address: 'No address was given.',
    no_customer: 'Nobody here has this address yet. It joins them once they write from it.',
    address_unproven: 'A contact has this address, but nothing proves it is theirs.',
};

function ChooseCustomer({ projectId, fact, onChoose, busy }) {
    const [search, setSearch] = useState(fact.email || ''), [people, setPeople] = useState(null), [error, setError] = useState('');
    const find = async event => {
        event.preventDefault(); setError('');
        try { setPeople(await searchContacts(projectId, search.trim())); } catch (failure) { setError(failure.message); }
    };
    return <form className="customer-facts__choose" onSubmit={find}>
        <label htmlFor={`fact-customer-${fact.fact_id}`} className="form-label">Name or email</label>
        <div className="input-group"><input id={`fact-customer-${fact.fact_id}`} className="form-control" value={search} onChange={event => setSearch(event.target.value)}/><button className="btn btn-white" disabled={!search.trim()}>Find</button></div>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {people && (people.length ? <ul className="customer-facts__people">{people.map(person => <li key={person.id}><button type="button" className="btn btn-white" disabled={busy} onClick={() => onChoose(person.id)}>{identityName(person)}{person.name && person.email && ` · ${person.email}`}</button></li>)}</ul> : <p role="status">Nobody found.</p>)}
    </form>;
}

/** Facts no customer has yet, on the Contacts page. Nothing is shown when none wait. */
export default function WaitingFacts({ projectId }) {
    const [result, setResult] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [choosing, setChoosing] = useState(null);
    const load = useCallback(() => waitingFacts(projectId).then(setResult, failure => setError(failure.message)), [projectId]);
    useEffect(() => { load(); }, [load]);
    const run = async action => {
        setBusy(true); setError('');
        try { await action(); setChoosing(null); } catch (failure) { setError(failure.message); } finally { await load(); setBusy(false); }
    };
    if (!error && !result?.data.length) return null;
    return <details className="customer-facts customer-facts--waiting">
        <summary>Facts waiting for a customer{result && ` (${result.data.length}${result.more ? '+' : ''})`}</summary>
        <p>Another tool said these, and nobody here is known to be the person they are about.</p>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <ul className="customer-facts__list">{result?.data.map(fact => <FactRow key={fact.fact_id} fact={fact}>
            <span className="customer-fact__state">{fact.email && `${fact.email}. `}{reasons[fact.waiting]}</span>
            <button type="button" className="btn btn-link" aria-expanded={choosing === fact.fact_id} disabled={busy} onClick={() => setChoosing(choosing === fact.fact_id ? null : fact.fact_id)}>Choose customer</button>
            <button type="button" className="btn btn-link" disabled={busy} onClick={() => window.confirm(`Remove this fact?\n\n${fact.text}`) && run(() => removeFact(projectId, fact.fact_id))}>Remove</button>
            {choosing === fact.fact_id && <ChooseCustomer projectId={projectId} fact={fact} busy={busy} onChoose={id => run(() => matchFact(projectId, fact.fact_id, id))}/>}
        </FactRow>)}</ul>
    </details>;
}
