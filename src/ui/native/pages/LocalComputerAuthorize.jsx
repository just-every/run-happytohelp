import React, { useEffect, useState } from 'react';
import { useUnsavedChanges } from '../NavigationGuard';
import { nativeRequest } from '../transport';
import { Section } from './forms';

const outcomes = {
    approve: code => `Computer approved. Authorization code ${code} was accepted; the computer now continues setup on its own screen.`,
    deny: code => `Request denied. Authorization code ${code} was rejected and cannot be used again.`,
};

/** What to say about a code that this person decided before, for example on opening its link a second time. */
const decided = {
    approved: code => `You already approved authorization code ${code}. There is nothing left to do here; the computer continues setup on its own screen.`,
    denied: code => `You already denied authorization code ${code}. To connect the computer after all, start again there and use its new code.`,
};

/** A code that is wrong, expired or decided by someone else is reported by the server as unavailable (409). */
const failureMessage = error => error.status === 409
    ? 'This authorization code is not valid. It may have expired or already been used; check the code shown on your computer.'
    : error.message || 'The decision could not be saved. Try again.';

/** Approve or deny a computer's device code and show the recorded outcome. */
export default function LocalComputerAuthorize({ projectId, projectName, initialCode = '' }) {
    const { markDirty, markSaved } = useUnsavedChanges();
    const [code, setCode] = useState(initialCode);
    const [pending, setPending] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const path = `/api/projects/${encodeURIComponent(projectId)}/local-agent-authorizations`;

    /** Shows the earlier decision on this code in place of the buttons' answer, and says whether there was one. */
    const showDecided = async (userCode, signal) => {
        const { data } = await nativeRequest(`${path}/${encodeURIComponent(userCode)}`, { signal });
        if (signal?.aborted || !decided[data.state]) return false;
        setCode('');
        setResult({ decision: data.state === 'approved' ? 'approve' : 'deny', message: decided[data.state](userCode) });
        return true;
    };

    useEffect(() => {
        const userCode = initialCode.trim(), abort = new AbortController();
        // Reading the state only spares a press: when it fails, the form still works and reports its own outcome.
        if (userCode) showDecided(userCode, abort.signal).catch(() => {});
        return () => abort.abort();
    }, [path, initialCode]);

    const decide = async event => {
        event.preventDefault();
        const decision = event.nativeEvent.submitter?.value;
        const userCode = code.trim();
        if (pending || !userCode || !outcomes[decision]) return;
        setPending(true);
        setError('');
        setResult(null);
        try {
            await nativeRequest(`${path}/decision`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user_code: userCode, decision }),
            });
            markSaved();
            setCode('');
            setResult({ decision, message: outcomes[decision](userCode) });
        } catch (failure) {
            if (failure.status === 409 && await showDecided(userCode).catch(() => false)) markSaved();
            else setError(failureMessage(failure));
        } finally {
            setPending(false);
        }
    };

    return <Section title="Authorize a computer" description={`Only for a program that shows you an authorization code and this page’s address (it opens with the code filled in). To connect a computer yourself, use Connect computer above. Approving or denying applies to ${projectName ? `the project ${projectName}` : 'this workspace'}.`}>
        {error && <div role="alert" className="alert alert-danger">{error}</div>}
        {result && <div role="status" className={`alert ${result.decision === 'approve' ? 'alert-success' : 'alert-secondary'}`}>{result.message}</div>}
        <form onSubmit={decide}>
            <label className="form-label" htmlFor="user_code">Authorization code</label>
            <input id="user_code" name="user_code" className="form-control mb-3" required autoComplete="off" spellCheck={false}
                value={code} disabled={pending} onChange={event => { setCode(event.target.value); setResult(null); markDirty(); }}/>
            <button type="submit" name="decision" value="approve" className="btn btn-primary" disabled={pending || !code.trim()}>Approve</button>
            <button type="submit" name="decision" value="deny" className="btn btn-white ms-2" disabled={pending || !code.trim()}>Deny</button>
        </form>
    </Section>;
}
