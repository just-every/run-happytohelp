import React,{useState} from 'react';
import {Field,Section} from './forms';

const path='/freshdesk/reviewer';
export default function FreshdeskReviewer({desk,busy,act,onChanged}){
 const {current,lost,version}=desk.reviewer;
 const [list,setList]=useState(null),[choice,setChoice]=useState(''),[confirmed,setConfirmed]=useState(false),[problem,setProblem]=useState('');
 const selected=list?.people?.find(person=>person.choice===choice);
 const canChoose=!desk.paused&&desk.state==='connected';
 const close=()=>{setList(null);setChoice('');setConfirmed(false);setProblem('')};
 const choose=async()=>{
  close();
  const found=await act(path,'POST');
  if(!found)return setProblem('Could not check the Freshdesk team. Check the connection and try again.');
  if(found.version!==version){await onChanged();return}
  setList(found);
 };
 const save=async next=>{
  const result=await act(path,'PUT',{version,choice:next,...(next?{allow_email:confirmed}:{})});
  close();
  if(!result)setProblem('Could not confirm the change. Check the current setting before trying again.');
  await onChanged();
 };
 return <Section title="Notify a colleague in Freshdesk">
  <p role="status">{current?<><b>On for <bdi>{current.name}</bdi></b> (agent #{current.id}).</>:lost?<><b>Off.</b> Freshdesk could no longer confirm the same colleague and access. Check recent notes and choose again.</>:<b>Off.</b>} Ask Freshdesk to notify one colleague when any <b>Look and work</b> key leaves a new private draft or question for a waiting customer.</p>
  <p>Freshdesk may email the whole note and customer details. Check forwarding, phone previews, templates, watchers and automations. Delivery and phone alerts are not guaranteed.</p>
  {desk.paused&&<p>Agents are paused. Resume them before choosing a colleague.</p>}
  {!list&&(canChoose||current)&&<div className="move-in-actions">
   {canChoose&&<button type="button" className="btn btn-white" disabled={busy} onClick={choose}>{current?'Change colleague':'Choose a colleague'}</button>}
   {current&&<button type="button" className="btn btn-outline-danger" disabled={busy} onClick={()=>save(null)}>Turn off notifications</button>}
  </div>}
  {list&&canChoose&&<form onSubmit={event=>{event.preventDefault();if(selected&&confirmed)save(choice)}}>
   {list.people?.length?<><Field name="desk-reviewer" label="Freshdesk colleague" value={choice} required
    options={[{value:'',label:'Select one person'},...list.people.map(person=>({value:person.choice,label:person.name+' (#'+person.id+')'}))]}
    hint="Only other verified, active, full-time support agents with all-ticket access appear here."
    onChange={(_,value)=>{setChoice(value);setConfirmed(false)}}/>
    {selected&&<><p style={{overflowWrap:'anywhere'}}>Ask <b>{desk.account}.freshdesk.com</b> to notify <bdi>{selected.name}</bdi> (agent #{selected.id}) at <b><bdi>{selected.email}</bdi></b>.</p>
     <Field name="allow-review-email" type="checkbox" label="I confirm only this colleague uses that mailbox. Our firm allows them to receive the full private notes and customer details by email." value={confirmed} onChange={(_,value)=>setConfirmed(value)}/></>}
   </>:<p role="status">{list.people?'No eligible colleague found. Check the person’s existing access in Freshdesk.':'This connection cannot list eligible staff. Freshdesk requires an administrator’s key. Keep your current permissions and check notes in Freshdesk.'}</p>}
   <div className="move-in-actions">
    {list.people?.length>0&&<button type="submit" className="btn btn-primary" disabled={busy||!selected||!confirmed}>{current?'Save colleague':'Turn on notifications'}</button>}
    <button type="button" className="btn btn-white" disabled={busy} onClick={close}>Cancel</button>
   </div>
  </form>}
  {problem&&<p role="alert">{problem}</p>}
  <p className="settings-note">A person still sends the reply. Your desktop setting is separate. <a href="/docs/keep-your-desk#ask-freshdesk-to-notify-a-colleague">Check access, privacy and limits</a></p>
 </Section>;
}
