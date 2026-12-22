import React from 'react';

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export default function SwitchOnSummary({totals, needs, days, onShow}) {
    if (!totals.turns) return <p role="status" className="switch-on-none">No customer messages in the last {days} days.</p>;
    const left = totals.turns - totals.looked_at;
    if (!totals.looked_at) return <section className="switch-on-panel"><h2>Your manager hasn’t recorded anything yet</h2>
        <p>There {totals.turns === 1 ? 'is 1 customer message' : `are ${totals.turns} customer messages`} from the last {days} days. Ask your manager:</p>
        <blockquote>Go through our support messages from the last {days} days in HappyToHelp and record what you would have done with each one, for the Before you switch on page. Don’t send anything.</blockquote></section>;
    return <>
        <p className="switch-on-coverage">Your manager looked at {totals.looked_at} of {plural(totals.turns, 'customer message')}.{left > 0 && <> <button type="button" className="switch-on-link" onClick={() => onShow('not_looked')}>See the {left} it hasn’t</button></>}</p>
        <div className="switch-on-totals">
            <Totals title="Your manager would have" rows={[['Replied', totals.reply], ['Done something without replying', totals.act], ['Waited for you', totals.hold], ['Left it alone', totals.none]]}/>
            <Totals title="What happened" rows={[['Reply saved in HappyToHelp', totals.here], ['Answered somewhere else', totals.outside], ['Nobody answered', totals.not_answered], ['We don’t know', totals.unknown]]}/>
        </div>
        <Needs {...{totals, needs, onShow}}/>
    </>;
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
