import React, {useEffect, useState} from 'react';
import {Link} from '@tanstack/react-router';
import {nativeRequest} from '../transport';

export const AI_REPLIES_ANCHOR = 'ai_reply_mode';

/** Beside the key and the support address: connecting them lets an assistant write to customers. Said only while AI
 *  replies are automatic, with the way to the switch. */
export function AiAnswersNote({projectId, email = false, connected = true}) {
    return <p className="settings-note" data-testid="ai-answers-note">{connected ? 'Your' : 'Once an AI service is connected, your'} assistant answers customers by itself{email ? ', in new chats and on every email ticket it is put on' : ''}, and nobody approves an answer first. <Link to={`/projects/${projectId}/ais`} hash={AI_REPLIES_ANCHOR}>Change AI replies</Link></p>;
}

/** The same beside the support address, where the page has not read the mode. */
export default function EmailAiAnswersNote({projectId}) {
    const [status, setStatus] = useState(null);
    useEffect(() => {
        let active = true;
        setStatus(null);
        nativeRequest(`/api/management/projects/${encodeURIComponent(projectId)}/ai`).then(({data}) => { if (active) setStatus(data); }, () => {});
        return () => { active = false; };
    }, [projectId]);
    return status?.assistant && status.ai_reply_mode === 'auto' ? <AiAnswersNote projectId={projectId} email connected={status.ready}/> : null;
}
