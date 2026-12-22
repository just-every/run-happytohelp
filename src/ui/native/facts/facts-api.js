import { nativeRequest } from '../transport';

const root = projectId => `/api/management/projects/${encodeURIComponent(projectId)}`;
const change = (projectId, factId, method, body) => nativeRequest(`${root(projectId)}/facts/${encodeURIComponent(factId)}`,
    { method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });

export const ticketFacts = async (projectId, conversationId) => (await nativeRequest(`${root(projectId)}/conversations/${encodeURIComponent(conversationId)}/facts`)).data;
export const contactFacts = async (projectId, contactId) => (await nativeRequest(`${root(projectId)}/contacts/${encodeURIComponent(contactId)}/facts`)).data;
export const waitingFacts = projectId => nativeRequest(`${root(projectId)}/facts/waiting`);
export const markTold = (projectId, factId, told) => change(projectId, factId, 'PATCH', { told });
export const matchFact = (projectId, factId, customerId) => change(projectId, factId, 'PATCH', { customer_id: customerId });
export const removeFact = (projectId, factId) => change(projectId, factId, 'DELETE');

export const kindName = kind => kind.charAt(0).toUpperCase() + kind.slice(1).replaceAll('_', ' ');
const comingDates = { booking: 'Starts', subscription: 'Next charge', shipment: 'Expected', promise: 'Promised for' };
export const comingDate = kind => comingDates[kind] || 'Due';
/** A date alone names a day everywhere; only a full time is moved to the reader's zone. */
export const day = value => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', ...(value.length === 10 ? { timeZone: 'UTC' } : {}) });
export const age = days => days === 0 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`;
export function money(amount, currency) {
    if (amount === null) return null;
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(amount)); } catch { return `${amount} ${currency}`; }
}
