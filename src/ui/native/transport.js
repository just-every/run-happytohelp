import {knowledgeRefusalMessage} from './knowledge-references/refusal-message';
import {takeInitialWorkspaceRead} from './initial-workspace-reads.js';
import {busyWait, isBusy, transportFetch} from '../dashboard/utils/busy';
// A busy read is tried again for about a minute; an open view's own signal ends it sooner.
const BUSY_READ_ATTEMPTS = 6;
const busyPause = (ms, signal) => new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason || new DOMException('Request aborted', 'AbortError')); }, { once: true });
});
/** Native command transport. Commands are persisted by the server before UI acknowledgement. */
export async function nativeRequest(path, init = {}) {
    const initial = await takeInitialWorkspaceRead(path, init);
    // A busy database (503) or a cut answer on the document's own read is read again live, as any other busy read.
    if (initial && !isBusy(initial.error)) {
        if ('error' in initial) {
            notifyExpiredSession(path, initial.error.status, initial.error.data);
            throw Object.assign(new Error(initial.error.message), {status: initial.error.status, data: initial.error.data});
        }
        return initial.result;
    }
    const read = (init.method || 'GET').toUpperCase() === 'GET';
    let response, body;
    // A read the server answered 503 waits for its Retry-After (at most 10 s) and runs again, and a read that got
    // no complete answer waits the default; so a panel keeps loading through a busy moment instead of failing.
    // A write is never repeated: its outcome is unknown, and it throws what it threw before.
    for (let attempt = 0; ; attempt++) {
        const again = read && attempt < BUSY_READ_ATTEMPTS && !init.signal?.aborted;
        let busy;
        try {
            response = await transportFetch(path, { credentials: 'same-origin', ...init });
            if (response.status === 503 && again) {
                const seconds = Number(response.headers.get('Retry-After'));
                await response.body?.cancel();
                busy = {retryAfter: seconds};
            } else {
                const text = response.status === 204 ? null : await response.text();
                try {
                    body = text === null ? null : JSON.parse(text);
                } catch (error) {
                    if (response.ok) throw error;
                }
                // A proxy can refuse a request with an empty or non-JSON body.
                if (!response.ok) body ??= {};
                break;
            }
        } catch (error) {
            if (!error?.transport) throw error;
            if (!read) throw error.cause;
            if (!again) throw error;
            busy = error;
        }
        await busyPause(busyWait(busy), init.signal);
    }
    // A sensitive action asks for a recent step-up; once confirmed, the same request runs once more.
    if (response.status === 403 && body.code === 'step_up_required' && !init.stepUpRetried && await confirmStepUp(body)) return nativeRequest(path, { ...init, stepUpRetried: true });
    notifyExpiredSession(path, response.status, body);
    if (!response.ok) throw Object.assign(new Error((['conversation_changed', 'composer_target_mismatch'].includes(body.reason) ? 'The conversation changed. Your draft is still here. Review the latest reply, then send again.' : body.reason === 'admission_denied' ? 'This reply couldn’t be sent. Your draft is still here.' : knowledgeRefusalMessage(body)) || body.error?.message || body.error || `Request failed (${response.status})`), { status: response.status, data: body });
    return body;
}
/** Downloads a file the server may guard with a step-up (exports), asking for it the same way. */
export async function downloadFile(path) {
    let response = await fetch(path, { credentials: 'same-origin' });
    if (response.status === 403) {
        const body = await response.clone().json().catch(() => null);
        if (body?.code === 'step_up_required' && await confirmStepUp(body)) response = await fetch(path, { credentials: 'same-origin' });
    }
    if (!response.ok) { const body = await response.json().catch(() => ({})); throw Object.assign(new Error(body.error?.message || body.error || `Download failed (${response.status})`), { status: response.status, data: body }); }
    const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') || '')?.[1] || 'download';
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob()); link.download = name;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
/** Asks the dashboard's step-up dialog to confirm it is the account holder; false when declined or unavailable. */
export function confirmStepUp(details) {
    // With no way to confirm yet, the refusal itself says what to do first.
    if (typeof window === 'undefined' || !window.h2hStepUp || details.methods?.length === 0) return Promise.resolve(false);
    return window.h2hStepUp(details);
}
function notifyExpiredSession(path, status, body) {
    if (status === 401 && typeof window !== 'undefined' && body?.code === 'two_factor_required') {
        location.assign(`/two-factor?returnTo=${encodeURIComponent(location.pathname + location.search)}`);
        return;
    }
    if (status === 401 && typeof window !== 'undefined' && window.chatSettings
        && path !== '/api/identity/login' && path !== '/api/identity/password') {
        window.dispatchEvent(new CustomEvent('h2h:session-expired'));
    }
}
export async function sendCommand(projectId, conversationId, action, data) {
    if (action === 'setConversationId') return;
    if (action === 'sendMessage') {
        const frontier = await nativeRequest(`/api/conversations/${encodeURIComponent(conversationId)}`);
        const messagePath=data.escalation_draft_id
            ? `/api/escalations/projects/${encodeURIComponent(projectId)}/conversations/${encodeURIComponent(conversationId)}/drafts/${encodeURIComponent(data.escalation_draft_id)}/send`
            : `/api/conversations/${encodeURIComponent(conversationId)}/messages`;
        return nativeRequest(messagePath, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ localId: data.local_id, content: data.content, expectedConversationId: data.expectedConversationId,
                expectedRevision: frontier.revision,
                expectedLastMessageId: frontier.last_message_id, mediaIds: data.media_ids, resolve: data.resolve, authoring: data.authoring,
                ...(data.email ? data.email : {}) }),
        });
    }
    return nativeRequest(`/api/dashboard/projects/${encodeURIComponent(projectId)}/conversations/${encodeURIComponent(conversationId)}/actions`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...data }),
    });
}

