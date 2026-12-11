import React, { useContext, useState } from 'react';
import { DashboardSettingsContext } from '../../native/dashboard-state';
import { nativeRequest } from '../../native/transport';
import { ChatContext } from '../contexts/ChatContext';

const labels = {
 sent: 'Email sent to provider · delivery not confirmed',
 suppressed: 'Email not sent: email is off on this computer',
 sending: 'Email send in progress',
 rate_limited: 'Email not sent · outbound notice rate limit reached; no automatic retry',
 consent_refused: 'Email not sent · requester unavailable or email notices disabled; no automatic retry',
 recipient_changed: 'Email stopped because the authorized recipients changed',
 failed: 'Email send failed',
 uncertain: 'Email outcome unknown · check your provider before resending',
 not_configured: 'Email not sent · configure an email provider',
 disabled: 'Email not sent · workspace email is disabled',
 no_recipient: 'Email not sent · visitor has not left an email',
 sender_address: 'Email not sent · the visitor’s address matches the reply sender’s',
 not_recorded: 'Email not sent · no attempt recorded',
};
export default function MessageMailStatus({ message, conversation }) {
    const { projects } = useContext(DashboardSettingsContext) || {};
    const { fetchBucket } = useContext(ChatContext);
    const [checking, setChecking] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const status = message.email_status;
    const detail = result?.state === status?.state ? result?.detail : null;
    const project = projects?.[conversation?.project_id];
    const chatCustomer = conversation?.channel === 'widget' && !message.erased_at ? conversation.contact?.display_name : null;
    const statusLabel = status?.state === 'uncertain' && (status.reason || status.checkable)
        ? ['Email outcome unknown', status.reason].filter(Boolean).join(' · ')
        : status?.reason || labels[status?.state] || 'Email status unknown';
    const canCheck = message.id && message.conversation_id === conversation?.id && !message.erased_at
        && !conversation?.merged_into && !conversation?.contact?.is_erasing && !conversation?.contact?.is_erased
        && !project?.is_demo && project?.access?.permissions.includes('conversations.reply')
        && status?.checkable === true;

    async function checkOutcome() {
        if (checking) return;
        setChecking(true);
        setResult(null);
        setError('');
        const [projectId, conversationId, messageId] = [conversation.project_id, conversation.id, message.id].map(encodeURIComponent);
        try {
            const { data } = await nativeRequest(
                `/api/dashboard/projects/${projectId}/conversations/${conversationId}/messages/${messageId}/email-outcome`,
                { method: 'POST' },
            );
            setResult(data);
            try {
                await fetchBucket(conversation.id, { id: message.bucket_id || conversation.id }, undefined, conversation.project_id);
            } catch {
                setError('Couldn’t refresh this reply. Reload the conversation to see its current email status.');
            }
        } catch (error) {
            setError(error.status ? error.message : 'Couldn’t check the email outcome. Try again.');
        } finally {
            setChecking(false);
        }
    }

    if (!status && !chatCustomer) return null;
    return <>
        <small className="d-block text-muted mt-1" role="status">
            {chatCustomer && <>Shown in {chatCustomer}'s chat{status && <br />}</>}
            {status && (detail || statusLabel)}
            {detail && ['uncertain', 'failed'].includes(result.state) && <span className="d-block text-break">Reply ID <code>{message.id}</code></span>}
        </small>
        {(canCheck || checking) && <button type="button" className="btn btn-sm btn-outline-secondary mt-1"
            onClick={checkOutcome} disabled={checking}>{checking ? 'Checking email outcome…' : 'Check email outcome'}</button>}
        {error && <small className="d-block text-danger mt-1" role="alert">{error}</small>}
    </>;
}
