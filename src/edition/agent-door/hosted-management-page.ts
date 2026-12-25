import {pageScript,pageStyle} from '../../vendor/agent-base/modules/agent-door/page-style'
import {returnedNotice} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {actionName} from '../../vendor/agent-base/modules/agent-door/page-words'
import type {approvalView} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import type {hostedGrantInventory} from './hosted-management-grants'
import {SECURITY_PAGE,firstPasswordNeeded} from '../../modules/identity/first-password'

type Grants=Awaited<ReturnType<typeof hostedGrantInventory>>['grants']
type Approval=ReturnType<typeof approvalView>
/** The way in from here: an Open from the running Business, a link by mail, or how to get in where no mail leaves. */
export type WayIn=
 |{kind:'business';url:string;email:string|null}
 |{kind:'mail';email:string}
 |{kind:'password';state:'now'|'again'}
 |{kind:'off'|'local'}
export type Visitor={kind:'signed-out';mail:boolean;business:string|null}|{kind:'owes'}

const entities:Record<string,string>={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}
export const escape=(value:string)=>value.replace(/[&<>"']/g,c=>entities[c]!)
const labels={
 active:'Active', revoked:'Revoked', superseded:'Replaced by a newer grant', expired:'Expired',
 key_withdrawn:'Install key withdrawn',job_withdrawn:'Job withdrawn',sponsor_changed:'Owner or workspace changed',
 policy_revoked:'Revoked by policy',suspended:'Suspended by installation policy',
}
const time=(value:string)=>`<time datetime="${escape(value)}">${escape(value)}</time>`
const button=(href:string,label:string,secondary=false)=>`<a class="${secondary?'':'button'}" href="${escape(href)}">${escape(label)}</a>`

/** Mails the link to the address on the account and brings the page up to date once it was used in this browser. */
export const linkScript=`
for (const button of document.querySelectorAll('[data-email-link]')) button.addEventListener('click', async () => {
  button.disabled = true;
  status.textContent = 'Sending…';
  let text = 'The sign-in link could not be sent. Try again in a few minutes.';
  try {
    const response = await fetch('/api/identity/step-up/email', {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({returnTo: location.pathname})});
    if (response.ok) {
      text = 'Link sent to ' + button.dataset.emailLink + '. Open it and press Sign in. You come back to this page. The link works once, for 15 minutes.';
      button.textContent = 'Send another link';
      addEventListener('focus', async () => { if ((await fetch('/agents/api/state')).ok) location.reload(); });
    } else if (response.status === 401) text = 'You are signed out. Reload this page and sign in.';
    else if (response.status === 429) text = 'Too many sign-in links were requested. Try again in an hour.';
    else text = (await response.json()).error || text;
  } catch {}
  status.textContent = text;
  status.focus();
  button.disabled = false;
});
`

function shell(title:string,content:string){
 const nonce=crypto.randomUUID().replaceAll('-','')
 return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escape(title)} · HappyToHelp</title><style nonce="${nonce}">${pageStyle}</style><link rel="stylesheet" href="/rer-theme.css"></head>
  <body><a class="skip" href="#main">Skip to content</a><header><a href="/conversations">HappyToHelp</a><nav aria-label="Main"><a href="/agents">Agents</a></nav></header>
  <main id="main"><div id="action-status" class="status" role="status" aria-live="polite" tabindex="-1"></div>${content}<noscript>Turn on JavaScript to sign in and answer.</noscript></main>
  <script nonce="${nonce}">${pageScript}${linkScript}</script></body></html>`,{headers:{
   'content-type':'text/html; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-robots-tag':'noindex',
   'content-security-policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'self' 'nonce-${nonce}'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
  }})
}

/** Why this session cannot do it, and one button that gets the owner in and back to this address. */
export function whyNot(way:WayIn,action:string){
 const why=`You cannot ${action} yet, because this sign-in does not prove that it is you.`
 if(way.kind==='business')return `${why} Open HappyToHelp from your Business: that shows it is you, and no email is needed.${way.email?` Or we email a sign-in link to ${way.email}.`:''} Then come back to this page.`
 if(way.kind==='mail')return `${why} We email a sign-in link to ${way.email}. It brings you back here.`
 if(way.kind==='password')return `${why} ${firstPasswordNeeded(way.state)} Then sign in with it and come back to this page.`
 if(way.kind==='local')return `${why} This local copy sends no email. Open the address that rer dev printed: it signs you in as the owner. Then come back to this page.`
 return `${why} HappyToHelp cannot email you a sign-in link, because outbound email is off here. Whoever installed it can let it send that one message, to the owner alone: the email guide has the steps under “Send only the owner’s sign-in link”. If you have a password, sign out and sign in with it. A link from “node scripts/hosted-signin.mjs” does not prove that it is you.`
}
export const mailLink=(escapedEmail:string)=>`<button type="button" data-email-link="${escapedEmail}">Email me a sign-in link</button>`
export function wayIn(way:WayIn,action:string){
 const press=way.kind==='business'?button(way.url,'Go to your Business')+(way.email?mailLink(escape(way.email)):''):way.kind==='mail'?mailLink(escape(way.email)):
  way.kind==='password'?button(SECURITY_PAGE,'Set a password'):way.kind==='local'?button('/login?returnTo=%2Fagents','Open sign-in'):button('/docs/email#send-only-the-owners-sign-in-link','How to get a sign-in link')
 return `<p data-way-in="${way.kind}">${escape(whyNot(way,action))}</p><div class="actions">${press}</div>`
}

function grantRows(grants:Grants){
 const shown=new Set<string>()
 return grants.map(grant=>{
  const revoke=grant.revocable&&!shown.has(grant.agent.id)
  if(revoke)shown.add(grant.agent.id)
  const form=revoke?`<form method="post" action="/agents/api/agents/${encodeURIComponent(grant.agent.id)}/revoke" data-json-action><button type="submit" data-agent-revoke="${escape(grant.agent.id)}">Revoke</button></form>`:''
  return `<li data-agent-grant="${escape(grant.id)}" data-agent-grant-state="${grant.state}">
   <p class="row-title">${escape(grant.agent.name)}</p><p class="meta">${escape(grant.job)} · ${escape(grant.scopes.join(', '))}</p>
   <p class="meta">${labels[grant.state]} · granted ${time(grant.issued_at)} · ends ${time(grant.expires_at)}</p>${form}</li>`
 }).join('')
}

const uriOf=(item:Approval)=>'uri' in item.summary&&typeof item.summary.uri==='string'?item.summary.uri:undefined
/** What the request is about, by name: "Refund times", or the address or id where it has no name. */
function subject(item:Approval){
 const summary=item.summary
 if('uri' in summary)return uriOf(item)??''
 if('target' in summary&&summary.target)return summary.target.name??summary.target.email??''
 return ''
}
const details=(item:Approval)=>'items' in item.summary&&Array.isArray(item.summary.items)?item.summary.items.filter((text):text is string=>typeof text==='string'):[]
const row=(rt:Runtime,item:Approval)=>`<li><a class="row-title" href="/agents/approvals/${encodeURIComponent(item.id)}" data-approval-id="${escape(item.id)}">${escape(actionName(rt,item.tool,uriOf(item)))}</a>
 ${subject(item)?`<p data-approval-subject>${escape(subject(item))}</p>`:''}<p class="meta">${escape(item.prepared_by.label)} · expires ${time(item.expires_at)}</p></li>`
export const waits=(count:number)=>count===1?'1 request waits for your answer':`${count} requests wait for your answer`

/** What a Pause means for the built-in assistant, beside the state it belongs to. */
export const assistantLine=(paused:boolean)=>`<p class="meta" data-assistant-state>${paused?'HappyToHelp’s built-in AI is held too: no replies, no drafts. When agents go on, it comes back and takes up customers who still wait.':'Pause and Stop hold HappyToHelp’s built-in AI too: no replies, no drafts.'}</p>`

/** /agents for an owner whose session does not decide: what waits, and the way in to answer it. */
export function ownerAgentsPage(rt:Runtime,way:WayIn,held:Approval[],grants:Grants,paused:boolean){
 // Pausing only takes away, so it needs no proof. Letting agents go on does.
 const pause=`<p data-agents-state>${paused?'Agents are paused.':'Agents are on.'}</p>${assistantLine(paused)}${paused?'':'<form method="post" action="/agents/api/pause" data-json-action><input type="hidden" name="paused" value="true"><button type="submit" class="secondary" data-agents-pause>Pause agents</button></form>'}`
 const waiting=`<section aria-labelledby="approvals-title"><h2 id="approvals-title" data-waiting="${held.length}">${held.length?waits(held.length):'Nothing waits for your answer'}</h2>
  ${wayIn(way,held.length?'answer':'change standing approvals or agent settings')}</section>
  ${held.length?`<section aria-labelledby="approvals-title"><ul class="stack">${held.map(item=>row(rt,item)).join('')}</ul></section>`:''}`
 const inventory=grants.length?`<section aria-labelledby="grants-title"><h2 id="grants-title">Agent grants</h2><ul class="stack">${grantRows(grants)}</ul></section>`:''
 const own='<section aria-labelledby="own-agent-title"><h2 id="own-agent-title">Your own agent</h2><p>See the keys you made for agents you run, and stop them.</p><a href="/agents/keys" data-own-keys-link>Your own agent</a></section>'
 return shell('Agents',`<h1>Agents</h1>${pause}${waiting}${own}${inventory}<p class="meta" data-time-zone>Times are UTC.</p>`)
}

/** One request on its own address, readable and without a yes or no. */
export function ownerRequestPage(rt:Runtime,way:WayIn,item:Approval){
 const name=actionName(rt,item.tool,uriOf(item)),items=details(item)
 return shell(name,`<h1>${escape(name)}</h1><p class="lead">${escape(item.prepared_by.label)}</p>
  <section aria-label="Sign in to answer"><p class="state" data-approval-state="pending"><strong>Waiting for your answer</strong> · expires ${time(item.expires_at)}</p>${item.returned?returnedNotice(item.returned):''}${wayIn(way,'answer')}</section>
  <section aria-labelledby="request-title"><h2 id="request-title">What your agent asks</h2><div data-approval-summary>${subject(item)?`<p class="target">${escape(subject(item))}</p>`:''}
  ${items.length?`<ul class="items">${items.map(text=>`<li>${escape(text)}</li>`).join('')}</ul>`:''}</div></section>
  <p class="meta" data-time-zone>Times are UTC.</p><a href="/agents">Open Agents</a>`)
}

/** Any other address under /agents for that owner: a closed or unknown request, or a standing approval. */
export const ownerElsewherePage=(way:WayIn,count:number)=>shell('Agents',`<h1>Agents</h1><section aria-label="Sign in">${wayIn(way,'open this page')}</section>
 ${count?`<p><a href="/agents">${waits(count)}</a></p>`:''}`)

/** Everybody else. It says nothing about what waits, or whether the address exists. */
export function signedOutPage(visitor:Visitor,path:string){
 const back='?returnTo='+encodeURIComponent(path),what=path.startsWith('/agents/approvals/')?'to see this request and answer it':'to see agent work'
 if(visitor.kind==='owes')return shell('Agents',`<h1>Agents</h1><p>Finish signing in ${what}.</p>${button('/two-factor'+back,'Finish signing in')}`)
 return shell('Agents',`<h1>Agents</h1><p>Sign in ${what}.</p><div class="actions">${visitor.mail?
  button('/login/magic'+back,'Email me a sign-in link')+button('/login'+back,'Use your password',true):button('/login'+back,'Sign in')}</div>${visitor.business?`<p>If you own this workspace, open HappyToHelp from <a href="${escape(visitor.business)}">your Business</a>, then come back to this page.</p>`:''}`)
}