/** Reconnect uses the persisted event cursor. Never repeats a mutation on a reconnect. `onOpen` runs on every (re)connection. */
function connectSocket(resourcePath, cursorKey, onFrame, onReconnect, onError, onOpen, onClose) {
    let socket, timer, stopped = false, connected = false, attempt = 0;
    const key = cursorKey;
    let cursor = sessionStorage.getItem(key) || '';
    const open = () => {
        const url = new URL(resourcePath, location.origin);
        url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        if (cursor) url.searchParams.set('after', cursor);
        if (window.chatSettings.socketToken) url.searchParams.set('token', window.chatSettings.socketToken);
        socket = new WebSocket(url);
        socket.onopen = () => {
            if (stopped) return;
            attempt = 0;
            if (connected) onReconnect();
            connected = true;
            onOpen?.();
        };
        socket.onmessage = event => {
            try {
                const frame = JSON.parse(event.data);
                onFrame(frame);
                if (frame.eventId) { cursor = frame.eventId; sessionStorage.setItem(key, cursor); }
            } catch (error) { onError(error); }
        };
        // A socket closed on purpose (teardown) is not an outage: report only failures that will reconnect.
        socket.onerror = () => { if (!stopped) onError(new Error('Live connection unavailable; reconnecting.')); };
        socket.onclose = event => {
            if (stopped) return;
            onClose?.();
            if (event.code === 1008) {
                stopped = true;
                onError(Object.assign(new Error('This ticket is unavailable. Your access or its group may have changed.'), {status: 404}));
                return;
            }
            timer = setTimeout(open, Math.min(15000, 500 * 2 ** attempt++));
        };
    };
    open();
    const dispose = () => { stopped = true; clearTimeout(timer); socket?.close(); };
    dispose.send = frame => { if (!stopped && socket?.readyState === WebSocket.OPEN) { socket.send(JSON.stringify(frame)); return true; } return false; };
    return dispose;
}

export function connectConversation(conversationId, onFrame, onReconnect, onError, onConnectionChange) {
    return connectSocket(`/api/conversations/${encodeURIComponent(conversationId)}/socket`, `h2h-event:${conversationId}`, onFrame, onReconnect, onError,
        () => onConnectionChange(true), () => onConnectionChange(false));
}

// Workspace presence: every project stream reports how long this person has been idle, on connecting and every
// heartbeat (collaboration/presence.ts ONLINE_HEARTBEAT_MS), so visitors hear when nobody is there. Input anywhere in
// the tab is activity; a hidden tab gets none. Activity after a quiet spell reports at once rather than at the next beat.
const PRESENCE_HEARTBEAT_MS = 20000;
let lastActivity = Date.now();
const presenceReporters = new Set();
function watchActivity() {
    if (watchActivity.started || typeof window === 'undefined') return;
    watchActivity.started = true;
    const active = () => {
        const quiet = Date.now() - lastActivity > PRESENCE_HEARTBEAT_MS;
        lastActivity = Date.now();
        if (quiet) presenceReporters.forEach(report => report());
    };
    for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'focus']) window.addEventListener(type, active, {capture: true, passive: true});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') active(); });
}
export function connectProject(projectId, onFrame, onReconnect, onError, onOpen) {
    watchActivity();
    const report = () => connection.send({type: 'presence', idleMs: Math.max(0, Date.now() - lastActivity)});
    const connection = connectSocket(`/api/projects/${encodeURIComponent(projectId)}/socket`, `h2h-project-event:${projectId}`, onFrame, onReconnect, onError, () => {
        report();
        onOpen?.();
    });
    const heartbeat = setInterval(report, PRESENCE_HEARTBEAT_MS);
    presenceReporters.add(report);
    const dispose = () => { clearInterval(heartbeat); presenceReporters.delete(report); connection(); };
    dispose.send = connection.send;
    return dispose;
}
