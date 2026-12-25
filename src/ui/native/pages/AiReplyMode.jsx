import React, { useEffect, useRef, useState } from 'react';
import { AI_REPLIES_ANCHOR } from './AiAnswersNote';
import { nativeRequest } from '../transport';

const modes = [['auto', 'Send automatically'], ['draft', 'Draft for my team'], ['off', 'Off']];
const labelOf = mode => modes.find(([option]) => option === mode)?.[1] || mode;
const sentence = text => /[.!?]$/.test(text) ? text : `${text}.`;

/** The workspace's AI reply mode, saved as it changes. Only `ai_reply_mode` is sent. The select shows what
 *  stands chosen (`mode`, updated through `onSaved`), also while a Pause or Stop of the agents holds AI; while a change saves it shows that choice, busy. A failed save
 *  returns it to the saved mode, and the error beside it names the choice that was not saved, so choosing it
 *  again retries. `because` says the mode in force and why: a rule of the owner's Business can make it draft. */
export default function AiReplyMode({ base, mode, because, onSaved }) {
    const saved = mode || 'auto';
    useEffect(() => { if (window.location.hash === `#${AI_REPLIES_ANCHOR}`) document.getElementById(AI_REPLIES_ANCHOR)?.scrollIntoView({ block: 'center' }); }, []);
    const [pending, setPending] = useState(null), [error, setError] = useState('');
    const latest = useRef(0);
    const change = async next => {
        const request = ++latest.current;
        setPending(next); setError('');
        try {
            const { data } = await nativeRequest(`${base}/ai`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ai_reply_mode: next }) });
            onSaved(data);
        } catch (e) {
            const reason = e.status ? sentence(e.message) : 'Check your connection.';
            if (request === latest.current) setError(`“${labelOf(next)}” was not saved. ${reason}${e.status === 403 ? '' : ' Choose it again to retry.'}`);
        } finally { if (request === latest.current) setPending(null); }
    };
    return <div className="form-group mb-4">
        <label htmlFor="ai_reply_mode" className="form-label">AI replies</label>
        <select id="ai_reply_mode" name="ai_reply_mode" className={`form-select${error ? ' is-invalid' : ''}`} value={pending || saved} aria-busy={pending !== null || undefined} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? 'ai_reply_mode-error' : because ? 'ai_reply_mode-because' : undefined} onChange={event => change(event.target.value)}>
            {modes.map(([option, label]) => <option key={option} value={option}>{label}</option>)}
        </select>
        {because && pending === null && <p id="ai_reply_mode-because" className="settings-note mb-0">{because}</p>}
        {error && <div id="ai_reply_mode-error" className="invalid-feedback d-block" role="alert">{error}</div>}
    </div>;
}
