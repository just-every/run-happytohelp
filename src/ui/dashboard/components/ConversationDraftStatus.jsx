import React from 'react';
import { useReplySuggestions } from '../contexts/ConversationSuggestionsContext';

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
        Draft text saved in this tab only
    </span>;

    return null;
}
