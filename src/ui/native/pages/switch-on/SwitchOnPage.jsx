import React, {useEffect, useState} from 'react';
import {nativeRequest} from '../../transport';
import ReportsTabs from '../reports/ReportsTabs';
import SwitchOnSummary from './SwitchOnSummary';
import SwitchOnTurn from './SwitchOnTurn';
import './switch-on.css';

const views = [
    ['looked', 'Everything your manager looked at'],
    ['better_old', 'What you had served better'],
    ['nobody_can_tell', 'Nobody can tell who served better'],
    ['better_new', 'HappyToHelp would have served better'],
    ['better_same', 'Both served as well'],
    ['not_judged', 'Not judged yet who served better'],
    ['wrong', 'It would have been wrong'],
    ['money', 'Check money in first or latest proposals'],
    ['rewritten', 'Revised proposals'],
    ['to_compare', 'Waiting for a word grade'],
    ['no_answer', 'Missing actual answer text'],
    ['different', 'It would have answered differently'],
    ['well', 'It would have answered well'],
    ['reply', 'It would have replied'],
    ['hold', 'It would have held the message'],
    ['needs', 'It needs something from you'],
    ['outside', 'Possible overlap with an outside answer'],
    ['not_answered', 'Marked unanswered'],
    ['unknown', 'We don’t know what happened'],
    ['not_looked', 'Not looked at yet'],
    ['left_out', 'Left out: not a customer today'],
];

const periods = [7, 14, 30, 90];

/** What a manager would have done with recent support messages, beside what happened, before sending is turned on. */
export default function SwitchOnPage({projectId}) {
    // The manager's link opens the period it went through, and can name one message in one list.
    const [asked] = useState(() => new URLSearchParams(window.location.search)), [named] = useState(() => decodeURIComponent(window.location.hash.slice(1)));
    const [days, setDays] = useState(() => periods.find(value => String(value) === asked.get('days')) ?? 14), [view, setView] = useState(() => views.find(([value]) => value === asked.get('view'))?.[0] ?? 'looked'), [page, setPage] = useState(1);
    const [report, setReport] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
    const endpoint = `/api/dashboard/projects/${encodeURIComponent(projectId)}/switch-on`;
    const [revision, refresh] = useState(0);
    useEffect(() => {
        let active = true;
        setLoading(true); setError('');
        // A correction changes both the comparisons and the sample behind /on.
        Promise.all([
            nativeRequest(`${endpoint}?days=${days}&view=${view}&page=${page}`),
            nativeRequest(`${endpoint}/on?days=${days}`).catch(failure => ({error: failure.message})),
        ]).then(([result, on]) => { if (active) setReport({...result, on}); }).catch(failure => { if (active) { setError(failure.message); setReport(null); } }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [endpoint, days, view, page, revision]);
    // The message is not on the page yet when the browser looks for it.
    const [arrived, setArrived] = useState(false);
    useEffect(() => { if (report && !arrived) { setArrived(true); if (named) document.getElementById(named)?.scrollIntoView(); } }, [report, arrived, named]);
    const show = next => {
        setView(next); setPage(1);
        document.getElementById('switch-on-messages')?.focus();
    };
    const mark = async (turn, state) => {
        await nativeRequest(`${endpoint}/${encodeURIComponent(turn.message_id)}/outside`, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({state})});
        refresh(value => value + 1);
    };
    const totals = report?.totals;
    return <div className="switch-on" aria-busy={loading}>
        <ReportsTabs projectId={projectId} activeSection="switch-on"/>
        <div className="switch-on-intro">
            <p>Compare your manager’s proposals with the replies on file. <strong>This review approves and sends nothing.</strong></p>
            <label>Messages from<select className="form-select" value={days} onChange={event => { setDays(Number(event.target.value)); setPage(1); }}>{periods.map(value => <option key={value} value={value}>Last {value} days</option>)}</select></label>
        </div>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {!report && loading && <p role="status">Loading…</p>}
        {report && <>
            <SwitchOnSummary report={report} onShow={show}/>
            {(totals.looked_at > 0 || view !== 'looked') && <section aria-labelledby="switch-on-messages">
                <div className="switch-on-heading"><h2 tabIndex={-1} id="switch-on-messages">{view === 'looked' && totals.well + totals.different + totals.wrong + totals.better_old + totals.better_new + totals.better_same + totals.nobody_can_tell > 0 ? 'Message by message, worst first' : 'Message by message'}</h2>
                    <label>Show<select className="form-select" value={view} onChange={event => show(event.target.value)}>{views.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
                {!report.turns.length && !loading && <p role="status" className="switch-on-none">No messages here.</p>}
                <ol className="switch-on-turns">{report.turns.map(turn => <li key={turn.message_id} id={`turn-${turn.message_id}`} className={named === `turn-${turn.message_id}` ? 'is-named' : undefined}><SwitchOnTurn projectId={projectId} turn={turn} onMark={mark}/></li>)}</ol>
                {(page > 1 || report.next_page) && <nav className="switch-on-pages" aria-label="Pages">
                    <button type="button" className="btn btn-white" disabled={loading || page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                    <button type="button" className="btn btn-white" disabled={loading || !report.next_page} onClick={() => setPage(report.next_page)}>Next</button>
                </nav>}
            </section>}
        </>}
    </div>;
}
