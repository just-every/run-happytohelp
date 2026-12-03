import { loginDestination } from '../../platform/dashboard-path.js';
import { nativeRequest } from '../native/transport.js';

/** Resume explicit links, otherwise open the authenticated workspace Inbox. */
export async function signInDestination(returnTo: unknown, origin: string, accountOnly = false): Promise<string> {
    const destination = loginDestination(returnTo, origin, accountOnly);
    if (destination !== '/conversations') return destination;
    const actor = await nativeRequest('/api/identity/session');
    if (!actor.projectId) return '/projects/create';
    const workspace = `/projects/${encodeURIComponent(actor.projectId)}`;
    return workspace + '/conversations';
}
