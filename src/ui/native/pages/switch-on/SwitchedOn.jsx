import React from 'react';
import {holdMeasures} from '../../../../modules/switch-on/holds';
import {duration} from '../../../../modules/switch-on/duration';

const asks = {
    first_reply_asks: 'Your manager’s first reply waits for your yes. After it, the others go out without asking.',
    each_reply_asks: 'Your policy asks for your yes on every reply, so today none goes out without you.',
    allowed_with_review: 'A person looks at each reply after it has gone out.',
    allowed: '',
};

/** What these recorded answers would do if sending were on, under today's rules. */
export default function SwitchedOn({on}) {
    if (on.error) return <p role="alert" className="text-danger">{on.error}</p>;
    const {by_itself: goes, waits, hold_without_draft: withoutDraft, money, money_asked: asked, mentions_held: held, no_reply: none, permission, mail, team, comparison} = on;
    const notes = [
        held && 'Your policy holds every mention of money. A reply that names a sum, a currency or something like a refund waits for your yes.',
        money > 0 && (held ? `${money} of those that wait ${money === 1 ? 'mentions' : 'mention'} money.` : `${money} of those that wait ${money === 1 ? 'names' : 'name'} a sum that is not in your published help articles. Such a reply needs a yes of its own.`),
        asked > 0 && `${asked} of those that go out without you ${asked === 1 ? 'speaks' : 'speak'} of money. HappyToHelp asks your manager to look at ${asked === 1 ? 'it' : 'each'} once more, and what your manager says decides about money waits for you.`,
        asks[permission] ?? 'Your policy doesn’t let your manager send replies yet, so none goes out until you change it.',
        mail ? 'Email is on in HappyToHelp now.' : 'Email is still off in HappyToHelp, so nothing reaches a customer by email today.',
        team ? `Median time to a recorded reply was ${duration(team.seconds)} over ${team.answers} timed ${team.answers === 1 ? 'row' : 'rows'}.` : 'No usable reply times on file.',
        comparison.missing_time > 0 && `${comparison.missing_time} answered ${comparison.missing_time === 1 ? 'row lacks' : 'rows lack'} a usable time. The median excludes ${comparison.missing_time === 1 ? 'it' : 'them'}.`,
        comparison.clock,
    ].filter(Boolean);
    return <section className="switch-on-panel switch-on-on"><h2>If you switch on</h2>
        <p>Today’s rules applied to the latest proposals. A grade or a held draft gives no approval to send.</p>
        <dl>{[['Replies that could go without approval', goes], ['Replies that would wait, including held drafts', waits], ['Holds without a proposed reply', withoutDraft], ['Messages that get no reply', none]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {(withoutDraft + on.hold_draft) > 0 && <><h3>Of the messages held</h3>
            <dl>{holdMeasures(on).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></>}
        <ul className="switch-on-note">{notes.map(note => <li key={note}>{note}</li>)}</ul>
    </section>;
}
