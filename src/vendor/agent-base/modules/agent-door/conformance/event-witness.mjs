import { accessToken } from './crypto.mjs';
import { errorCode } from './protocol.mjs';

async function observedEvents(c, resourceScope, after) {
 const events = [], seen = new Set();
 const token = await accessToken(c, { scope: ['events:read', resourceScope].filter(Boolean).join(' ') });
 for (let page = 0; page < 100; page++) {
  const answer = await c.tool(`${c.surface.seed}.events.list`, { limit: 200, ...(after ? { after } : {}) }, { token });
  const content = answer.result?.structuredContent;
  if (answer.status !== 200 || answer.result?.isError || !Array.isArray(content?.events)) throw new Error('The event witness could not read events.');
  for (const event of content.events) {
   if (typeof event?.id !== 'string' || !event.id || event.id === after || seen.has(event.id)) throw new Error('The event witness received a repeated or missing event ID.');
   seen.add(event.id);
   events.push(event);
  }
  if (content.events.length < 200) return events;
  if (content.cursor !== events.at(-1).id) throw new Error('The event witness could not advance the event cursor.');
  after = content.cursor;
 }
 throw new Error('Event witness pagination exceeded 100 pages.');
}

/** The native writer and the scoped Business observer both use the audited MCP door. */
export async function beginEventWitness(c, step) {
 const { resourceScope, type } = step.eventWitness;
 const before = await observedEvents(c, resourceScope);
 const previous = new Set(before.map(event => event.id));
 (c.effectEvents ??= []).push(...before);
 return async phase => {
  const name = `${c.surface.seed}.events.list`;
  const refused = await c.tool(name, { limit: 200 }, { client: step.client });
  c.add(`BASE-AGENT-004.4.event-witness.${phase}.${step.id}`, refused.status === 403 && errorCode(refused) === 'insufficient_scope'
   && refused.result === undefined && (refused.headers.get('www-authenticate') ?? '').includes('scope="events:read"'),
   'The writing client must receive the events:read scope challenge with no result.');
  const events = await observedEvents(c, resourceScope, before.at(-1)?.id);
  const writer = c.clients.get(step.client);
  c.add(`BASE-AGENT-010.1.event-witness.${phase}.${step.id}`, events.some(event => !previous.has(event.id) && event.type === type
   && typeof event.uri === 'string' && event.uri.length > 0 && Number.isFinite(Date.parse(event.at))
   && event.actor?.kind === 'agent' && event.actor.agent?.id === writer.agent.id && event.actor.for?.id === c.sponsor.id),
   `The observer must see a new ${type} event attributed to the writing client and its sponsor.`);
  c.effectEvents.push(...events);
 };
}
