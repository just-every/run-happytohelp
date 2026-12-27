import React, {useState} from 'react';
import {Link} from '@tanstack/react-router';
import MessageMailStatus from '../../../dashboard/components/MessageMailStatus';
import MessageChannelStatus from '../../../../modules/support-channels/MessageChannelStatus';
import DraftSources from './DraftSources';

const would = {reply: 'Replied', act: 'Done this without replying', hold: 'Held the message', none: 'Left it alone'};
const verdicts = {wrong: 'Wrong', different: 'Different', well: 'As good'};
const served = {old: 'What you had served this customer better.', new: 'HappyToHelp would have served this customer better.', same: 'Both serve this customer as well as each other.', unknown: 'Nobody can tell who served this customer better.'};
const authors = {assistant: 'The AI assistant', sponsored: 'Your manager', staff: 'Your team', imported_staff: 'Your team, in your old service'};
const when = at => at ? new Date(at).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'}) : '';

export default function SwitchOnTurn({projectId, turn, onMark}) {
    const {manager, actual, compared} = turn;
    return <article className="switch-on-turn">
        <header><Link to={`/projects/${projectId}/conversations/${turn.conversation_id}`}>{turn.subject || 'Open conversation'}</Link><time dateTime={new Date(turn.created_at).toISOString()}>{when(turn.created_at)}</time></header>
        {compared && <p className={`switch-on-verdict is-${compared.better === 'old' ? 'wrong' : compared.verdict}`}><strong>{[served[compared.better], verdicts[compared.verdict] && (compared.better ? `Its words: ${verdicts[compared.verdict].toLowerCase()}.` : verdicts[compared.verdict])].filter(Boolean).join(' ')}</strong> {compared.why}{compared.money && <span className="switch-on-money-mark">Says something about money that your team didn’t</span>}</p>}
        <div className="switch-on-sides">
            <section><h3>The customer wrote</h3><Words text={turn.customer}/>
                {turn.before && <details><summary className="switch-on-link">What your team had told them before</summary><Words text={turn.before} quoted/></details>}</section>
            <section><h3>Your manager would have</h3>
                {manager ? <><p className={`switch-on-state is-${manager.would}`}>{manager.hold?.owner ? 'Held for your input' : would[manager.would]}</p>
                    {manager.action && <p>{manager.hold && <strong>Action or reason: </strong>}{manager.action}</p>}
                    {manager.needs && <p className="switch-on-need"><strong>Needs from you:</strong> {manager.needs}</p>}
                    {manager.hold && !manager.hold.owner && !manager.hold.action && <p className="switch-on-note">No reason recorded.</p>}
                    {manager.hold && !manager.hold.draft && <p className="switch-on-note">No reply drafted.</p>}
                    {manager.reply && <>{manager.would !== 'reply' && <p className="switch-on-note">Proposed reply:</p>}<Words text={manager.reply} quoted/><DraftSources projectId={projectId} turn={turn}/></>}
                    {manager.rewritten && <p className="switch-on-note">Written again after its first try.</p>}</>
                    : <p className="switch-on-note">{turn.left_out ? `Left out. ${turn.left_out}` : 'Not looked at yet.'}</p>}
            </section>
            <section><h3>What happened</h3><Actual actual={actual}/><Mark turn={turn} onMark={onMark}/></section>
        </div>
        {turn.happytohelp && <Itself projectId={projectId} handling={turn.happytohelp}/>}
    </article>;
}

/** What the service does without anybody writing a word: where the message goes, who hears of it and what the customer gets. */
function Itself({projectId, handling}) {
    const {says, with: other, notes, told, mail} = handling;
    const at = value => value ? `${when(value)}. ` : 'When your team solves it. ';
    return <section className="switch-on-itself"><h3>What HappyToHelp itself would have done</h3>
        <p><strong>{says}</strong>{other && <> <Link to={`/projects/${projectId}/conversations/${other.conversation_id}`}>See that conversation</Link></>}</p>
        {notes.map(note => <p key={note}>{note}</p>)}
        <dl>
            <div><dt>Who is told</dt><dd>{told.length ? told.map(item => <p key={item.why + item.at}>{at(item.at)}{item.says}</p>) : <p>Nobody.</p>}</dd></div>
            <div><dt>What the customer gets by mail</dt><dd>{mail.length ? mail.map((item, index) => <p key={index}>{at(item.at)}{item.says}</p>) : <p>Nothing.</p>}</dd></div>
        </dl>
    </section>;
}

function Actual({actual}) {
    const {reply, outside, state} = actual;
    return <>
        {reply && <><p className="switch-on-state">{authors[reply.by] || 'Someone'} replied</p><p className="switch-on-note">{when(reply.at)}</p>
            {reply.text === null ? <p className="switch-on-note">That reply was deleted.</p> : <Words text={reply.text} quoted/>}
            {!reply.imported && <><MessageMailStatus status={reply.email} chatCustomer={reply.in_chat ? 'the customer' : null}/><MessageChannelStatus status={reply.channel}/></>}</>}
        {outside?.state === 'answered' && <><p className="switch-on-state">{reply ? 'Also answered somewhere else' : 'Answered somewhere else'}</p>
            <p className="switch-on-note">{[when(outside.at), outside.recorded_by === 'person' ? 'Marked by your team' : 'Recorded by your manager'].filter(Boolean).join(' · ')}</p>
            {outside.text && <Words text={outside.text} quoted/>}</>}
        {state === 'not_answered' && <><p className="switch-on-state">Nobody answered</p><p className="switch-on-note">{outside.recorded_by === 'person' ? 'Marked by your team' : 'Recorded by your manager'}</p></>}
        {state === 'unknown' && <><p className="switch-on-state is-unknown">We don’t know</p><p className="switch-on-note">There is no reply in HappyToHelp.</p></>}
    </>;
}

function Mark({turn, onMark}) {
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    const {state, outside} = turn.actual;
    const run = async value => { setBusy(true); setError(''); try { await onMark(turn, value); } catch (failure) { setError(failure.message); } finally { setBusy(false); } };
    return <div className="switch-on-mark">
        {state === 'unknown' && <><button type="button" className="btn btn-sm btn-white" disabled={busy} onClick={() => run('answered')}>I answered elsewhere</button><button type="button" className="btn btn-sm btn-white" disabled={busy} onClick={() => run('not_answered')}>Nobody answered</button></>}
        {outside && (outside.state === 'answered' || state === 'not_answered') && <button type="button" className="switch-on-link" disabled={busy} onClick={() => run(null)}>That’s wrong, clear it</button>}
        {error && <p role="alert" className="text-danger">{error}</p>}
    </div>;
}

function Words({text, quoted}) {
    const [open, setOpen] = useState(false), long = text.length > 700;
    return <div className={quoted ? 'switch-on-words is-quoted' : 'switch-on-words'}><p>{long && !open ? `${text.slice(0, 600).trimEnd()}…` : text}</p>
        {long && <button type="button" className="switch-on-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Show all of it'}</button>}</div>;
}
