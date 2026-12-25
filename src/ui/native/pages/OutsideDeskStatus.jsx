import React,{useState} from 'react';
import {Field,Section} from './forms';
import CopyCommand from '../setup-help/CopyCommand';

export const when=value=>new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const lookWords={
 desk_unreachable:desk=>`${desk} did not answer at the last look. HappyToHelp tries again by itself.`,
 desk_busy:desk=>`${desk} asked HappyToHelp to wait. It tries again by itself.`,
 desk_refused:desk=>`${desk} refused the last look. Check that the person who connected may see the tickets there.`,
 desk_reconnect:desk=>`${desk} did not accept the key at the last look. If this stays, disconnect and connect again.`,
};

/** A connection that works: the last look, whose name is on the answers, and the address that announces new messages. */
export default function OutsideDeskStatus({desk,busy,looking,act,onLook,onChanged}){
 return <>
  <Section title={`${desk.desk} is connected`}>
   <p>Account: <b>{desk.account}.{desk.vendor}.com</b></p>
   <p>{desk.looked_at?<>Last look: {when(desk.looked_at)}</>:'HappyToHelp has not looked at your tickets yet.'}</p>
   {desk.paused&&<p role="alert">Your agents are paused. HappyToHelp does not look at {desk.desk} and sends nothing until you resume them.</p>}
   {desk.look_error&&<p role="alert">{(lookWords[desk.look_error]||(name=>`The last look at ${name} failed.`))(desk.desk)}</p>}
   <div className="move-in-actions"><button type="button" className="btn btn-white" disabled={busy||looking} onClick={onLook}>Look now</button>{looking&&<span role="status">Looking for open tickets…</span>}</div>
   <AnswersAs desk={desk} busy={busy} act={act} onChanged={onChanged}/>
  </Section>
  <WakeAtOnce desk={desk} busy={busy} act={act} onChanged={onChanged}/>
 </>;
}

function AnswersAs({desk,busy,act,onChanged}){
 const [people,setPeople]=useState(null),[chosen,setChosen]=useState('');
 const choose=async()=>{const found=await act('/people','GET');if(found){setPeople(found);setChosen(found.people.some(({id})=>id===desk.answers_as?.id)?desk.answers_as.id:found.people[0].id)}};
 const save=async event=>{event.preventDefault();if(await act('/name','PUT',{id:chosen})){await onChanged();setPeople(null)}};
 if(!desk.may_answer)return <p>Private notes stand in the name of whoever connected {desk.desk}. No agent may answer a customer there.</p>;
 if(!people)return <p>{desk.answers_as?<>If an answer goes to a customer, it goes out in the name of <b>{desk.answers_as.name}</b>. Private notes come from whoever connected.</>:'No name is chosen for the answers yet.'} <button type="button" className="btn btn-link" disabled={busy} onClick={choose}>{desk.answers_as?'Change the name':'Choose a name'}</button></p>;
 return <form onSubmit={save}>
  {people.alone&&<p>{desk.desk} does not list your team for the person who connected, so only their own name can be chosen.{desk.vendor==='freshdesk'?' Freshdesk lists it only for an administrator’s key.':''}</p>}
  <Field name="outside-name" label="Answers go out in the name of" hint={`Customers see this person from your ${desk.desk}.`} value={chosen} options={people.people.map(({id,name})=>({value:id,label:name}))} onChange={(_,value)=>setChosen(value)}/>
  <div className="move-in-actions"><button type="submit" className="btn btn-primary" disabled={busy||!chosen}>Save the name</button><button type="button" className="btn btn-white" disabled={busy} onClick={()=>setPeople(null)}>Cancel</button></div>
 </form>;
}

/** The address is a secret and the server keeps only its hash, so it can be shown only right after it is made. */
function WakeAtOnce({desk,busy,act,onChanged}){
 const [address,setAddress]=useState('');
 const make=async()=>{const made=await act('/hook','POST');if(made){setAddress(made.address);await onChanged()}};
 return <Section title="Wake at once (optional)">
  <p>HappyToHelp looks for new messages every minute. With a webhook, {desk.desk} tells it when something happens. Then it looks within seconds.</p>
  {desk.hook_seen_at?<p role="status">The webhook works. {desk.desk} last used it on {when(desk.hook_seen_at)}.</p>:address&&<p role="status">{desk.desk} has not used this address yet.</p>}
  {address?<div className="sh-steps">
   <p><b>Copy this address now.</b> It is shown only once. Keep it private.</p>
   <CopyCommand text={address} label="Copy address"/>
   {desk.vendor==='zendesk'?<ZendeskHook/>:<FreshdeskHook/>}
   <button type="button" className="btn btn-white" disabled={busy} onClick={onChanged}>Check whether it works</button>
  </div>:<>
   <button type="button" className="btn btn-white" disabled={busy} onClick={make}>{desk.hook_seen_at?'Make a new address':'Make the address'}</button>
   <p className="settings-note">If you made an address before, a new one ends it.</p>
  </>}
 </Section>;
}

function ZendeskHook(){
 return <><p><b>Add it in Zendesk</b></p><ol>
  <li>In Zendesk Admin Center, open <b>Apps and integrations → Webhooks</b> and choose <b>Create webhook</b>.</li>
  <li>Choose <b>Zendesk events</b>. Select <b>Ticket comment added</b> and <b>Ticket created</b>.</li>
  <li>Paste the address as the endpoint URL.</li>
  <li>Choose the request method <b>POST</b>, the format <b>JSON</b> and no authentication. Then create the webhook.</li>
 </ol></>;
}
function FreshdeskHook(){
 return <><p><b>Add it in Freshdesk</b></p><ol>
  <li>In Freshdesk, open <b>Admin → Automations</b> and make a rule under <b>Ticket updates</b> that runs when a reply is sent.</li>
  <li>As the action, choose <b>Trigger webhook</b>. Choose <b>POST</b> and paste the address as the URL.</li>
  <li>Choose <b>JSON</b> and <b>Advanced</b>, and paste this as the content:<CopyCommand text={'{"ticket_id": {{ticket.id}}}'}/></li>
  <li>Make a second rule with the same action under <b>Ticket creation</b>, so that new tickets are told too.</li>
 </ol></>;
}
