import React, {useCallback, useEffect, useState} from 'react';
import {useSearch} from '@tanstack/react-router';
import {nativeRequest} from '../../transport';
import ReportsTabs from '../reports/ReportsTabs';
import DryRunList from './DryRunList';
import DryRunPage from './DryRunPage';
import SwitchOnSummary from './SwitchOnSummary';
import SwitchOnTurn from './SwitchOnTurn';
import './switch-on.css';

const views = [
    ['looked', 'Everything your manager looked at'],
    ['reply', 'It would have replied'],
    ['hold', 'It would have waited for you'],
    ['needs', 'It needs something from you'],
    ['outside', 'It would have sent a second reply'],
    ['unknown', 'We don’t know what happened'],
    ['not_looked', 'Not looked at yet'],
];

/** The link of a dry run opens that run; without one this is the replay itself. */
export default function SwitchOnPage({projectId}) {
    const {run} = useSearch({strict: false});
    return run ? <DryRunPage projectId={projectId} runId={String(run)}/> : <Replay projectId={projectId}/>;
}

/** What a manager would have done with recent support messages, beside what happened, before sending is turned on. */
function Replay({projectId}) {
    const [days, setDays] = useState(14), [view, setView] = useState('looked'), [page, setPage] = useState(1);
    const [report, setReport] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
    const endpoint = `/api/dashboard/projects/${encodeURIComponent(projectId)}/switch-on`;
    const load = useCallback(() => nativeRequest(`${endpoint}?days=${days}&view=${view}&page=${page}`), [endpoint, days, view, page]);
    useEffect(() => {
        let active = true;
        setLoading(true); setError('');
        load().then(result => { if (active) setReport(result); }).catch(failure => { if (active) { setError(failure.message); setReport(null); } }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [load]);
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
            <label>Messages from<select className="form-select" value={days} onChange={event => { setDays(Number(event.target.value)); setPage(1); }}>{[7, 14, 30, 90].map(value => <option key={value} value={value}>Last {value} days</option>)}</select></label>
        </div>
        <DryRunList projectId={projectId}/>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {!report && loading && <p role="status">Loading…</p>}
        {report && <>
            <SwitchOnSummary totals={totals} needs={report.needs} days={report.days} onShow={show}/>
            {(totals.looked_at > 0 || view !== 'looked') && <section aria-labelledby="switch-on-messages">
                <div className="switch-on-heading"><h2 id="switch-on-messages">Message by message</h2>
                    <label>Show<select className="form-select" value={view} onChange={event => show(event.target.value)}>{views.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
                {!report.turns.length && !loading && <p role="status" className="switch-on-none">No messages here.</p>}
                <ol className="switch-on-turns">{report.turns.map(turn => <li key={turn.message_id}><SwitchOnTurn projectId={projectId} turn={turn} onMark={mark}/></li>)}</ol>
                {(page > 1 || report.next_page) && <nav className="switch-on-pages" aria-label="Pages">
                    <button type="button" className="btn btn-white" disabled={loading || page === 1} onClick={() => setPage(page - 1)}>Newer</button>
                    <button type="button" className="btn btn-white" disabled={loading || !report.next_page} onClick={() => setPage(report.next_page)}>Older</button>
                </nav>}
            </section>}
        </>}
    </div>;
}
