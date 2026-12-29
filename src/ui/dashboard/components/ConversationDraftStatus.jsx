import React, { useEffect, useState } from 'react';
import { useReplySuggestions } from '../contexts/ConversationSuggestionsContext';

export function DraftCheckStatus({label, hasContent}) {
    const [delayed, setDelayed] = useState(false);
    useEffect(() => {
        const timer = setTimeout(() => setDelayed(true), 8000);
        return () => clearTimeout(timer);
    }, []);

    return <span className="conversation-composer__status conversation-composer__draft" role="status">
        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        <span className={hasContent || delayed ? undefined : 'visually-hidden'}>
            {delayed ? 'Still waiting? Switch chats and come back in this tab to try again.' : label}
        </span>
    </span>;
}

export default function ConversationDraftStatus({storage}) {
    const { activeTool, lastRequestKind, suggestions } = useReplySuggestions();
    if (activeTool) return <span className="conversation-composer__status" role="status">
        <i className="fe fe-star" aria-hidden="true" />
        { suggestions.loading_message || 'Updating your draft…' }
    </span>;

    if (lastRequestKind === 'tool' && suggestions.error) return <span className="conversation-composer__error" role="alert">
        { suggestions.error }
    </span>;

    if (storage === 'memory') return <span className="conversation-composer__error conversation-composer__draft" role="alert">
        Draft in memory only. Copy your text before reloading or closing this tab.
    </span>;

    if (storage === 'tab') return <span className="conversation-composer__status conversation-composer__draft" role="status">
        Draft text saved in this tab only. Use Internal note to hand off.
    </span>;

    return null;
}
