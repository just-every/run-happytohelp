import React, {useEffect, useState} from 'react';
import {nativeRequest} from '../../transport';
import {holdMeasures} from '../../../../modules/switch-on/holds';
import {duration} from '../../../../modules/switch-on/duration';

const asks = {
    first_reply_asks: 'Your manager’s first reply waits for your yes. After it, the others go out without asking.',
    each_reply_asks: 'Your policy asks for your yes on every reply, so today none goes out without you.',
    allowed_with_review: 'A person looks at each reply after it has gone out.',
    allowed: '',
};

/** What these recorded answers would do if sending were on, under today's rules. */
export default function SwitchedOn({endpoint, days}) {
    const [on, setOn] = useState(null), [error, setError] = useState('');
    useEffect(() => {
        let active = true;
        setError('');
        nativeRequest(`${endpoint}/on?days=${days}`).then(result => { if (active) setOn(result); }).catch(failure => { if (active) { setOn(null); setError(failure.message); } });
        return () => { active = false; };
    }, [endpoint, days]);
    if (error) return <p role="alert" className="text-danger">{error}</p>;
    if (!on) return null;
    const {by_itself: goes, waits, hold_without_draft: withoutDraft, money, money_asked: asked, mentions_held: held, no_reply: none, permission, mail, team} = on;
    const notes = [
        held && 'Your policy holds every mention of money: a reply that names a sum, a currency or something like a refund waits for your yes, whatever your manager says about it.',
        money > 0 && (held ? `${money} of those that wait ${money === 1 ? 'mentions' : 'mention'} money.` : `${money} of those that wait ${money === 1 ? 'names' : 'name'} a sum that is not in your published help articles. Such a reply needs a yes of its own.`),
        asked > 0 && `${asked} of those that go out without you ${asked === 1 ? 'speaks' : 'speak'} of money. HappyToHelp asks your manager to look at ${asked === 1 ? 'it' : 'each'} once more, and what your manager says decides about money waits for you.`,
        asks[permission] ?? 'Your policy doesn’t let your manager send replies yet, so none goes out until you change it.',
        mail ? 'Email is on in HappyToHelp now.' : 'Email is still off in HappyToHelp, so nothing reaches a customer by email today.',
        team && `Your team’s typical time to an answer was ${duration(team.seconds)}, over ${team.answers} ${team.answers === 1 ? 'answer' : 'answers'}.`,
    ].filter(Boolean);
    return <section className="switch-on-panel switch-on-on"><h2>If you switch on</h2>
        <dl>{[['Replies that go out without you', goes], ['Answers that wait, including held drafts', waits], ['Holds without a proposed reply', withoutDraft], ['Messages that get no reply', none]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {(withoutDraft + on.hold_draft) > 0 && <><h3>Of the messages held</h3>
            <dl>{holdMeasures(on).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>}
        <ul className="switch-on-note">{notes.map(note => <li key={note}>{note}</li>)}</ul>
    </section>;
}
