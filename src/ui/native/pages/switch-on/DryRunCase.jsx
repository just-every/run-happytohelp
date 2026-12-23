import React from 'react';
import {Link} from '@tanstack/react-router';
import {duration} from '../../../../modules/switch-on/dry-run/duration';
import {Words} from './SwitchOnTurn';
import {judgements, reasons, wouldLeave} from './dry-run-words';

const when = at => new Date(at).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'});

/** One message of the old service: what was really sent beside what HappyToHelp would have done. */
export default function DryRunCase({projectId, item}) {
    const {old, leaves} = item, title = item.title || 'Customer message';
    return <article className="switch-on-turn" id={`case-${item.key}`} tabIndex={-1}>
        <header>{item.conversation_id ? <Link to={`/projects/${projectId}/conversations/${item.conversation_id}`}>{title}</Link> : <strong>{title}</strong>}<time dateTime={new Date(item.at).toISOString()}>{when(item.at)}</time></header>
        <div className={`dry-run-judgement${item.reason ? '' : ` is-${item.better}`}`}>
            <p><strong>{item.reason ? 'Not compared' : judgements[item.better]}</strong></p>
            {item.reason && <p>{reasons[item.reason]}</p>}
            {item.note && <p>{item.note}</p>}
            {item.changed && <p>Your manager changed its answer after this comparison was made. The new one is shown.</p>}
        </div>
        <div className="switch-on-sides">
            <section><h3>The customer wrote</h3><Words text={item.customer}/></section>
            <section><h3>What really happened</h3>
                {old.state === 'answered' ? <>{item.old_seconds !== null && <p className="switch-on-state">{old.text ? 'Answered' : 'Done'} after {duration(item.old_seconds)}</p>}
                    {old.did && <p>{old.did}</p>}
                    {old.text ? <Words text={old.text} quoted/> : !old.did && <p className="switch-on-note">The words are not recorded.</p>}</>
                    : <p className="switch-on-state">{old.state === 'not_answered' ? 'Nobody answered' : 'We don’t know'}</p>}
            </section>
            <section><h3>{item.ran_at === null ? 'HappyToHelp would have' : 'HappyToHelp also sent'}</h3>
                {item.ran_at === null && <p className="switch-on-state">{wouldLeave[leaves]}</p>}
                {item.new_seconds !== null && <p className="switch-on-note">{item.ran_at === null ? `Written in ${duration(item.new_seconds)}` : `Answered after ${duration(item.new_seconds)}`}</p>}
                {item.action && <p>{item.action}</p>}
                {item.reply && leaves === 'handed_over' && <p className="switch-on-note">Its line to the customer meanwhile:</p>}
                {item.reply && <Words text={item.reply} quoted/>}
                {item.ask_owner && <p className="switch-on-note">Your manager would ask for your own yes to this reply. Its reason: {item.ask_owner}</p>}
                {item.needs && <p className="switch-on-need"><strong>Needs from you:</strong> {item.needs}</p>}
            </section>
        </div>
    </article>;
}
