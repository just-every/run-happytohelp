import React, { useContext } from 'react';
import PropTypes from 'prop-types';
import { Link, useRouter } from '@tanstack/react-router';
import { useDashboardLocation, useDashboardSettings } from '../../native/dashboard-state';
import useInboxRoute from '../hooks/useInboxRoute';
import moment from 'moment';
import Moment from '../../native/Moment';
import { ChatContext } from "../contexts/ChatContext";
import TimeFormat from "./includes/TimeFormat";
import ContactAvatar from "./ContactAvatar";
import AgentAvatar from "./AgentAvatar";
import ConversationItemMeta from "./ConversationItemMeta";
import { OverlayTrigger } from "react-bootstrap";
import Tooltip from "react-bootstrap/Tooltip";

import '../styles/components/ConversationItem.scss';
import { tooltip } from '../../../modules/tooltip/tooltip';

// One inbox row (H16): the name and time; the message on one line with the assignee's initial and the unread count;
// then a quiet line for what is not the everyday default (ConversationItemMeta; a second only when its parts need it).
export const conversationNameId = id => `conversation-${ id }-name`;

// Keep the server's match visible even when a long subject fills the whole preview line.
function SearchMatch({ message, latest, query }) {
    const text = message.content;
    const phrase = String(query).trim().replace(/^"(.+)"$/, '$1');
    const at = phrase ? text.toLowerCase().indexOf(phrase.toLowerCase()) : -1;
    // Preserve the opening words that distinguish similar notes, even for a distant hit.
    const start = text.length > 160 && at > 96 ? at - 48 : 0;
    const end = at < 0 ? 160 : Math.max(160, at + phrase.length + 48);
    const earlier = message.id && latest?.id && message.id !== latest.id;
    return <div className="ticket-search-match">
        <strong>{earlier ? 'Earlier match' : 'Match'}</strong>{' · '}
        {start > 0 && <>{text.slice(0, 40)}…</>}
        {at < 0 ? text.slice(start, end) : <>{text.slice(start, at)}<mark>{text.slice(at, at + phrase.length)}</mark>{text.slice(at + phrase.length, end)}</>}
        {end < text.length && '…'}
        {earlier && latest.content && <div className="text-truncate"><strong>Latest</strong> · {latest.content}</div>}
    </div>;
}

