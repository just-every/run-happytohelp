import React,{useState} from 'react';

export function Hold({family,state,busy,update,label,children}){
 const [confirm,setConfirm]=useState(false);
 const action=state.held?'restore':'hold';
 return <div className="border-top py-3">
  <h3 className="h6">{label} · <span role="status">{state.held?'On hold':'Saved choices apply'}</span></h3>
  {children}
  {state.held&&!state.can_restore?<p>Only the holder or a workspace owner can restore these notices.</p>:
   confirm?<><p>{state.held?(state.owned?'':'Another caller placed this hold. ')+'Allow future eligible mail with the latest saved choices? Skipped work stays skipped.':'Skip unclaimed work in this category through restore, including pending work and new settings?'}</p>
    <button type="button" className="btn btn-primary me-2" disabled={busy} onClick={()=>{setConfirm(false);update(family,action,state.revision);}}>Confirm {action}</button>
    <button type="button" className="btn btn-link" onClick={()=>setConfirm(false)}>Cancel</button></>:
   <button type="button" className="btn btn-outline-primary" disabled={busy} onClick={()=>setConfirm(true)}>{state.held?'Restore saved choices':family==='automatic'?'Hold both notices':family==='workflow'?'Hold customer actions':'Hold survey email'}</button>}
 </div>;
}

export function Claims({claims}){
 return <p className="settings-note">Recorded claims · {claims.map(c=>c.state+' '+c.total+' ('+c.recorded_recipients+' recorded recipients, '+c.accepted+' accepted, '+c.failed+' failed'+(c.missing_audience?', '+c.missing_audience+' missing audience records':'')+')').join(', ')||'None'}</p>;
}

export function Workflow({data}){
 return <>
  <p>Skip customer emails while assignments, staff alerts and status changes continue. Solving a ticket can still trigger the other two categories.</p>
  <details className="mb-3"><summary>Published rules ({data.rules.length}) and recorded work</summary>
   {data.rules.map(r=><div key={r.id} className="my-2 text-break">
    <strong>{r.event||r.kind} · v{r.version}</strong> {r.timer&&(' · '+r.timer.hours+(r.timer.business_hours?' business':'')+' hours from '+r.timer.field.replaceAll('_',' '))}
    <div className="settings-note">{r.id}</div>
    {r.missing_version?'Missing published version':<ol>{r.routing&&<li>Route · {r.routing}</li>}
     {r.actions.map(a=><li key={a.index}>{a.type} {(a.category||a.kind)?.replaceAll('_',' ')} {a.audience&&a.audience!==a.kind&&(' · '+a.audience.replaceAll('_',' '))}{a.effective!==undefined&&(a.effective?' · Allowed':' · Held')}</li>)}</ol>}
   </div>)}
   <p>{data.pending_events} pending events · {data.unqueued_customer_actions} customer actions awaiting a notice record · {data.missing_customer_records} missing records</p>
   {data.notifications.map(n=><div key={n.customer+':'+n.state}>{n.customer?'Customer':'Staff'} · {n.state} {n.total}</div>)}
   <Claims claims={data.claims}/>
  </details>
 </>;
}

export function Survey({data}){
 return <>
  <p>Email invitations {data.effective?'allowed':data.held?'held':'off'} · Saved {data.enabled?'on':'off'} · {data.delay_minutes} min delay. Widget feedback stays separate.</p>
  <details className="mb-3"><summary>{data.eligible} eligible cycles · {data.pending} pending · {data.sending} sending</summary>
   <p>Signing {data.signing_configured?'configured':'unavailable'} · {data.due} due · {data.sent} accepted · {data.failed} failed · {data.uncertain} uncertain · {data.cancelled} cancelled · {data.suppressed} suppressed · {data.erased} erased addresses</p>
  </details>
 </>;
}
