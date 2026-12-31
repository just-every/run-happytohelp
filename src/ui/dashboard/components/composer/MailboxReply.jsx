import React, { useEffect, useState } from 'react';
import { referenceParts } from '../../../native/knowledge-references/reference-text';
import ReplyIcon from '../reply-icons/ReplyIcon';

export function MailboxInstructions({ imported, hasFiles }) {
    return <p className="mailbox-instructions">
        <strong>Private draft · Sending is off here.</strong> Edits stay in this tab.{' '}
        Open { imported.subject && <>“<bdi>{ imported.subject }</bdi>” </> }in <strong><bdi>{ imported.reply_mailbox }</bdi></strong>.
        { imported.source_state === 'solved'
            ? ' This conversation was answered or left the inbox. Check before replying.'
            : ' Check for other replies, then paste and send there.' }
        { hasFiles && ' Attach files separately in the mailbox.' }
    </p>;
}

export function CopyReply({ content, disabled }) {
    const [result, setResult] = useState(null);
    useEffect(() => setResult(null), [content]);
    const hasReferences = referenceParts(content).some(part => part.token);
    const copy = async () => {
        setResult({content, pending:true});
        try {
            await navigator.clipboard.writeText(content);
            setResult({content, message:'Copied. Nothing sent.'});
        } catch {
            setResult({content, message:'Couldn’t copy. Select the text and copy it manually.'});
        }
    };
    const current = result?.content === content ? result : null;
    return <>
        <span role="status" className="mailbox-copy-status small">{ hasReferences ? 'Remove article cards before copying.' : current?.message }</span>
        <button type="button" className="btn btn-primary conversation-composer__send--blocked"
            disabled={ disabled || !content.trim() || hasReferences || current?.pending } onClick={ copy }>
            <ReplyIcon name="copy" /> Copy reply
        </button>
    </>;
}
