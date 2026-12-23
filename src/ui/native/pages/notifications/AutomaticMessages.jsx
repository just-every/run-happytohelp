import React,{useEffect,useState} from 'react';
import {Link} from '@tanstack/react-router';
import {nativeRequest} from '../../transport';
import {Field,Section,Feedback} from '../forms';

const messages={
 away_reply:['Away message in chat','Posted once when a customer writes while your team is away.'],
 request_received:['“Request received” email','Sent once when a new ticket arrives.'],
 ticket_solved:['“Request solved” email','Sent once when a ticket is first solved.'],
 chat_rating:['Rating request in chat','Shown when a chat is solved.'],
 survey:['Satisfaction survey','Sent by email, SMS or social message after a ticket is solved.'],
};

/** Every message HappyToHelp sends a customer without a person or agent sending it, each with one lasting switch. */
export default function AutomaticMessages({projectId,saved,onTurned}){
 const path=`/api/management/projects/${projectId}/automatic-messages`;
 const [state,setState]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState('');
 useEffect(()=>{
  let active=true;
  nativeRequest(path).then(result=>{if(active)setState(result.data);}).catch(e=>{if(active)setError(e.message);});
  return ()=>{active=false;};
 },[path,saved]);
 const turn=async (id,on)=>{
  setBusy(id);setError('');
  try{setState((await nativeRequest(path,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,on})})).data);onTurned(id,on);}
  catch(e){setError(e.message);}
  finally{setBusy('');}
 };
 return <Section title="Automatic messages to customers" card description="HappyToHelp sends these by itself. Each switch saves at once and stays as you set it.">
  <Feedback error={error}/>
  {state?.started_off&&<p>These started off because of your company’s rule about messages to customers. Turn on the ones you want.</p>}
  {state&&<fieldset className="automatic-messages" disabled={Boolean(busy)} aria-label="Automatic messages to customers">{state.messages.map(({id,on,partly})=>{
   const [label,when]=messages[id],held=state.held&&on&&['request_received','ticket_solved'].includes(id);
   return <Field key={id} name={'automatic-'+id} label={label} type="checkbox" value={on} onChange={(_,value)=>turn(id,value)}
    hint={when+(partly?' On for some channels only; see the templates below.':'')+(held?' On hold below.':'')}/>;
  })}</fieldset>}
  <p className="settings-note">Answers by your AI assistant are set on the <Link to={`/projects/${projectId}/ais`}>AI page</Link>.</p>
 </Section>;
}
