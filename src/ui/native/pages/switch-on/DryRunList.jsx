import React, {useEffect, useState} from 'react';
import {Link} from '@tanstack/react-router';
import {nativeRequest} from '../../transport';
import {periodText} from './dry-run-words';

/** The latest comparisons of a past period with the old service. Nothing shows until an agent has made one. */
export default function DryRunList({projectId}) {
    const [runs, setRuns] = useState([]), [failed, setFailed] = useState(false);
    useEffect(() => {
        let active = true;
        nativeRequest(`/api/dashboard/projects/${encodeURIComponent(projectId)}/switch-on/runs`)
            .then(result => { if (active) setRuns(result.runs); }).catch(() => { if (active) setFailed(true); });
        return () => { active = false; };
    }, [projectId]);
    if (failed) return <p role="alert" className="text-danger">We couldn’t load the comparisons with your old service. Open the page again to try once more.</p>;
    if (!runs.length) return null;
    return <section className="switch-on-panel dry-run-list"><h2>Compared with your old service</h2>
        <ul>{runs.map(run => <li key={run.id}><Link to={`/projects/${projectId}/switch-on`} search={{run: run.id}}>{periodText(run.period)}</Link><p>{run.headline}</p></li>)}</ul>
    </section>;
}
