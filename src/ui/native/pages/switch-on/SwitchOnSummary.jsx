import React from 'react';
import SwitchedOn from './SwitchedOn';

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export default function SwitchOnSummary({report, onShow}) {
    const {totals, needs, happytohelp, days, on, comparison} = report;
    const out = totals.left_out, left = totals.turns - totals.looked_at - out;
    return <>
        <div className="switch-on-coverage">
            <p><strong>Your manager reviewed {totals.looked_at} of {plural(totals.turns, 'saved row')} in the last {days} days.</strong>
                {left > 0 && <> <button type="button" className="switch-on-link" onClick={() => onShow('not_looked')}>See {left} still to review</button></>}
                {out > 0 && <> <button type="button" className="switch-on-link" onClick={() => onShow('left_out')}>See {out} left out</button></>}</p>
            <p className="switch-on-note">{comparison.scope}</p>
        </div>
        {totals.looked_at ? <>
            <Needs {...{totals, needs, comparison, onShow}}/>
            <Compared {...{totals, comparison, onShow}}/>
            <Served {...{totals, onShow}}/>
            <div className="switch-on-totals">
                <Totals title="Latest proposal by row" rows={[['Propose a reply', totals.reply], ['Act without replying', totals.act], ['Hold for review', totals.hold], ['Leave it alone', totals.none]]}/>
                <Totals title={`Replies on file for ${comparison.answered} of ${totals.looked_at} rows`} rows={[['Reply saved here, including imports', totals.here], ['Outside answer only', totals.outside], ['Marked unanswered', totals.not_answered], ['Unknown', totals.unknown]]}/>
            </div>
            <SwitchedOn on={on}/>
            <Itself {...happytohelp}/>
        </> : <section className="switch-on-panel">
            <h2>{totals.turns ? 'No proposals recorded yet' : 'No customer rows in this period'}</h2>
            {left > 0 && <blockquote>Go through our support messages from the last {days} days in HappyToHelp and record what you would have done with each one, for the Before you switch on page. Don’t send anything.</blockquote>}
        </section>}
    </>;
}

/** What the service does by itself, whoever writes the answers. Only imported messages can be worked out. */
function Itself({totals, limits}) {
    if (!totals.messages) return null;
    const rows = [['Set aside, in no ticket', totals.held], ['Taken as a second copy', totals.copies], ['Put together with another open matter of the same customer', totals.together],
        ['Solved with that other matter before it was done', totals.solved_early], ['Messages your team is warned about, because the customer waits too long', totals.late], ['Mails customers get from HappyToHelp by itself', totals.mails]];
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
    return <section className="switch-on-panel switch-on-compared"><h2>Who served the customer better · {older + newer + same + unsure} judged</h2>
        <Counts onShow={onShow} rows={[['better_old', 'What you had', older, 'wrong'], ['nobody_can_tell', 'Nobody can tell', unsure], ['better_new', 'HappyToHelp', newer], ['better_same', 'Both as well', same]]}/>
        <p className="switch-on-note">Your manager judges the whole service here, including routing, automatic mail and the reply. A word grade alone leaves this open.{open > 0 && <> It hasn’t judged {plural(open, 'row')} yet. <button type="button" className="switch-on-link" onClick={() => onShow('not_judged')}>See {open === 1 ? 'it' : 'them'}</button></>}</p>
    </section>;
}

function Grades({set}) {
    return <>{set.graded ? <>{set.well} of {set.graded} as good, {set.different} different and {set.wrong} wrong</> : 'no word grades'}
        {set.ungraded > 0 && <> · {plural(set.ungraded, 'ungraded reply', 'ungraded replies')}</>}
        {set.holds > 0 && <> · {plural(set.holds, 'hold')}</>}</>;
}

function Compared({totals, comparison, onShow}) {
    const {well, different, wrong, no_answer: none, to_compare: left} = totals;
    const {latest, first, revised, missing_first: missing} = comparison;
    return <section className="switch-on-panel switch-on-compared">
        <h2>Words in the latest proposals · {latest.graded ? `${well} of ${latest.graded} as good as the reply on file` : 'no grades yet'}</h2>
        <Counts onShow={onShow} rows={[['wrong', 'Wrong', wrong], ['different', 'Different', different], ['well', 'As good', well], ['to_compare', 'Awaiting a grade', left]]}/>
        {none > 0 && <p><button type="button" className="switch-on-link" onClick={() => onShow('no_answer')}>Missing answer text on {plural(none, 'row')}</button></p>}
        {revised.recorded > 0 && <>
            <p><strong>First proposals on file</strong> · <Grades set={first}/>.
                {missing > 0 && <> The first attempt is unavailable on {plural(missing, 'row')}.</>}</p>
            <p><button type="button" className="switch-on-link" onClick={() => onShow('rewritten')}>Latest revisions on {plural(revised.recorded, 'row')}</button> · <Grades set={revised}/>.</p>
        </>}
        <p className="switch-on-note">Your manager grades its own work. It may have seen the answer before rewriting. Grades cannot show how it would do without seeing the answer. Only proposed replies with both texts can be graded. First and latest counts can include the same row.</p>
    </section>;
}

function Totals({title, rows}) {
    return <section className="switch-on-panel"><h2>{title}</h2><dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>;
}

function Needs({totals, needs, comparison, onShow}) {
    const {reply_outside: twice, unknown, not_answered: unanswered, hold, money} = totals;
    const see = (view, label) => <button type="button" className="switch-on-link" onClick={() => onShow(view)}>{label}</button>;
    return <section className="switch-on-panel switch-on-needs"><h2>What to check before switching on</h2>
        <ul>
            {money > 0 && <li><strong>{see('money', `Check money on ${plural(money, 'row')}`)}.</strong> Check new amounts and promises, including first attempts. Money also needs review where words or grades are missing. {comparison.latest.ungraded_money > 0 && <>{plural(comparison.latest.ungraded_money, 'latest proposal has', 'latest proposals have')} no word grade.</>}</li>}
            {totals.wrong > 0 && <li>{see('wrong', `Revisit ${plural(totals.wrong, 'latest proposal')} graded wrong`)}.</li>}
            {hold > 0 && <li>{see('hold', `Review ${plural(hold, 'hold')}`)}. {plural(totals.hold_owner, 'needs your input', 'need your input')}. A draft alone records no handoff.</li>}
            {needs.map(need => <li key={need.text}>{need.text}{need.count > 1 && <span className="switch-on-count"> {need.count} rows</span>}</li>)}
            {totals.needs > needs.length && <li>{see('needs', 'See every request for your input')}</li>}
            {twice > 0 && <li>{see('outside', `Check ${plural(twice, 'possible overlap')}`)}. A proposed reply and an outside answer share a row. Keep the original desk in charge until you agree who replies.</li>}
            {unanswered > 0 && <li>{see('not_answered', `Follow up on ${plural(unanswered, 'row')} marked unanswered`)}.</li>}
            {unknown > 0 && <li>{see('unknown', `Verify ${plural(unknown, 'unknown outcome')}`)}. A reply from another mailbox may be missing.</li>}
        </ul>
        <p className="switch-on-note">These checks can overlap. Read the latest public replies and private notes by ticket number. A saved reply can still leave a promise for someone to keep.</p>
    </section>;
}
