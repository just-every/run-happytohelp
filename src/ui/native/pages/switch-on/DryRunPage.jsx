import React, {useEffect, useState} from 'react';
import {Link} from '@tanstack/react-router';
import {nativeRequest} from '../../transport';
import ReportsTabs from '../reports/ReportsTabs';
import DryRunCase from './DryRunCase';
import {periodText} from './dry-run-words';
import './switch-on.css';
import './dry-run.css';

const views = [
    ['all', 'Every message', () => true],
    ['old', 'What was sent is better', item => !item.reason && item.better === 'old'],
    ['new', 'Your manager’s answer is better', item => !item.reason && item.better === 'new'],
    ['same', 'As good as each other', item => !item.reason && item.better === 'same'],
    ['unknown', 'Nobody can tell', item => !item.reason && item.better === 'unknown'],
    ['by_itself', 'Would have gone out by itself', item => !item.reason && item.leaves === 'by_itself'],
    ['after_first_yes', 'Would have gone out after your first yes', item => !item.reason && item.leaves === 'after_first_yes'],
    ['waits', 'Would have waited for your yes', item => !item.reason && item.leaves === 'waits'],
    ['handed_over', 'Handed to a person', item => !item.reason && item.leaves === 'handed_over'],
    ['unseen', 'Shown to nobody', item => ['held', 'refused'].includes(item.filing?.lands)],
    ['left', 'Not compared', item => item.reason],
];
const side = {old: 'Your old service', new: 'HappyToHelp'};

/** One dry run over the old service's history, with every pair. A link can name the pair to open at. */
export default function DryRunPage({projectId, runId}) {
    const [run, setRun] = useState(null), [error, setError] = useState(''), [view, setView] = useState('all');
    useEffect(() => {
        let active = true;
        setRun(null); setError('');
        nativeRequest(`/api/dashboard/projects/${encodeURIComponent(projectId)}/switch-on/runs/${encodeURIComponent(runId)}`)
            .then(result => { if (active) setRun(result); }).catch(failure => { if (active) setError(failure.message); });
        return () => { active = false; };
    }, [projectId, runId]);
    useEffect(() => {
        if (!run || !window.location.hash) return;
        const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
        target?.scrollIntoView({block: 'start'});
        target?.focus({preventScroll: true});
    }, [run]);
    const shown = run?.cases.filter(views.find(([key]) => key === view)[2]);
    return <div className="switch-on" aria-busy={!run && !error}>
        <ReportsTabs projectId={projectId} activeSection="switch-on"/>
        <p className="dry-run-back"><Link to={`/projects/${projectId}/switch-on`}>Before you switch on</Link></p>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {!run && !error && <p role="status">Loading…</p>}
        {run && <>
            <section className="dry-run-intro" aria-labelledby="dry-run-title">
                <h2 id="dry-run-title">{periodText(run.report.period)}</h2>
                <p>{run.report.headline}</p>
                <p className="switch-on-note">{run.report.basis === 'side_by_side' ? 'Both services really answered these messages.' : 'A comparison with the past. Nothing on this page was sent.'} Made {new Date(run.report.ran_at).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'})}. Days are in {run.report.timezone}.</p>
            </section>
            {run.report.measures.length > 0 && <div className="switch-on-panel dry-run-measures"><table>
                <thead><tr><th scope="col">Of {run.report.cases} fair comparisons</th><th scope="col">{side.old}</th><th scope="col">{side.new}</th></tr></thead>
                <tbody>{run.report.measures.map(measure => <tr key={measure.label}><th scope="row">{measure.label}</th>
                    {['old', 'new'].map(key => <td key={key} className={measure.better === key ? 'is-better' : undefined}>{measure[key] ?? <span aria-label="Does not apply">–</span>}{measure.better === key && <span className="visually-hidden"> (better)</span>}</td>)}</tr>)}</tbody>
            </table></div>}
            {run.report.not_compared.length > 0 && <section className="switch-on-panel switch-on-needs"><h2>What this cannot show</h2><ul>{run.report.not_compared.map(text => <li key={text}>{text}</li>)}</ul></section>}
            {run.report.looked_through > 0 && <section aria-labelledby="dry-run-cases">
                <div className="switch-on-heading"><h2 id="dry-run-cases">Message by message</h2>
                    <label>Show<select className="form-select" value={view} onChange={event => setView(event.target.value)}>{views.map(([key, label, match]) => <option key={key} value={key}>{label} ({run.cases.filter(match).length})</option>)}</select></label></div>
                {run.cases.length < run.report.looked_through && <p className="switch-on-note">Messages your manager has not looked at, or whose customer was erased since, are not listed.</p>}
                {!shown.length && <p role="status" className="switch-on-none">No messages here.</p>}
                <ol className="switch-on-turns">{shown.map((item, index) => <li key={`${item.key}:${index}`}><DryRunCase projectId={projectId} item={item}/></li>)}</ol>
            </section>}
        </>}
    </div>;
}
