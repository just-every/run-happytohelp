import {pageScript,pageStyle} from '../../vendor/agent-base/modules/agent-door/page-style'
import {actionName} from '../../vendor/agent-base/modules/agent-door/page-words'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import type {hostedApprovals} from './hosted-approvals'
import type {hostedGrantInventory} from './hosted-management-grants'

type Grants=Awaited<ReturnType<typeof hostedGrantInventory>>['grants']
type Approvals=Awaited<ReturnType<typeof hostedApprovals>>
const entities:Record<string,string>={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>entities[c]!)
const labels={
 active:'Active', revoked:'Revoked', superseded:'Replaced by a newer grant', expired:'Expired',
 key_withdrawn:'Install key withdrawn',job_withdrawn:'Job withdrawn',sponsor_changed:'Owner or workspace changed',
 policy_revoked:'Revoked by policy',suspended:'Suspended by installation policy',
}
const time=(value:string)=>`<time datetime="${escape(value)}">${escape(value)}</time>`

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

export function hostedAgentsPage(grants:Grants,approvals:Approvals,options:AgentDoorOptions){
 const nonce=crypto.randomUUID().replaceAll('-','')
 const pending=approvals.filter(approval=>approval.state==='pending')
 const runtime={options,tools:options.tools,now:options.now??Date.now}
 const waiting=pending.length?`<section aria-labelledby="approvals-title"><h2 id="approvals-title">Waiting for approval</h2><ul class="stack">${pending.map(item=>{
  const summary=item.summary,uri='uri' in summary?summary.uri:undefined
  const items=typeof uri==='string'?[uri]:'items' in summary&&Array.isArray(summary.items)?summary.items:[]
  const details=items.filter((item):item is string=>typeof item==='string').map(text=>`<li>${escape(text)}</li>`).join('')
  return `<li><a class="row-title" href="/agents/approvals/${encodeURIComponent(item.id)}" data-approval-id="${escape(item.id)}">${escape(actionName(runtime,item.tool,uri))}</a>
   <p class="meta">${escape(item.prepared_by.label)} · expires ${time(item.expires_at)}</p>${details?`<ul data-approval-summary>${details}</ul>`:''}</li>`
 }).join('')}</ul></section>`:''
 const inventory=grants.length?`<ul class="stack">${grantRows(grants)}</ul>`:'<p class="muted">No installer grants for this workspace.</p>'
 return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Agents · HappyToHelp</title><style nonce="${nonce}">${pageStyle}</style><link rel="stylesheet" href="/rer-theme.css"></head>
  <body><a class="skip" href="#main">Skip to content</a><header><a href="/app">HappyToHelp</a><nav aria-label="Main"><a href="/agents" aria-current="page">Agents</a></nav></header>
  <main id="main"><div id="action-status" class="status" role="status" aria-live="polite" tabindex="-1"></div><h1>Agents</h1>${waiting}
  <section aria-labelledby="grants-title"><h2 id="grants-title">Agent grants</h2>${inventory}</section><p class="meta" data-time-zone>Times are UTC.</p></main>
  <script nonce="${nonce}">${pageScript}</script></body></html>`,{headers:{
   'content-type':'text/html; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-robots-tag':'noindex',
   'content-security-policy':`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'self' 'nonce-${nonce}'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
  }})
}
