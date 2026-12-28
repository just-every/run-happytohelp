import React, { useId, useState } from 'react';
import { tooltip } from '../../../../modules/tooltip/tooltip';

// An article's categories as aqua chips in one field, each with its remove button, and an inline input that adds any
// existing category by name (the browser suggests them as you type).
export default function CategoryChips({ id, categories, value = [], onChange }) {
    const [text, setText] = useState('');
    const listId = useId();
    const name = category => category.title || category.name;
    // Each chip's text names the category its × removes.
    const chipId = category => `${listId}-category-${category.id}`;
    const selected = value.map(categoryId => categories.find(category => String(category.id) === String(categoryId))).filter(Boolean);
    const available = categories.filter(category => !value.some(categoryId => String(categoryId) === String(category.id)));
    const findMatch = typed => {
        const query = typed.trim().toLowerCase();
        return query && available.find(category => name(category).toLowerCase() === query);
    };
    const pending = findMatch(text);
    const add = category => {
        onChange([...value, category.id]);
        setText('');
    };
    const edit = ({ currentTarget, nativeEvent }) => {
        const typed = currentTarget.value;
        const match = findMatch(typed);
        if (!match || nativeEvent.isComposing) return setText(typed);

        // A longer name can still be in progress, even when that category already has a chip.
        const prefix = name(match).toLowerCase();
        const hasLongerName = categories.some(category => {
            const other = name(category).toLowerCase();
            return other !== prefix && other.startsWith(prefix);
        });
        if (hasLongerName) setText(typed);
        else add(match);
    };
    return <><div className="category-chips form-control">
        {selected.map(category => <span className="h2h-chip category-chips__chip" key={category.id}><span id={chipId(category)}>{name(category)}</span>
            <button type="button" {...tooltip('Remove category', {describedBy: chipId(category)})} onClick={() => onChange(value.filter(categoryId => String(categoryId) !== String(category.id)))}><i className="fe fe-x" aria-hidden="true"/></button>
        </span>)}
        <input id={id} list={listId} value={text} placeholder="Add a category…" autoComplete="off" disabled={!available.length}
            onChange={edit} onCompositionEnd={edit}
            onKeyDown={event => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                if (pending && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) add(pending);
            }}
            onKeyUp={({ nativeEvent }) => {
                // Chromium ends a datalist pick with a plain keyup, even when the text didn't change.
                if (pending && nativeEvent.isTrusted && !('key' in nativeEvent)) add(pending);
            }}/>
        {pending && <button type="button" className="btn btn-white btn-sm" aria-label={`Add ${name(pending)}`} onClick={() => add(pending)}>Add</button>}
        <datalist id={listId}>{available.map(category => <option key={category.id} value={name(category)}/>)}</datalist>
    </div>{!categories.length && <div className="form-text">No categories yet. Add one in the Categories tab above, then choose it here.</div>}</>;
}
