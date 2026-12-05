import {nativeRequest} from '../../native/transport';
import {readSavedReplyEdit} from './savedReplyEdit';

// Each mounted editor owns a distinct reservation, including duplicated tabs.
// Keep a dirty tab's reservation across navigation and replace it after the
// returning editor has acquired its own. An abandoned reservation ends with
// the native session. The server never needs the operator's in-progress text.
const detached = new Map();
function retained(key) {
    try { return detached.get(key) || sessionStorage.getItem(key); } catch { return detached.get(key); }
}
function remember(key, value) {
    if (value) detached.set(key, value); else detached.delete(key);
    try {
        if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key);
    } catch { /* The open tab still owns its reservation in memory. */ }
}
export function openReplyEditor(path, editKey) {
    const key = editKey + ':editor', id = crypto.randomUUID(), previous = retained(key);
    const editorPath = editor => path + '/editors/' + encodeURIComponent(editor);
    const release = editor => nativeRequest(editorPath(editor), {method:'DELETE', keepalive:true})
        .catch(() => {}); // A lost release conservatively keeps the slot until session expiry.
    let closed = false;
    const ready = nativeRequest(editorPath(id), {method:'PUT'}).then(() => {
        if (previous && previous !== id) {
            if (retained(key) === previous) remember(key, null);
            void release(previous);
        }
    });
    const close = () => {
        if (closed) return;
        closed = true;
        window.removeEventListener('pagehide', hide);
        const local = readSavedReplyEdit(editKey);
        if (local && (local.content.trim() || local.files?.length)) {
            remember(key, id);
        } else {
            // Sequence with the PUT even when navigation beat its acknowledgement.
            void ready.then(() => release(id), () => release(id));
        }
    };
    const hide = event => { if (!event.persisted) close(); };
    window.addEventListener('pagehide', hide);
    return {ready, close};
}
