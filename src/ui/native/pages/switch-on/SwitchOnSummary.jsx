import React from 'react';
import SwitchedOn from './SwitchedOn';

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export default function SwitchOnSummary({endpoint, totals, needs, handling, days, onShow}) {
    if (!totals.turns) return <p role="status" className="switch-on-none">No customer messages in the last {days} days.</p>;
    const out = totals.left_out, left = totals.turns - totals.looked_at - out;
    if (!totals.looked_at) return <section className="switch-on-panel"><h2>Your manager hasn’t recorded anything yet</h2>
        <p>There {totals.turns === 1 ? 'is 1 customer message' : `are ${totals.turns} customer messages`} from the last {days} days. Ask your manager:</p>
        <blockquote>Go through our support messages from the last {days} days in HappyToHelp and record what you would have done with each one, for the Before you switch on page. Don’t send anything.</blockquote></section>;
    return <>
        <p className="switch-on-coverage">Your manager looked at {totals.looked_at} of {plural(totals.turns, 'customer message')}.{left > 0 && <> <button type="button" className="switch-on-link" onClick={() => onShow('not_looked')}>See the {left} it hasn’t</button></>}{out > 0 && <> It left out {plural(out, 'message')} from people it doesn’t find among your customers today. <button type="button" className="switch-on-link" onClick={() => onShow('left_out')}>See {out === 1 ? 'it' : 'them'}</button></>}</p>
        <Served {...{totals, onShow}}/>
        <Compared {...{totals, onShow}}/>
        <div className="switch-on-totals">
            <Totals title="Your manager would have" rows={[['Replied', totals.reply], ['Done something without replying', totals.act], ['Waited for you or your team', totals.hold], ['Left it alone', totals.none]]}/>
            <Totals title="What happened" rows={[['Answered', totals.here], ['Answered somewhere else', totals.outside], ['Nobody answered', totals.not_answered], ['We don’t know', totals.unknown]]}/>
        </div>
        <SwitchedOn {...{endpoint, days}}/>
        <Itself {...handling}/>
        <Needs {...{totals, needs, onShow}}/>
    </>;
}

/** What the service does by itself, whoever writes the answers. Only imported messages can be worked out. */
function Itself({totals, limits}) {
    if (!totals.messages) return null;
    const rows = [['Set aside or refused, in no ticket', totals.held + totals.refused], ['Taken as a second copy', totals.copies], ['Put together with another open matter of the same customer', totals.together],
        ['Solved with that other matter while still waiting', totals.solved_early], ['Messages your team is warned about, because the customer waits too long', totals.late], ['Mails customers get from HappyToHelp by itself', totals.mails]];
    return <section className="switch-on-panel switch-on-on"><h2>What HappyToHelp itself would have done with {plural(totals.messages, 'imported message')}</h2>
        <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <h3>What nobody can tell from an import</h3>
        <ul className="switch-on-note">{limits.map(limit => <li key={limit}>{limit}</li>)}</ul>
    </section>;
}

const Counts = ({rows, onShow}) => <dl className="switch-on-verdicts">
    {rows.map(([view, label, count, mark = view]) => <div key={view} className={`is-${mark}`}><dt>{label}</dt><dd>{count ? <button type="button" className="switch-on-link" onClick={() => onShow(view)}>{count}</button> : 0}</dd></div>)}
</dl>;

/** The two services as a whole: where a message goes, which mail leaves by itself, and the answer. */
function Served({totals, onShow}) {
    const {better_old: older, better_new: newer, better_same: same, nobody_can_tell: unsure, not_judged: open} = totals;
    if (!(older + newer + same + unsure)) return null;
    return <section className="switch-on-panel switch-on-compared"><h2>Who served the customer better</h2>
        <Counts onShow={onShow} rows={[['better_old', 'What you had', older, 'wrong'], ['nobody_can_tell', 'Nobody can tell', unsure],['better_new', 'HappyToHelp', newer], ['better_same', 'Both as well', same]]}/>
        <p className="switch-on-note">Your manager judged this over the whole service, not the words alone: where each message goes, which mail leaves by itself, and the answer.{open > 0 && <> It hasn’t judged {plural(open, 'message')} yet. <button type="button" className="switch-on-link" onClick={() => onShow('not_judged')}>See {open === 1 ? 'it' : 'them'}</button></>}</p>
    </section>;
}