function ConversationItem({ conversation, rowSearch, ticketNumber, sharedNumber }) {
    const {
        setIsMainVisible,
        resolveConversation,
        resolutionErrors,
        isGlobalInbox,
        getProject,
    } = useContext(ChatContext)
    const { urlProjectId, urlConversationId } = useInboxRoute();
    const { pathname, search } = useDashboardLocation();
    const router = useRouter();
    const settings = useDashboardSettings();

    // The global inbox has no project in its URL - conversations live under /conversations
    const conversationUrl = isGlobalInbox
        ? `/conversations/${ conversation.id }`
        : `/projects/${ urlProjectId }/conversations/${ conversation.id }`;
    const project = settings.projects?.[conversation.project_id];
    const workspaceName = isGlobalInbox ? getProject(conversation.project_id).name : null;
    const workspace = workspaceName ? { name: workspaceName, colour: project?.primary_color } : null;
    const isDemo = (project || settings.project)?.is_demo;
    const lastMessageDate = conversation.last_message?.created_at;
    const lastMessageIsToday = lastMessageDate && moment(lastMessageDate).isSame(moment(), 'day');

    const handleClick = event => {
        if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        setIsMainVisible(true);
        // On a phone the selected row also opens the conversation pane. The
        // settled selection needs no revalidation simply to reveal it again.
        const live = router.latestLocation;
        if (pathname === conversationUrl && live.pathname === pathname) event.preventDefault();
    };

    const handleResolve = (event, resolved) => {
        event.preventDefault();
        event.stopPropagation();
        resolveConversation(conversation, resolved).catch(() => {});
    }

    const isResolved = Boolean(conversation.resolved_at);
    const isFinal = conversation.status_category === 'closed';
    const resolutionError = resolutionErrors?.[conversation.id];
    const actionLabel = isResolved ? 'Reopen conversation' : 'Close conversation';
    // The row and its checkbox share the number, including when there is no display name.
    const nameId = conversationNameId(conversation.id);
    const subject = !isDemo && conversation.subject;
    const message = conversation.matched_message || conversation.last_message;
    const match = Boolean(ticketNumber && search.q != null && conversation.matched_message?.content);

    // The action is a sibling of the row link (a button inside an anchor is invalid). It shows on hover and keyboard
    // focus, in the time's place.
    return (
        <div className="conversation-item-wrap">
        <Link to={conversationUrl} search={rowSearch}
              onClick={handleClick}
              className={ 'conversation-item text-reset nav-link p-0 ' + (urlConversationId === conversation.id ? 'active' : '') }>
            <div className="card">
                <div className="card-body">
                    <div className="row">
                        <div className="col-auto" aria-hidden="true">
                            { conversation.contact && <ContactAvatar contact={ conversation.contact } projectId={ conversation.project_id } presentation="conversation-profile" /> }
                        </div>
                        <div className="col overflow-hidden">
                            <div className="conversation-item-heading">
                                <h4 id={ nameId }>
                                    { ticketNumber && <>{ticketNumber}{sharedNumber && <span className="visually-hidden"> (shared number)</span>} </> }
                                    { conversation.contact ? conversation.contact.display_name : '' }
                                </h4>
                                { lastMessageDate && <span className="conversation-item-time">
                                    <Moment format={ lastMessageIsToday ? "LT" : "D MMM" } date={ lastMessageDate } />
                                </span> }
                                { conversation.resolved_at && <OverlayTrigger
                                    placement="right"
                                    overlay={
                                        <Tooltip id={ `${ conversation.id }-resolved-at` }>Closed <TimeFormat date={ conversation.resolved_at }/></Tooltip>
                                    }>
                                    <i className="conversation-item-closed fe fe-check-circle"></i>
                                </OverlayTrigger> }
                            </div>
                            <div className="conversation-item-preview">
                                { (subject || conversation.last_message) && <div className="conversation-item-text">
                                    { subject && <span className="conversation-item-subject" id={ticketNumber ? `${nameId}-subject` : undefined} aria-hidden={ !match && subject === message?.content }>{ subject }</span> }
                                    { !match && conversation.last_message && <span className="conversation-item-message">
                                        { !conversation.matched_message && conversation.last_message.agent && <span className="conversation-item-author">{ conversation.last_message.agent.name }: </span> }
                                        { message.content }
                                    </span> }
                                </div> }
                                { conversation.agent && <span className="conversation-item-agent" role="img" title={ `Assigned to ${ conversation.agent.name }` } aria-label={ `Assigned to ${ conversation.agent.name }` }>
                                    <AgentAvatar agent={ conversation.agent } className="avatar-xs" projectId={ conversation.project_id } />
                                </span> }
                                { conversation.unread_contact_messages_count > 0 && <span className="conversation-item-unread" aria-label={ `${ conversation.unread_contact_messages_count } unread messages` }>
                                    { conversation.unread_contact_messages_count > 99 ? '99+' : conversation.unread_contact_messages_count }
                                </span> }
                            </div>
                            { match && <SearchMatch message={message} latest={conversation.last_message} query={search.q}/> }
                            { sharedNumber && <div className="ticket-number-note">Same number on multiple tickets. Compare details.</div> }
                            <ConversationItemMeta conversation={ conversation } workspace={ workspace } ticket={ !isDemo } showDefaults={Boolean(ticketNumber)} leadingTagId={ search.tag == null ? undefined : String(search.tag) } />
                        </div>
                    </div>
                </div>
            </div>
        </Link>
        { !isFinal && <button type="button" className="conversation-item-action btn btn-white" { ...tooltip(actionLabel, { placement: 'left', describedBy: nameId }) } onClick={ event => handleResolve(event, !isResolved) }>
            <i className={ `fe ${ isResolved ? 'fe-rotate-ccw' : 'fe-check-circle' }` } aria-hidden="true"></i>
        </button> }
        { resolutionError && urlConversationId !== conversation.id && <p className="conversation-item-error" role="alert">{ resolutionError }</p> }
        </div>
    );
}

ConversationItem.propTypes = {
    conversation: PropTypes.object,
    rowSearch: PropTypes.object,
    ticketNumber: PropTypes.string,
    sharedNumber: PropTypes.bool,
};

export default ConversationItem;
