import React, {useEffect, useState} from 'react';
import {nativeRequest} from '../../transport';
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
    const {by_itself: goes, waits, handed, money, no_reply: none, permission, mail, team} = on;
    const notes = [
        money > 0 && `${money} of those that wait ${money === 1 ? 'is' : 'are'} about money. HappyToHelp holds such a reply for a yes of its own.`,
        asks[permission] ?? 'Your policy doesn’t let your manager send replies yet, so none goes out until you change it.',
        mail ? 'Email is on in HappyToHelp now.' : 'Email is still off in HappyToHelp, so nothing reaches a customer by email today.',
        team && `Your team’s typical time to an answer was ${duration(team.seconds)}, over ${team.answers} ${team.answers === 1 ? 'answer' : 'answers'}.`,
    ].filter(Boolean);
    return <section className="switch-on-panel switch-on-on"><h2>If you switch on</h2>
        <dl>{[['Replies that go out without you', goes], ['Answers that wait for your yes', waits], ['Handed to a person, with no answer written', handed],['Messages that get no reply', none]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <ul className="switch-on-note">{notes.map(note => <li key={note}>{note}</li>)}</ul>
    </section>;
}
