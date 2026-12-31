import type {Env} from '../../platform/env'
import type {OwnKeyOptions} from '../../vendor/agent-base/modules/agent-door/index'
import type {KeyGate} from '../../vendor/agent-base/modules/agent-door/own-keys-page'
import {recentStepUp,STEP_UP_MS} from '../../modules/identity/two-factor/state'
import {signinMailReaches} from '../../modules/identity/two-factor/email-step-up'
import {openedFromBusiness} from '../../modules/identity/business-open.mjs'
import {escape,mailLink,linkScript} from './hosted-management-page'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {ANSWER_TOOL,DRAFT,EARLIER,LEARN,LIST,READ,REPORT} from './outside-desk-names'
import {nativeSession} from './people'

const own=(...names:string[])=>names.map(name=>'happytohelp.'+name)

/** What a key the owner makes opens, in the desk he keeps too. "Look only" opens nothing that writes: the door refuses to start
 * otherwise. "Look and work" adds internal work. Only "Look, work and ask" adds answers to customers, here and in a kept desk.
 * Publishing articles, changing settings, imports and switching to automatic replies stay out. */
export const ownKeyScopes:OwnKeyOptions={
 look:[...own('conversations.list','conversations.read','context.read','notes.read','drafts.read','people.read','teammates.list',
  'articles.list','articles.read','saved_replies.list','saved_replies.read','facts.list','held_mail.list','held_mail.read',
  'notices.read','settings.read','reports.read','workflows.read','ai.read','ai_replies.read','integrations.read','jobs.read','operations.read'),LIST,READ,EARLIER,REPORT,'events:read'],
 work:[...own('conversations.draft','conversations.note','conversations.assign','conversations.status','conversations.update','conversations.link',
  'conversations.no_reply_needed','conversations.spam','articles.draft','articles.revise','facts.record','facts.update',
  'saved_replies.create','saved_replies.update','held_mail.release','people.do_not_write','opt_outs.bring'),DRAFT,LEARN],
 ask:[REPLY_TOOL,ANSWER_TOOL],
 unavailable:{
  'happytohelp.import':'Ask the owner to check Move in under Settings. An agent needs separate happytohelp.import access.',
  'happytohelp.drafts.context':'This needs the support-specialist grant. For an ordinary draft, read the ticket with happytohelp.conversations.read and use happytohelp.conversations.draft with a Look and work key.',
 },
}

/** A key outlives the session that makes it, so making one asks for the same recent step-up as an API token or an export.
 * An owner who opened HappyToHelp from the Business in that time has shown who he is. */
export async function provenNow(env:Env,request:Request){
 const security=(await nativeSession(env,request))?.security
 return !!security&&recentStepUp(security)||await openedFromBusiness(env,request,STEP_UP_MS)
}

const confirmScript=`
for (const form of document.querySelectorAll('[data-step-up]')) form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button'), field = form.querySelector('input');
  button.disabled = true;
  status.textContent = 'Checking…';
  try {
    const response = await fetch('/api/identity/step-up', {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({[field.name]: field.value})});
    if (response.ok) { location.reload(); return; }
    status.textContent = (await response.json()).error || 'That did not match. Try again.';
  } catch { status.textContent = 'Could not check it. Try again.'; }
  status.focus();
  button.disabled = false;
});
`

/** In place of the form for an owner whose last proof is older than a step-up: his code or password, a new Open from his
 * `business`, or a link by mail. */
export async function confirmFirst(env:Env,request:Request,email:string,business:string|null):Promise<KeyGate|null>{
 if(await provenNow(env,request))return null
 const actor=await nativeSession(env,request),factor=!!actor?.security?.hasFactor
 const password=!factor&&!!actor&&!!await env.DB.prepare('SELECT 1 FROM credentials WHERE user_id=?').bind(actor.id).first()
 const mail=!factor&&await signinMailReaches(env,email)
 const field=(name:string,label:string,extra:string)=>`<form data-step-up><div class="field"><label for="step-up">${label}</label><input id="step-up" name="${name}" required ${extra}></div><p class="field"><button type="submit">Confirm</button></p></form>`
 const entry=factor?field('code','Code from your authenticator app','inputmode="numeric" autocomplete="one-time-code"')+'<p class="meta">With a passkey, sign out and sign in again. Then come back to this page.</p>':
  password?field('password','Your password','type="password" autocomplete="current-password"'):''
 return {script:confirmScript+linkScript,html:`<section aria-labelledby="confirm-title" data-own-key-confirm><h2 id="confirm-title">To make a key, confirm it is you</h2>
  <p>A key works longer than this sign-in. After you confirm, you can make keys for 15 minutes.</p>${entry}
  ${business?`<p>${entry?'Or open':'Open'} HappyToHelp from your Business again. Then come back to this page.</p>`:entry||mail?'':'<p>Sign out and sign in again. Then come back to this page.</p>'}
  ${business||mail?`<div class="actions">${business?`<a class="button" href="${escape(business)}">Go to your Business</a>`:''}${mail?mailLink(escape(email)):''}</div>`:''}</section>`}
}
