// The one answer to Run Edit Run's owner-claim-status question, whichever door gives it: Base's (../demo/owner-claim-status.mjs)
// or a seed's own (foundation/runtime/owner-claim-status.ts). Portable Web Crypto, no application or database imports.

/** Whether this owner can get in from the tool's own sign-in page now, without an agent: `true` or `false`. Left out when
 * the tool cannot tell. */
export const OWNER_CAN_SIGN_IN_HEADER = 'rer-owner-can-sign-in';
/** Proves that the answer comes from the tool that holds this pairing's secret, on the origin it was asked at. */
export const OWNER_PROOF_HEADER = 'rer-owner-proof';
/** The Worker secret `rer deploy --pair` carries from the pairing's trust file: 32 bytes, base64url without padding. */
export const OWNER_PROOF_SECRET = 'RER_OWNER_PROOF_SECRET';
const IMPORT_SWITCH_HEADER = 'rer-import-switch';

const decode = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
export const validOwnerProofSecret = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value) && encode(decode(value)) === value;

/** `v1=<HMAC-SHA-256>` over the origin the request came in on, the two headers' values as sent (an absent one is an empty
 * line) and the exact body. Throws, without the value, on a secret that is not one. */
export async function ownerProof(secret, { origin, canSignIn = '', importSwitch = '', body }) {
  if (!validOwnerProofSecret(secret)) throw new Error('invalid_owner_proof_secret');
  const key = await crypto.subtle.importKey('raw', decode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const message = ['rer-owner-proof-v1', origin, canSignIn, importSwitch, body].join('\n');
  return `v1=${encode(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message))))}`;
}

/** The 200 answer: `value` as JSON under the door's own `headers`, with what the tool knows of its owner's way in
 * (`canSignIn`: true, false, or undefined when it cannot tell) and, when it holds the pairing's secret, the proof over
 * exactly what is sent. A refusal is never given through here: it carries no proof. */
export async function ownerAnswer(request, value, { headers = {}, secret, canSignIn } = {}) {
  const body = JSON.stringify(value), sent = new Headers(headers);
  sent.set('content-type', 'application/json');
  if (typeof canSignIn === 'boolean') sent.set(OWNER_CAN_SIGN_IN_HEADER, String(canSignIn));
  if (secret) sent.set(OWNER_PROOF_HEADER, await ownerProof(secret, { origin: new URL(request.url).origin, body,
    canSignIn: sent.get(OWNER_CAN_SIGN_IN_HEADER) ?? '', importSwitch: sent.get(IMPORT_SWITCH_HEADER) ?? '' }));
  return new Response(body, { status: 200, headers: sent });
}
