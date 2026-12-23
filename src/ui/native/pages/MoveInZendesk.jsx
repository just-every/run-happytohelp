import React,{useEffect,useRef,useState} from 'react';
import {nativeRequest} from '../transport';
import {Feedback,Field} from './forms';
import DeveloperHandoff from '../setup-help/DeveloperHandoff';
import {reasonLabel} from './move-in-presentation';
import MoveInZendeskFiles from './MoveInZendeskFiles';

const returned={connected:'Zendesk is connected.',denied:'Zendesk sign-in was cancelled. Choose Connect to try again.',expired:'The Zendesk sign-in took too long. Choose Connect again.',failed:'Zendesk did not accept the sign-in. Ask your account manager to check the connection details, then connect again.',conflict:'This workspace already holds history from another Zendesk account.'};
const working=['pulling','reviewing','applying'];
const phases={fields:'Reading ticket fields',articles:'Reading Help Center articles',organizations:'Reading organizations',users:'Reading people',tickets:'Reading tickets',comments:'Reading every comment',people:'Reading people the tickets mention',packing:'Preparing batches for review',review:'Preparing the review',apply:'Importing approved batches',done:'Done'};
const count=(n,one,many=`${one}s`)=>`${n} ${n===1?one:many}`;

/** Connect a Public OAuth client, pull the whole account and approve it once. */
export default function MoveInZendesk({projectId,onOpenRun}){
 const base=`/api/move-in/projects/${projectId}/zendesk`,poll=useRef(null);
 const [connection,setConnection]=useState(null),[pull,setPull]=useState(null),[form,setForm]=useState({subdomain:'',clientId:''}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [notice]=useState(()=>returned[new URLSearchParams(window.location.search).get('zendesk')]||'');
 const load=()=>Promise.all([nativeRequest(`${base}/connection`),nativeRequest(`${base}/pulls`)]).then(([c,p])=>{setConnection(c);setPull(p.data[0]||null)}).catch(e=>setError(e.message));
 useEffect(()=>{load()},[base]);
 // Refresh the active pull in place; the view is never remounted.
 useEffect(()=>{if(!pull||!working.includes(pull.state)||pull.error)return;poll.current=setInterval(()=>nativeRequest(`${base}/pulls/${pull.id}`).then(r=>setPull(r.data)).catch(e=>setError(e.message)),2000);return()=>clearInterval(poll.current)},[base,pull?.id,pull?.state,pull?.error]);
 const act=async(path,options)=>{setBusy(true);setError('');try{return await nativeRequest(path,options)}catch(e){setError(e.message)}finally{setBusy(false)}};
 const json=body=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const connect=async event=>{event.preventDefault();const result=await act(`${base}/connect`,json(form));if(result?.url)window.location.assign(result.url)};
 const start=async()=>{const result=await act(`${base}/pulls`,json({}));if(result)setPull(result.data)};
 const step=async name=>{const result=await act(`${base}/pulls/${pull.id}/${name}`,json(name==='approve'?{fingerprint:pull.fingerprint}:{}));if(result)setPull(result.data)};
 const disconnect=async()=>{const result=await act(`${base}/connection`,{method:'DELETE'});if(result){setError(result.revoke.outcome==='revoked'?'':`Disconnected here. Zendesk ${result.revoke.outcome==='refused'?`did not revoke the token (HTTP ${result.revoke.status}); revoke it under Admin Center, Apps and integrations, APIs, OAuth clients`:'could not be reached to revoke the token'}.`);await load()}};
 if(!connection)return <div className="sh-steps mt-3"><Feedback error={error}/><p role="status">Checking the Zendesk connection…</p></div>;
 const redirect=`${window.location.origin}/api/move-in/zendesk/callback`;
 return <div className="sh-steps mt-3" data-zendesk-connection={connection.state}><Feedback error={error}/>{notice&&<p role="status">{notice}</p>}
  {!connection.connected?<>
   <p>Bring your Zendesk conversations over. Whoever manages your Zendesk account does one step, in about five minutes. If that is you, open the details below. Otherwise send them the steps.</p>
   <p>You can keep answering in Zendesk. HappyToHelp only reads it: nothing is sent, and nothing there changes. Disconnect ends the access at any time.</p>
   {connection.state==='reconnect'&&<p role="alert">Reconnect Zendesk: its sign-in expired or was refused.</p>}
   <DeveloperHandoff what="Your Zendesk account manager creates a connection for this move." unlocks="Then you can connect the account and review your history." subject="Prepare our Zendesk move to HappyToHelp"
    steps={`1. In Zendesk Admin Center, open Apps and integrations → APIs → OAuth clients and add a client.\n2. Choose Client kind: Public. Allowed scopes: read and hc:read.\n3. Set redirect URL: ${redirect}\n4. Save and return the client Identifier and the Zendesk account name to the workspace owner. No client secret is needed.`}/>
   <h3>Waiting for your Zendesk details</h3>
   <form onSubmit={connect}>
    <Field name="subdomain" label="Your Zendesk account" hint="The name before .zendesk.com in your Zendesk address." value={form.subdomain} onChange={(_,value)=>setForm(old=>({...old,subdomain:value}))} required/>
    <Field name="clientId" label="Connection identifier from your account manager" value={form.clientId} onChange={(_,value)=>setForm(old=>({...old,clientId:value}))} required/>
    <button type="submit" className="btn btn-primary" disabled={busy||!form.subdomain||!form.clientId}>Connect</button>
   </form>
  </>:<>
   <p><b>Connected to {connection.subdomain}.zendesk.com</b> <button type="button" className="btn btn-link" disabled={busy||working.includes(pull?.state)} onClick={disconnect}>Disconnect</button></p>
   {!pull&&<p>Your support agent can now read who is waiting in Zendesk. It asks for your yes the first time. To bring the whole account over yourself, choose Pull everything.</p>}
  {!pull||['applied','abandoned'].includes(pull.state)?<button type="button" className="btn btn-primary" disabled={busy} onClick={start}>{pull?.state==='applied'&&!pull.readsFrom?'Pull new and changed history':'Pull everything'}</button>:null}
  </>}
  {pull&&<PullStatus pull={pull} busy={busy} onStep={step} onOpenRun={onOpenRun}/>}
  {connection.state!=='none'&&<MoveInZendeskFiles base={base} connected={connection.connected} ready={pull?.state==='applied'}/>}
 </div>;
}

function PullStatus({pull,busy,onStep,onOpenRun}){
 const {tickets,articles,replies,statuses,keptAsImported:kept}=pull.totals,covered=pull.batches.filter(b=>b.covered),refusedInCovered=covered.some(b=>b.summary?.refused>0);
 const needsResume=pull.state==='ready'&&pull.approvedAt===null&&(pull.needsReplan||pull.batches.some(b=>b.error));
 const heading=pull.state==='ready'?'Ready for your approval':pull.state==='applied'?'Pull imported':pull.state==='abandoned'?'Pull stopped':phases[pull.phase]||'Working';
 return <section className="mt-3" aria-label="Zendesk pull">
  <h3>{heading}</h3>
  {pull.follows?<p className="settings-note">Your support agent runs this under your yes to following Zendesk. You can take that yes back on the <a href="/agents">Agents page</a>.{pull.readsFrom&&` It began with tickets that changed since ${pull.readsFrom}. Pull everything brings the older ones.`}</p>:!pull.yours&&<p className="settings-note">Started by another member of this workspace.</p>}
  {pull.error?<p role="alert">{reasonLabel(pull.error.replace(/:\d+$/,''))} {pull.yours&&<button type="button" className="btn btn-white btn-sm" disabled={busy} onClick={()=>onStep('resume')}>Resume pull</button>}</p>:working.includes(pull.state)&&<p role="status">{phases[pull.phase]||'Working'}…{pull.nextAt>Date.now()?' Zendesk asked us to wait a moment.':''}</p>}
  {!pull.error&&needsResume&&pull.yours&&<p><button type="button" className="btn btn-white btn-sm" disabled={busy} onClick={()=>onStep('resume')}>Resume pull</button></p>}
  {pull.canTakeOver&&<p><button type="button" className="btn btn-white btn-sm" disabled={busy} onClick={()=>onStep('resume')}>Take over pull</button> <span className="settings-note">It reads again under your name.</span></p>}
  <ul>
   <li>Tickets: {tickets.seen} seen, {tickets.deleted} deleted in Zendesk (not imported){tickets.alreadyImported?`, ${tickets.alreadyImported} already imported`:''}{tickets.ownCopies?`, ${tickets.ownCopies} already here as your own conversations`:''}, {tickets.imported} imported, {tickets.refused} refused</li>
   {replies.seen>0&&<li>New replies on imported tickets: {replies.imported} imported, {replies.refused} refused</li>}
   {statuses.seen>0&&<li>Status changes on imported tickets: {statuses.imported} of {statuses.seen} brought across</li>}
   {kept.tickets+kept.users+kept.organizations>0&&<li>Changed in Zendesk, kept as imported: {count(kept.tickets,'ticket')}, {count(kept.users,'person','people')}, {count(kept.organizations,'organization')}</li>}
   <li>People: {pull.totals.users} · Organizations: {pull.totals.organizations}</li>
   <li>Articles: {articles.published} to publish, {articles.draft} drafts, {articles.heldBack} held back for restricted audiences{articles.unavailable?' (no Help Center)':''}</li>
   <li>Batches: {pull.progress.batchesReviewed} of {pull.progress.batches} reviewed, {pull.progress.batchesApplied} imported</li>
  </ul>
  {pull.state==='ready'&&pull.yours&&!pull.follows&&<div className="move-in-actions"><button type="button" className="btn btn-primary" disabled={busy} onClick={()=>onStep('approve')}>{covered.length?`Approve and import ${count(covered.length,'batch','batches')}`:'Approve: nothing new to import'}</button>{refusedInCovered&&<span className="settings-note">Refused records stay out; everything else imports.</span>}</div>}
  {pull.batches.length>0&&<details className="move-in-details"><summary>Batches</summary><ul>{pull.batches.map(b=><li key={b.ordinal}>{pull.yours?<button type="button" className="btn btn-link" onClick={()=>onOpenRun(b.runId)}>{b.filename}</button>:b.filename} {b.stopped?`stopped: ${reasonLabel(b.error)}`:b.nothingToImport?'nothing to import':b.state}</li>)}</ul></details>}
  {pull.refusalsTotal>0&&<details className="move-in-details"><summary>{count(pull.refusalsTotal,'refused record')}</summary><ul>{pull.refusals.map(r=><li key={`${r.kind}/${r.sourceId}`}>{r.kind.replace('_',' ')} {r.sourceId}: {reasonLabel(r.reason)}</li>)}</ul></details>}
  {pull.canStop&&<button type="button" className="btn btn-link" disabled={busy} onClick={()=>onStep('abandon')}>Stop this pull</button>}
  {pull.canStop&&pull.state==='applying'&&<span className="settings-note">Batches already imported stay; the next pull imports the rest.</span>}
 </section>;
}
