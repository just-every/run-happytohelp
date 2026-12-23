import React,{useEffect,useState} from 'react';
import {nativeRequest} from '../../transport';

export const messages={
 away_reply:['Away message in chat','Posted once when a customer writes while your team is away.'],
 request_received:['“Request received” email','Sent once when a new ticket arrives.'],
 ticket_solved:['“Request solved” email','Sent once when a ticket is first solved.'],
 chat_rating:['Rating request in chat','Shown when a chat is solved.'],
 survey:['Satisfaction survey','Sent by email, SMS or social message after a ticket is solved.'],
};
export const automaticMessagesPath=projectId=>`/api/management/projects/${projectId}/automatic-messages`;
export const jsonPut=value=>({method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});

/** Whoever chose to be asked before messages to customers reads here which ones HappyToHelp still sends by itself, and
 *  turns them all off in one step or keeps some on purpose. It stays until answered, and changes nothing before that. */
export function StillByThemselves({projectId,state,onAnswered}){
 const [keep,setKeep]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const on=state.messages.filter(message=>message.on).map(message=>message.id),kept=on.filter(id=>keep.includes(id)),off=on.filter(id=>!keep.includes(id));
 if(!state.asks_first||state.answered||!on.length)return null;
 const save=async()=>{
  setBusy(true);setError('');
  try{onAnswered((await nativeRequest(automaticMessagesPath(projectId),jsonPut({turn_off:off}))).data,off);}
  catch(e){setError(e.message);}
  finally{setBusy(false);}
 };
 return <section className="alert alert-warning mt-3" aria-labelledby="still-by-themselves" data-testid="still-by-themselves">
  <h3 className="h6" id="still-by-themselves">These messages still go to customers by themselves</h3>
  <p>You chose to see messages before customers do. These do not wait for you. Tick the ones to keep.</p>
  <fieldset disabled={busy}><legend className="visually-hidden">Messages to keep</legend>{on.map(id=><div className="form-check mb-2" key={id}>
   <input className="form-check-input" type="checkbox" id={'keep-'+id} checked={keep.includes(id)} aria-describedby={'keep-'+id+'-when'} onChange={event=>{const {checked}=event.target;setKeep(now=>checked?[...now,id]:now.filter(other=>other!==id));}}/>
   <label className="form-check-label" htmlFor={'keep-'+id}>Keep: {messages[id][0]}</label><div className="form-text" id={'keep-'+id+'-when'}>{messages[id][1]}</div>
  </div>)}</fieldset>
  {state.others.workflow_emails&&<p>A workflow you published also emails customers. Change it under Workflows.</p>}
  {error&&<p role="alert" className="text-danger">{error}</p>}
  <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{busy?'Saving…':!kept.length?'Turn all off':off.length?`Turn off ${off.length}, keep ${kept.length}`:'Keep all on'}</button>
 </section>;
}

/** The same question beside the choice itself. `choice` changes when another choice is made. */
export default function StillByThemselvesNow({projectId,choice}){
 const [state,setState]=useState(null),[off,setOff]=useState(null);
 useEffect(()=>{
  let active=true;
  setState(null);setOff(null);
  // Only owners and admins may turn them off, so nobody else is asked.
  nativeRequest(automaticMessagesPath(projectId)).then(result=>{if(active)setState(result.data);}).catch(()=>{});
  return ()=>{active=false;};
 },[projectId,choice]);
 if(!state)return null;
 if(off)return <p role="status" className="settings-note">{off.length?`Turned off: ${off.map(id=>messages[id][0]).join(', ')}.`:'Kept as they are.'} Change this any time under Settings → Workspace → Notifications.</p>;
 return <StillByThemselves projectId={projectId} state={state} onAnswered={(next,turned)=>{setState(next);setOff(turned);}}/>;
}
