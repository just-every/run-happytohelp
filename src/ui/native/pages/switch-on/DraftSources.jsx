import React, {useEffect, useState} from 'react';
import {Link} from '@tanstack/react-router';
import {nativeRequest} from '../../transport';
import {heading, moreItems, nameOf, notLookedIn, otherHeading, statementOf} from '../../../../modules/draft-sources/words';
import './draft-sources.css';

/** Where the dates, amounts, numbers and payments in the manager's reply are written down, read when the page opens. */
export default function DraftSources({projectId, turn}) {
    const [sources, setSources] = useState(null), [failed, setFailed] = useState(false);
    const {message_id: message, manager: {recorded_at: recorded}} = turn;
    useEffect(() => {
        let active = true;
        setSources(null); setFailed(false);
        nativeRequest(`/api/dashboard/projects/${encodeURIComponent(projectId)}/switch-on/${encodeURIComponent(message)}/sources`)
            .then(result => { if (active) setSources(result); }).catch(() => { if (active) setFailed(true); });
        return () => { active = false; };
    }, [projectId, message, recorded]);
    if (failed) return <p className="switch-on-note" role="status">We couldn’t look up where this reply has its details from. Open the page again to try once more.</p>;
    if (!sources?.items.length) return null;
    return <div className="draft-sources"><h4>Where this is written down</h4>
        <dl>{sources.items.map((item, index) => <div key={index} className={item.state === 'record' && !item.says_something_else.length ? undefined : 'is-open'}>
            <dt>{nameOf(item)}</dt>
            <dd>{statementOf(item) && <p>“{statementOf(item)}”</p>}
                <p><strong>{heading(item)}</strong></p>{item.written_in.map(written => <Place key={written.from + written.id} projectId={projectId} written={written}/>)}
                {item.says_something_else.length > 0 && <><p><strong>{otherHeading(item)}</strong></p>{item.says_something_else.map(written => <Place key={written.from + written.id} projectId={projectId} written={written}/>)}</>}</dd>
        </div>)}</dl>
        {[moreItems(sources.more), notLookedIn(sources.not_looked_in)].filter(Boolean).map(text => <p key={text} className="switch-on-note">{text}</p>)}
    </div>;
}

function Place({projectId, written}) {
    const {from, id, label, link, quote} = written;
    return <div className="draft-sources-place">{from === 'article' ? <Link to={`/projects/${projectId}/articles/${id}`}>{label}</Link> : link ? <a href={link} target="_blank" rel="noreferrer">{label}</a> : label}
        {quote && <q>{quote}</q>}</div>;
}
