import React from 'react';
import { age, comingDate, day, kindName, money } from './facts-api';

/** One fact as its source said it, with that source and how old its word is. The text is shown, never interpreted. */
export default function FactRow({ fact, children }) {
    const amount = money(fact.amount, fact.currency);
    return <li className="customer-fact">
        <p className="customer-fact__head"><strong>{kindName(fact.kind)}</strong>{amount && <span className="customer-fact__amount">{amount}</span>}</p>
        <p className="customer-fact__text">{fact.text}</p>
        <p className="customer-fact__meta">{day(fact.happened_at)}{fact.due && <> · <strong>{comingDate(fact.kind)} {day(fact.due)}</strong></>}</p>
        <p className="customer-fact__meta">{fact.source}, as of {age(fact.age_days)} · {fact.link ? <a href={fact.link} target="_blank" rel="noopener noreferrer" aria-label={`Open ${fact.reference} in ${fact.source}`}>{fact.reference}</a> : fact.reference}</p>
        {children && <div className="customer-fact__actions">{children}</div>}
    </li>;
}
