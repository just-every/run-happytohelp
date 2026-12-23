import {Hold,Workflow,Survey,Claims} from './NoticeControls';
import React,{useEffect,useState} from 'react';
import {nativeRequest} from '../../transport';
import {Section,Feedback} from '../forms';

function Choices({projectId,event,effective,claims}){
 const label=event==='request_received'?'Request received':'Ticket solved';
 return <details className="mb-3">
  <summary>{label} · {effective.filter(row=>row.effective).length} of {effective.length} on</summary>
  <div className="table-responsive"><table className="table table-sm text-break">
   <caption>Each scope shows channel above brand. Other covers unmatched values.</caption>
   <thead><tr><th>Scope</th><th>Source</th><th>Saved</th><th>Now</th></tr></thead>
   <tbody>{effective.map(row=><tr key={row.channel+':'+row.brand_id}>
    <td>{row.channel==='*'?'Other':row.channel}<br/>{row.brand_id==='*'?'Other':row.brand_id===projectId?'Workspace':row.brand_id}</td>
    <td>{row.source==='implicit'?'Built-in':row.source_channel==='*'?(row.source_brand_id==='*'?'Default':'Brand'):(row.source_brand_id==='*'?'Channel':'Both')}</td>
    <td>{row.configured?'On':'Off'}</td><td>{row.effective?'On':'Off'}</td>
   </tr>)}</tbody>
  </table></div>
  <Claims claims={claims}/>
 </details>;
}

export default function AutomaticNotices({projectId,saved}){
 const path=`/api/management/projects/${projectId}/automatic-notices`;
 const [state,setState]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let active=true;
  setError('');
  nativeRequest(path).then(value=>{if(active)setState(value);}).catch(e=>{if(active)setError(e.message);});
  return ()=>{active=false;};
 },[path,saved]);
 const update=async (family,action,revision)=>{
  setBusy(true);setError('');
  try{
   if(action)await nativeRequest(path,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({family,action,revision})});
   setState(await nativeRequest(path));
  }catch(e){setState(null);setError(e.message+' Refresh to check the current hold.');}
  finally{setBusy(false);}
 };
 return <Section title="Automatic customer notices" card>
  <Feedback error={error}/>
  {state&&<>
   <p>Mail mode · {state.mail.mode}. Workspace mail · {state.mail.workspace_enabled?'allowed':'disabled'}. Inbound address · {state.mail.inbound_address_set?'set':'unset'}.
    {state.mail.managed&&(' Managed route · '+(state.mail.managed_route_active?'active':'inactive')+'.')}</p>
   <p>Already claimed mail may still go out. Inbound mail, staff replies, participant copies, scheduled replies and scripts can continue.</p>
   <Hold key={'a'+state.revision} label="Request and solved emails, away message and rating request" family="automatic" state={state} busy={busy} update={update}>
    {state.events.map(event=><Choices key={event.event} projectId={projectId} {...event}/>)}
    <p>In chat · Away message {state.chat.away_reply.effective?'on':'off'}. Rating request {state.chat.chat_rating.effective?'on':'off'}.{!state.chat.covered&&' This hold is older and covers only the two emails. Restore it and hold again to cover these too.'}</p>
   </Hold>
   <Hold key={'w'+state.workflow.revision} label="Workflow customer emails" family="workflow" state={state.workflow} busy={busy} update={update}><Workflow data={state.workflow}/></Hold>
   <Hold key={'s'+state.survey.revision} label="Email survey invitations" family="survey" state={state.survey} busy={busy} update={update}><Survey data={state.survey}/></Hold>
   <p>{state.activity.pending_outbox_messages} pending outbox messages · {state.activity.open_scheduled_replies} open scheduled replies</p>
   <details className="mb-3"><summary>How choices, pending work and restore behave</summary>
    {state.limits.map(line=><p className="settings-note" key={line}>{line}</p>)}
   </details>
  </>}
  <button type="button" className="btn btn-link" disabled={busy} onClick={()=>update()}>Refresh notice status</button>
 </Section>;
}
