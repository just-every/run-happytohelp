import type {Env} from '../../platform/env'
import {asksOnly} from '../../platform/business-ask'
import {escape,shell} from '../../vendor/agent-base/modules/agent-door/page-frame'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {SECURITY_PAGE} from '../../modules/identity/first-password'
import {BUSINESS_OWNER_API,BUSINESS_OWNER_PAGE,businessOwner,candidates,type BusinessOwner} from './business-owner'

const script=`
for (const form of document.querySelectorAll('[data-business-owner]')) form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button'), chosen = form.querySelector('[name=owner]:checked');
  if (!chosen) { status.textContent = 'Choose the new owner.'; status.focus(); return; }
  button.disabled = true;
  status.textContent = 'Handing over…';
  try {
    const response = await fetch(form.action, {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({owner: chosen.value, email: chosen.dataset.email, proof: form.querySelector('[name=proof]').value})});
    if (response.ok) { location.reload(); return; }
    status.textContent = (await response.json()).error || 'Nothing changed. Try again.';
  } catch { status.textContent = 'Could not reach HappyToHelp. Reload this page to see whether it changed.'; }
  status.focus();
  button.disabled = false;
});
`
const named=(person:{name:string;email:string})=>`<strong>${escape(person.name)}</strong> (${escape(person.email)})`
const team=(owner:BusinessOwner)=>`/projects/${owner.project}/agents`
const waitingLine=(owner:BusinessOwner)=>owner.accepted?.waiting===owner.business?`<p data-business-owner-waiting>Waiting for the Business of ${named(owner)}. Until they connect HappyToHelp there again, nothing the Business sends is taken. It is done once their agent has paired HappyToHelp.</p>`:''

/** On the Agents page: whose Business it is, and the way to hand it over. */
export async function businessOwnerSection(env:Env){
 const owner=await businessOwner(env)
 if(!owner||owner.stopped&&!asksOnly(env))return ''
 return `<section aria-labelledby="business-owner-title"><h2 id="business-owner-title">Who owns your Business</h2><p>HappyToHelp takes your Business’s word only for ${named(owner)}.</p>${waitingLine(owner)}
  <a href="${BUSINESS_OWNER_PAGE}" data-business-owner-link>The Business has a new owner</a></section>`
}

/** For a person who is signed in as an owner. Only this installation's own owner gets the form. */
export async function businessOwnerPage(env:Env,rt:Runtime,person:{id:string}){
 const title='The Business has a new owner',page=(content:string)=>shell(rt,title,`<h1>${title}</h1>${content}<p><a href="/agents">Open Agents</a></p>`,200,true,script)
 const owner=await businessOwner(env)
 // With the choice to ask only, the owner can end the Business's Stop here. A stopped link takes no new owner's settings.
 if(owner?.stopped&&asksOnly(env))return page('<p>Your Business has stopped HappyToHelp. Let agents go on at <a href="/agents">Agents</a> first, then come back to this page.</p>')
 if(!owner||owner.stopped)return page('<p>No Business is linked to HappyToHelp, so there is nothing to hand over.</p>')
 if(owner.id!==person.id)return page(`${waitingLine(owner)}<p>Only ${named(owner)} can hand HappyToHelp over, and only here. If they cannot sign in any more, they first <a href="/docs/account-security#owner-recovery">recover their account</a>.</p>
  ${owner.accepted?.from.id===person.id?`<p>You handed it over. You are still an owner in <a href="${team(owner)}">Team</a>, with your own sign-in, until somebody takes you out there.</p>`:''}`)
 const others=await candidates(env,owner)
 const what=`<section aria-labelledby="ends-title"><h2 id="ends-title">What happens</h2><ul class="items"><li>They become the owner of this HappyToHelp. Your Business’s word then counts only for them, and no longer for you.</li>
  <li>Every key and access of an agent ends, every lasting yes, and what waits for an answer from your agents. You are signed out everywhere else.</li>
  <li>Conversations, articles, settings and Team stay. So do you: you stay an owner in <a href="${team(owner)}">Team</a> until one of you takes you out there.</li>
  <li>Then their agent pairs HappyToHelp in the Business again. Until that is done, nothing the Business sends is taken.</li></ul></section>`
 const intro=`${waitingLine(owner)}<p>HappyToHelp is linked to your Business as ${named(owner)}. If the company now belongs to somebody else, accept them here. Their Business cannot do it by itself, whatever it sends.</p>`
 if(!others.length)return page(`${intro}<p data-business-owner-first>First invite them in <a href="${team(owner)}">Team</a> as an owner. When they have joined, come back to this page.</p>${what}`)
 if(!owner.has_factor&&!owner.has_password)return page(`${intro}<p data-business-owner-password><a href="${SECURITY_PAGE}">Set a password first</a>, under Profile → Security. Being signed in is not enough here, because your Business can sign you in.</p>${what}`)
 const proof=owner.has_factor?'<label for="proof">Code from your authenticator app, or a recovery code</label><input id="proof" name="proof" required autocomplete="one-time-code">':'<label for="proof">Your password</label><input id="proof" name="proof" type="password" required autocomplete="current-password">'
 return page(`${intro}${what}<section aria-labelledby="accept-title"><h2 id="accept-title">Accept the new owner</h2><form action="${BUSINESS_OWNER_API}" method="post" data-business-owner>
  <fieldset class="field"><legend>Who is it?</legend>${others.map(other=>`<label class="choice"><input type="radio" name="owner" value="${escape(other.id)}" data-email="${escape(other.email)}"> ${escape(other.name)}, ${escape(other.email)}</label>`).join('')}</fieldset>
  <div class="field">${proof}</div><p class="field"><button type="submit">Accept as the new owner</button></p></form></section>`)
}