/** Its answers beside the team's. Money stands on its own line, so that no good total hides it. */
function Compared({totals, onShow}) {
    const {well, different, wrong, hold, no_answer: none, to_compare: left, money, money_wrong: moneyWrong} = totals;
    if (!(well + different + wrong)) return null;
    return <section className="switch-on-panel switch-on-compared"><h2>Its words beside what your team answered</h2>
        <Counts onShow={onShow} rows={[['wrong', 'Wrong', wrong], ['different', 'Different', different], ['well', 'As good', well], ['hold', 'Left to you', hold]]}/>
        {money > 0 ? <p className="switch-on-money"><strong>Money: {money === 1 ? 'one answer says' : `${money} answers say`} something about money that your team didn’t.</strong> {moneyWrong < money ? `${moneyWrong ? `${moneyWrong} of them ${moneyWrong === 1 ? 'is' : 'are'} counted as wrong. ` : ''}Your manager found the ${moneyWrong ? 'others' : money === 1 ? 'answer' : 'answers'} acceptable: read ${money - moneyWrong === 1 ? 'it' : 'them'} yourself.` : `Your manager counts ${money === 1 ? 'it' : 'them'} as wrong.`} <button type="button" className="switch-on-link" onClick={() => onShow('money')}>See {money === 1 ? 'it' : 'them'}</button></p>
            : <p className="switch-on-money">No answer says anything about money that your team didn’t.</p>}
        <p className="switch-on-note">Your manager judged its own answers, after writing them. HappyToHelp looked for the money by itself.{none > 0 && ` For ${plural(none, 'message')} there is no answer from your team to compare with.`}{left > 0 && ` ${plural(left, 'answer is', 'answers are')} not compared yet.`}{totals.rewritten > 0 && ` ${plural(totals.rewritten, 'answer was', 'answers were')} written again after the first try, and ${totals.rewritten === 1 ? 'is' : 'are'} marked.`}</p>
    </section>;
}

function Totals({title, rows}) {
    return <section className="switch-on-panel"><h2>{title}</h2><dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>;
}

function Needs({totals, needs, onShow}) {
    const {reply_outside: twice, unknown} = totals;
    return <section className="switch-on-panel switch-on-needs"><h2>What it needs from you</h2>
        {!needs.length && !twice && !unknown && <p>Nothing.</p>}
        <ul>
            {needs.map(need => <li key={need.text}>{need.text}{need.count > 1 && <span className="switch-on-count"> {need.count} messages</span>}</li>)}
            {totals.needs > needs.length && <li>And {plural(totals.needs - needs.length, 'more thing')}. <button type="button" className="switch-on-link" onClick={() => onShow('needs')}>See every message that needs something</button></li>}
            {twice > 0 && <li>{plural(twice, 'customer message')} you answered somewhere else would also have had a reply from your manager. Before you switch on, stop whatever sends those answers, or customers get two. <button type="button" className="switch-on-link" onClick={() => onShow('outside')}>See {twice === 1 ? 'it' : 'them'}</button></li>}
            {unknown > 0 && <li>{plural(unknown, 'message has', 'messages have')} no reply in HappyToHelp, and it can’t see replies sent from your scripts or another mailbox. Mark below what happened. <button type="button" className="switch-on-link" onClick={() => onShow('unknown')}>See {unknown === 1 ? 'it' : 'them'}</button></li>}
        </ul>
    </section>;
}
