import React, {useCallback, useEffect, useState} from 'react';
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
    ['money', 'Money your team didn’t mention'],
    ['different', 'It would have answered differently'],
    ['well', 'It would have answered well'],
    ['reply', 'It would have replied'],
    ['hold', 'It would have waited for you or your team'],
    ['needs', 'It needs something from you'],
    ['outside', 'It would have sent a second reply'],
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
    const load = useCallback(() => nativeRequest(`${endpoint}?days=${days}&view=${view}&page=${page}`), [endpoint, days, view, page]);
    useEffect(() => {
        let active = true;
        setLoading(true); setError('');
        load().then(result => { if (active) setReport(result); }).catch(failure => { if (active) { setError(failure.message); setReport(null); } }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [load]);
    // The message is not on the page yet when the browser looks for it.
    const [arrived, setArrived] = useState(false);
    useEffect(() => { if (report && !arrived) { setArrived(true); if (named) document.getElementById(named)?.scrollIntoView(); } }, [report, arrived, named]);
    const show = next => { setView(next); setPage(1); };
    const mark = async (turn, state) => {
        await nativeRequest(`${endpoint}/${encodeURIComponent(turn.message_id)}/outside`, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({state})});
        setReport(await load());
    };
    const totals = report?.totals;
    return <div className="switch-on" aria-busy={loading}>
        <ReportsTabs projectId={projectId} activeSection="switch-on"/>
        <div className="switch-on-intro">
            <p>What your manager would have done with recent support messages, next to what happened. <strong>Nothing on this page was sent.</strong></p>
            <label>Messages from<select className="form-select" value={days} onChange={event => { setDays(Number(event.target.value)); setPage(1); }}>{periods.map(value => <option key={value} value={value}>Last {value} days</option>)}</select></label>
        </div>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {!report && loading && <p role="status">Loading…</p>}
        {report && <>
            <SwitchOnSummary endpoint={endpoint} totals={totals} needs={report.needs} handling={report.happytohelp} days={report.days} onShow={show}/>
            {(totals.looked_at > 0 || view !== 'looked') && <section aria-labelledby="switch-on-messages">
                <div className="switch-on-heading"><h2 id="switch-on-messages">{view === 'looked' && totals.well + totals.different + totals.wrong + totals.better_old + totals.better_new + totals.better_same + totals.nobody_can_tell > 0 ? 'Message by message, worst first' : 'Message by message'}</h2>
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
