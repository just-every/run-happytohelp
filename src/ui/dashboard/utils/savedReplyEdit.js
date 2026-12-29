// Keep active reply drafts in this tab across conversation changes. Session
// storage also restores them when the operator reloads the tab.
const tabEdits = new Map();

// When there is a server draft, its ID ties attachments to the correct use.
export function savedReplyEditKey(projectId, conversationId, operatorId) {
    return operatorId && projectId && conversationId
        ? `h2h:saved-reply-edit:${JSON.stringify([projectId, conversationId, operatorId])}` : null;
}

// null is a known empty editor. An unreadable edit must not look like an empty one.
export function readSavedReplyEdit(key) {
    if (!key) return null;
    if (tabEdits.has(key)) return tabEdits.get(key).edit;
    try {
        const raw = sessionStorage.getItem(key);
        if (raw === null) return null;
        const edit = JSON.parse(raw);
        if ((edit?.id === null || typeof edit?.id === 'string') && typeof edit.content === 'string') return edit;
    } catch {
        // Storage access can fail even though this tab had a draft before reload.
    }
    return undefined;
}

// A failed session write still survives a conversation switch, but not a reload.
// Keep that distinction in memory, outside the stored edit and its revision.
export function replyEditStorage(key) {
    return tabEdits.get(key)?.memoryOnly ? 'memory' : 'tab';
}

export function writeSavedReplyEdit(key, edit) {
    if (!key) return;
    const current = edit ? { ...edit, revision: crypto.randomUUID() } : null;
    try {
        if (current) sessionStorage.setItem(key, JSON.stringify(current));
        else sessionStorage.removeItem(key);
    } catch {
        tabEdits.set(key, {edit: current, memoryOnly: true});
        return;
    }
    if (current) tabEdits.set(key, {edit: current});
    else tabEdits.delete(key);
}

export function clearSentReplyEdit(key, sentEdit) {
    if (sentEdit && JSON.stringify(readSavedReplyEdit(key)) === JSON.stringify(sentEdit)) {
        writeSavedReplyEdit(key, null);
    }
}
