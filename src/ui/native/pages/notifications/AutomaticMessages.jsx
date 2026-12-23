import React,{useEffect,useState} from 'react';
import {Link} from '@tanstack/react-router';
import {nativeRequest} from '../../transport';
import {Field,Section,Feedback} from '../forms';
import {StillByThemselves,automaticMessagesPath,jsonPut,messages} from './StillByThemselves';

/** Every message HappyToHelp sends a customer without a person or agent sending it, each with one lasting switch. */
export default function AutomaticMessages({projectId,saved,onTurned}){
 const path=automaticMessagesPath(projectId);
 const [state,setState]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState('');
 useEffect(()=>{
  let active=true;
  nativeRequest(path).then(result=>{if(active)setState(result.data);}).catch(e=>{if(active)setError(e.message);});
  return ()=>{active=false;};
 },[path,saved]);
 const turn=async (id,on)=>{
  setBusy(id);setError('');
  try{setState((await nativeRequest(path,jsonPut({id,on}))).data);onTurned(id,on);}
  catch(e){setError(e.message);}
  finally{setBusy('');}
 };
 return <Section title="Automatic messages to customers" card description="HappyToHelp sends these by itself. Each switch saves at once and stays as you set it.">
  <Feedback error={error}/>
  {state?.started_off&&<p>{state.started_by_rule?'These started off because of your company’s rule about messages to customers.':'This workspace started with these off.'} Turn on the ones you want.</p>}
  {state?.turned_off_by_rule&&<p data-testid="turned-off-by-rule">Turned off by an update on {new Date(state.turned_off_by_rule.at).toLocaleDateString()}: {state.turned_off_by_rule.messages.map(id=>messages[id][0]).join(', ')}. Your company’s rule asks before messages to customers, and {state.turned_off_by_rule.messages.length>1?'these':'this'} went out without asking. To have {state.turned_off_by_rule.messages.length>1?'one':'it'} back, turn on its switch here. It then stays on.</p>}
  {state&&<StillByThemselves projectId={projectId} state={state} onAnswered={(next,off)=>{setState(next);off.forEach(id=>onTurned(id,false));}}/>}
  {state&&<fieldset className="automatic-messages" disabled={Boolean(busy)} aria-label="Automatic messages to customers">{state.messages.map(({id,on,partly})=>{
   const [label,when]=messages[id],held=on&&state.held.includes(id);
   return <Field key={id} name={'automatic-'+id} label={label} type="checkbox" value={on} onChange={(_,value)=>turn(id,value)}
    hint={when+(partly?' On for some channels only; see the templates below.':'')+(held?' On hold below.':'')}/>;
  })}</fieldset>}
  <p className="settings-note">Answers by your AI assistant are set on the <Link to={`/projects/${projectId}/ais`}>AI page</Link>.</p>
 </Section>;
}
