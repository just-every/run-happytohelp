import { useEffect, useState } from 'react';
import IdentityFrame from './IdentityFrame';
import LinkProblem from './LinkProblem';
import { Alert } from './fields';
import { postJson, useHydrated, type LinkProblemState } from './hooks';
import { useInstallationName } from './installation-name';

// Confirming is an explicit action: opening the link only reads it, so mail scanners that fetch links change nothing.
export default function ConfirmEmail() {
    const ready = useHydrated(), name = useInstallationName();
    const [token, setToken] = useState(''), [info, setInfo] = useState<{ state: LinkProblemState | 'valid'; email?: string } | null>(null);
    const [error, setError] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
    useEffect(() => {
        const found = new URLSearchParams(location.search).get('token')?.trim() || '';
        setToken(found);
        if (!found) { setInfo({ state: 'missing' }); return; }
        postJson('/api/identity/email-change/status', { token: found }).then(setInfo).catch(problem => setError(problem.message));
    }, []);
    const confirm = async () => {
        setBusy(true); setError('');
        try { await postJson('/api/identity/email-change/confirm', { token }); setDone(true); } catch (problem: any) { setError(problem.message); } finally { setBusy(false); }
    };
    if (done) return <IdentityFrame>
        <h1>Email confirmed</h1>
        <p className="id-lede">Sign in with <strong>{info?.email}</strong> from now on.</p>
        <div className="id-actions"><a className="pill pill--ink" href="/login">Sign in</a></div>
    </IdentityFrame>;
    if (!info) return <IdentityFrame><h1>Confirm your new email</h1>{error ? <Alert>{error}</Alert> : <p className="id-lede" role="status">Checking your link…</p>}</IdentityFrame>;
    if (info.state !== 'valid') return <IdentityFrame><LinkProblem state={info.state} noun="confirmation"><a className="pill pill--ink" href="/login">Sign in</a></LinkProblem></IdentityFrame>;
    return <IdentityFrame>
        <h1>Confirm your new email</h1>
        <p className="id-lede">Make <strong>{info.email}</strong> your {name} sign-in email.</p>
        <Alert>{error}</Alert>
        <div className="id-actions"><button className="pill pill--ink" disabled={busy || !ready} onClick={confirm}>{busy ? 'Confirming…' : 'Confirm email'}</button></div>
        <div className="id-links"><a href="/login">Sign in</a></div>
    </IdentityFrame>;
}
