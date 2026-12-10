import React from 'react';
import { Link } from '@tanstack/react-router';
import { useDashboardSettings } from '../../native/dashboard-state';
import { PenLine } from '../../native/drawings';
import DemoInboxInvitation from './DemoInboxInvitation';

/** The empty inbox keeps the next action relevant to how the workspace was set up. */
export default function InboxStart({ name, penLine = false }) {
    const { project } = useDashboardSettings();

    if (project.is_company_owner) return <section className="inbox-start" data-testid="inbox-start" aria-label="Inbox">
        <h2 className="inbox-greeting" data-testid="inbox-greeting">{ project.name } inbox</h2>
        { penLine && <PenLine/> }
        <p className="inbox-start__lede">Customer conversations will appear here. Start by drafting or reviewing answers to common questions.</p>
        <Link className="btn btn-primary inbox-start__action" data-testid="inbox-primary-action" to={ `/projects/${ project.id }/articles` }>View help articles</Link>
    </section>;

    return <section className="inbox-start" data-testid="inbox-start" aria-label="Start a conversation">
        <h2 className="inbox-greeting" data-testid="inbox-greeting">{ `Hey, ${ name }!` }</h2>
        { penLine && <PenLine/> }
        <p className="inbox-start__lede">Your inbox is ready. Add the widget to your website and the first conversation will appear here.</p>
        <Link className="btn btn-primary inbox-start__action" data-testid="inbox-primary-action" to={ `/projects/${ project.id }/widget-settings` }>Install the widget</Link>
        <Link className="inbox-start__quiet" data-testid="inbox-setup-link" to={ `/projects/${ project.id }/activation` }>See everything in Setup</Link>
        <DemoInboxInvitation/>
    </section>;
}
