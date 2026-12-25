// "The Business may ask, not enter." rer sets it with the owner's own Cloudflare login (rer deploy --business). It takes the
// five variables a linked tool trusts its Business by off the Worker and puts this one in their place, so the tool runs as one
// without a Business, and also a version that never heard of the setting does. Only gate.ts reads what stands in here.
export const BUSINESS_ASK = 'RER_BUSINESS_ASK';
/** What `rer deploy --business` takes. */
export const businessAccessValues = Object.freeze(['ask', 'ask-with-words', 'enter']);
export const BUSINESS_ACCESS_HEADER = 'Rer-Business-Access';
export const linkNames = Object.freeze(['RER_OWNER_CLAIM_ISSUER', 'RER_OWNER_CLAIM_INSTALLATION_ID', 'RER_OWNER_CLAIM_APP_ORIGIN', 'RER_OWNER_CLAIM_PUBLIC_KEYS', 'RER_BUSINESS_TRUST']);

const words = value => typeof value === 'string' && value.trim() !== '';

/** The variable for a tool whose link is these five settings. `since`: when the owner turned it on, in milliseconds. What was
 * given out before is ended once for each new `since`, so a change that keeps it on keeps its time too. */
export function askSetting(link, { carriesWords = false, since }) {
  const absent = linkNames.filter(name => !words(link[name]));
  if (absent.length) throw new Error(`Incomplete Business link: ${absent.join(', ')}`);
  if (!Number.isSafeInteger(since) || since < 1) throw new Error('Invalid time');
  return JSON.stringify({ v: 1, words: carriesWords, since, link: Object.fromEntries(linkNames.map(name => [name, link[name]])) });
}

/** What the variable says, or null where the setting is off. One that cannot be read still keeps the Business out: `link` is
 * then null, and no message of the Business can be checked. */
export function readAsk(value) {
  if (value === undefined || value === null || value === '') return null;
  try {
    const ask = JSON.parse(value), { link } = ask;
    if (ask.v !== 1 || typeof ask.words !== 'boolean' || !Number.isSafeInteger(ask.since) || !linkNames.every(name => words(link[name]))) throw new Error();
    return { mode: ask.words ? 'ask-with-words' : 'ask', carriesWords: ask.words, since: ask.since, link: Object.fromEntries(linkNames.map(name => [name, link[name]])),
      trust: { issuer: link.RER_OWNER_CLAIM_ISSUER, installationId: link.RER_OWNER_CLAIM_INSTALLATION_ID, appOrigin: link.RER_OWNER_CLAIM_APP_ORIGIN,
        publicKeys: JSON.parse(link.RER_OWNER_CLAIM_PUBLIC_KEYS) } };
  } catch { return { mode: 'ask', carriesWords: false, since: 1, link: null, trust: null }; }
}

/** The value a change of the Worker's variables sets, or undefined for one that is not about this setting. */
export function changedAccess(bindings, vars = {}) {
  if (!bindings.includes(BUSINESS_ASK)) return undefined;
  return vars[BUSINESS_ASK] ? readAsk(vars[BUSINESS_ASK]).mode : linkNames.every(name => vars[name]) ? 'enter' : undefined;
}
