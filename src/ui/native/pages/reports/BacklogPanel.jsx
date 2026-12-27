import React from 'react';
import {reportCount} from './report-format';

const ageRanges = new Map([
    ['days_1_3', '1 to under 3\u00a0days'],
    ['days_3_7', '3 to under 7\u00a0days'],
    ['days_7_30', '7 to under 30\u00a0days'],
]);

// Rounded hours can appear to cross a boundary before the ticket does.
function oldestAge(milliseconds) {
    if (!Number.isFinite(milliseconds) || milliseconds < 0) return 'Unavailable';
    if (milliseconds === 0) return '0 sec';
    const days = Math.floor(milliseconds / 86_400_000);
    const hours = Math.floor(milliseconds / 3_600_000) % 24;
    const minutes = Math.floor(milliseconds / 60_000) % 60;
    const seconds = (milliseconds % 60_000) / 1000;
    return [
        days && `${reportCount(days)}\u00a0${days === 1 ? 'day' : 'days'}`,
        hours && `${hours}\u00a0hr`,
        minutes && `${minutes}\u00a0min`,
        seconds && `${seconds}\u00a0sec`,
    ].filter(Boolean).join(' ');
}

export default function BacklogPanel({backlog}) {
    const peak = Math.max(1, ...backlog.buckets.map(bucket => bucket.count));
    // Give every bar the same scale, even when the counts have different widths.
    const countStyle = {minWidth: `${reportCount(peak).length}ch`, fontVariantNumeric: 'tabular-nums', textAlign: 'right'};
    return <section className="team-report-card" aria-labelledby="team-backlog-heading">
        <div className="team-report-card-heading"><h3 id="team-backlog-heading">Backlog age</h3><span>{reportCount(backlog.total)} unresolved</span></div>
        <p className="team-report-muted">
            Tickets count if they were unresolved when the report ran and created before the selected end date.
            They can predate the start. This report can’t reconstruct a past closing count.
        </p>
        {backlog.total ? <>
            <p className="team-report-muted">Age runs from creation to report generation. A day is 24 hours.</p>
            <div className="team-report-card-heading"><span>Oldest ticket age</span><strong>{oldestAge(backlog.oldest_age_ms)}</strong></div>
            <ul className="team-report-age-buckets">
                {backlog.buckets.map(bucket => <li key={bucket.id}>
                    <span>{ageRanges.get(bucket.id) ?? bucket.label}</span>
                    <span className="team-report-age-track" aria-hidden="true"><span style={{width: `${bucket.count / peak * 100}%`}}/></span>
                    <strong style={countStyle}>{reportCount(bucket.count)}</strong>
                </li>)}
            </ul>
        </> : <p role="status">No unresolved tickets for this selection.</p>}
    </section>;
}
