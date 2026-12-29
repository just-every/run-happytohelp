import React, {useState} from 'react';
import {Link} from '@tanstack/react-router';
import MessageMailStatus from '../../../dashboard/components/MessageMailStatus';
import MessageChannelStatus from '../../../../modules/support-channels/MessageChannelStatus';
import {duration} from '../../../../modules/switch-on/duration';
import DraftSources from './DraftSources';

const would = {reply: 'Proposed reply', act: 'Would act without replying', hold: 'Would hold the message', none: 'Would leave it alone'};
const verdicts = {wrong: 'Wrong', different: 'Different', well: 'As good'};
const moneyChecks = {
    different: 'Check the money this adds to the recorded answer.',
    unverified: 'Check the money here. No answer text is available to compare.',
    ungraded: 'Check this money proposal. The words have no grade.',
};
const served = {old: 'What you had served this customer better.', new: 'HappyToHelp would have served this customer better.', same: 'Both serve this customer as well as each other.', unknown: 'Nobody can tell who served this customer better.'};
const authors = {assistant: 'The AI assistant', sponsored: 'Your manager', staff: 'Your team', imported_staff: 'Your team, in your old service'};
const when = at => at ? new Date(at).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'medium'}) : '';

export default function SwitchOnTurn({projectId, turn, onMark}) {
    const {manager, actual, compared, source} = turn;
    return <article className="switch-on-turn">
        <header>
            <Link to={`/projects/${projectId}/conversations/${turn.conversation_id}`}>{turn.subject || 'Open conversation'}</Link>
            <span className="switch-on-note">{source ? `Ticket from ${source.desk} #${source.ticket}${source.message ? ` · message ${source.message}` : ''}` : turn.channel}</span>
            <time dateTime={new Date(turn.created_at).toISOString()}>{source?.time_provenance === 'conversation-created-context' && 'Ticket created · '}{when(turn.created_at)}</time>
        </header>
        {manager && <p className={`switch-on-verdict is-${compared?.better === 'old' ? 'wrong' : compared?.verdict}`}>
            <strong>{manager.rewritten && 'Latest revision · '}<Judgment compared={compared} choice={manager.would}/></strong> {compared?.why}
        </p>}
        <div className="switch-on-sides">
            <section><h3>The customer wrote</h3><Words text={turn.customer}/>
                {turn.before && <details><summary className="switch-on-link">What your team had told them before</summary><Words text={turn.before} quoted/></details>}</section>
            <section><h3>Your manager’s proposal</h3>
                {manager ? <>
                    {manager.rewritten && <div className="switch-on-first">
                        <h4>First proposal</h4>
                        {manager.first ? <>
                            <Proposal proposal={manager.first}/>
                            <p><strong><Judgment compared={manager.first.compared} choice={manager.first.would}/></strong> {manager.first.compared?.why}</p>
                        </> : <p className="switch-on-note">The first proposal wasn’t kept. Its words and grade are unknown.</p>}
                        <h4>Latest revision</h4>
                        <p className="switch-on-note">The manager may already have seen the answer.</p>
                    </div>}
                    <Proposal proposal={manager}/>
                    {manager.reply && <DraftSources projectId={projectId} turn={turn}/>}
                </>
                    : <p className="switch-on-note">{turn.left_out ? `Left out. ${turn.left_out}` : 'Not looked at yet.'}</p>}
            </section>
            <section><h3>What happened</h3><Actual actual={actual}/><Mark turn={turn} onMark={onMark}/></section>
        </div>
        {turn.happytohelp && <Itself projectId={projectId} handling={turn.happytohelp}/>}
    </article>;
}

function Judgment({compared, choice}) {
    const words = choice === 'hold' ? 'Held without a word grade' : choice !== 'reply' ? 'No reply proposed' : compared?.verdict ? `Words · ${verdicts[compared.verdict]}` : 'No word grade recorded';
    return <>{words}. {served[compared?.better] || 'No service judgment recorded.'}</>;
}

function Proposal({proposal}) {
    const {would: choice, needs, action, reply, money_review: money, recorded_at: at} = proposal;
    const held = choice === 'hold';
    return <>
        <p className={`switch-on-state is-${choice}`}>{held && needs ? 'Held for your input' : would[choice]}</p>
        <p className="switch-on-note">{at ? `Recorded ${when(at)}` : 'Recording time unknown'}</p>
        {action && <p>{held && <strong>Action or reason · </strong>}{action}</p>}
        {needs && <p className="switch-on-need"><strong>Needs from you · </strong>{needs}</p>}
        {held && !needs && !action && <p className="switch-on-note">No reason recorded.</p>}
        {held && !reply && <p className="switch-on-note">No reply drafted.</p>}
        {reply && <>{choice !== 'reply' && <p className="switch-on-note">Proposed reply</p>}<Words text={reply} quoted/></>}
        {money && <p className="switch-on-money-mark">{moneyChecks[money]}</p>}
    </>;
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
        {outside?.state === 'answered' && <><p className="switch-on-state">{outside.before_message ? 'Earlier answer somewhere else' : reply ? 'Also answered somewhere else' : 'Answered somewhere else'}</p>
            <p className="switch-on-note">{[when(outside.at) || 'Time unknown', outside.recorded_by === 'person' ? 'Marked by your team' : 'Recorded by your manager'].filter(Boolean).join(' · ')}</p>
            {outside.text ? <Words text={outside.text} quoted/> : <p className="switch-on-note">No outside answer text on file.</p>}
            {outside.before_message && <p className="switch-on-need">This answer was given before the customer wrote this message, so it does not count as an answer to it.</p>}</>}
        {(reply || state === 'answered_outside') && <p className="switch-on-note">{actual.elapsed_seconds === null ? 'No usable interval for the median.' : `Time to recorded reply · ${duration(actual.elapsed_seconds)}`}</p>}
        {state === 'not_answered' && <><p className="switch-on-state">Nobody answered</p><p className="switch-on-note">{outside.recorded_by === 'person' ? 'Marked by your team' : 'Recorded by your manager'}</p></>}
        {state === 'unknown' && <><p className="switch-on-state is-unknown">We don’t know</p><p className="switch-on-note">{outside ? 'No answer to this message is recorded.' : 'No answer is recorded.'} Check the original ticket.</p></>}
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
