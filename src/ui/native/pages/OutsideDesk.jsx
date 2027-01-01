import React,{useEffect,useState} from 'react';
import {Link} from '@tanstack/react-router';
import {nativeRequest} from '../transport';
import {Feedback,Section} from './forms';
import {useConfirmation} from './ConfirmDialog';
import OutsideDeskConnect from './OutsideDeskConnect';
import OutsideDeskStatus from './OutsideDeskStatus';
import OutsideDeskFollowUp from './OutsideDeskFollowUp';
import FreshdeskReviewer from './FreshdeskReviewer';
import OutsideDeskReport,{WaitingNow} from './OutsideDeskReport';
import OutsideDeskRules from './OutsideDeskRules';
import './move-in.css';
import '../setup-help/setup-help.css';

const returned={connected:'Zendesk is connected.',denied:'Zendesk was not connected, because the sign-in was cancelled. Choose Connect to try again.',expired:'The Zendesk sign-in took too long. Choose Connect again.',failed:'Zendesk did not accept the connection. Check the account name, the Identifier and that the client is of kind Public. Then choose Connect again.'};
/** What became of the key in the other desk, and what is left for the owner to do there. */
const keyWords=(desk,key)=>key==='revoked'?`${desk} no longer accepts the key.`
 :key==='by_hand'?'Your API key still works in Freshdesk. To end it, open your Freshdesk profile settings and reset the API key. Anything else that uses the same key then needs the new one.'
 :`${key==='refused'?`${desk} did not take the key back.`:`${desk} did not answer, so the key was not taken back there.`} Delete it yourself: in Zendesk Admin Center, open Apps and integrations → APIs → OAuth clients and delete the client you made for HappyToHelp.`;

/** The company keeps its help desk, and its agent answers the open tickets there. */
export default function OutsideDesk({projectId}){return <OutsideDeskWorkspace key={projectId} projectId={projectId}/>;}
function OutsideDeskWorkspace({projectId}){
 const base=`/api/outside-desk/projects/${encodeURIComponent(projectId)}`,{ask,dialog}=useConfirmation();
 const [desk,setDesk]=useState(null),[denied,setDenied]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[looking,setLooking]=useState(false);
 const [arrived,setArrived]=useState(()=>new URLSearchParams(window.location.search).get('zendesk'));
 const load=()=>nativeRequest(base).then(found=>{setDesk(found);return found}).catch(e=>{if(e.status===403)setDenied(true);else setError(e.message);return null});
 // The first look starts by itself right after connecting.
 const open=async()=>{setError('');const found=await load();if(found?.connected&&found.state==='connected'&&!found.looked_at&&!found.look_error)setLooking(true)};
 useEffect(()=>{open()},[base]);
 // The look runs in the background. Ask for about half a minute whether it is done.
 useEffect(()=>{
  if(!looking)return;
  const {looked_at:before,look_error:problem}=desk;let timer,ended=false,left=15;
  const check=async()=>{
   const found=await load();
   if(ended)return;
   if(found&&(found.looked_at!==before||found.look_error!==problem))return setLooking(false);
   if(--left)timer=setTimeout(check,2000);
   else{setLooking(false);setNotice('There is no new look yet. Come back in a few minutes. While your agents are paused, HappyToHelp does not look.')}
  };
  timer=setTimeout(check,2000);
  return()=>{ended=true;clearTimeout(timer)};
 },[looking]);
 /** Returns undefined when the request was refused; the reason is then shown at the top. */
 const act=async(path,method,body)=>{
  setBusy(true);setError('');setNotice('');setArrived(null);
  try{return await nativeRequest(base+path,{method,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})}
  // The desk may just have refused the key. Then the page has to offer Connect again.
  catch(e){setError(e.message);if(e.status===409)await load()}
  finally{setBusy(false)}
 };
 const look=async()=>{if(await act('/look','POST'))setLooking(true)};
 const disconnect=()=>ask({title:`Disconnect ${desk.desk}?`,confirmLabel:'Disconnect',busyLabel:'Disconnecting…',
  body:<><p>Your agent stops answering in {desk.desk}. HappyToHelp deletes the key and everything it kept here: drafts, answers, counts and your rules.</p><p>The owner’s yes to send answers in {desk.desk} without asking ends too, and answers that still wait for a yes there are closed. After a desk is connected again, the first answer waits for a new yes. A yes to replies on tickets kept in HappyToHelp is not affected.</p><p>Nothing in {desk.desk} is deleted. Notes and answers that are already there stay.</p></>,
  run:async()=>{
   const {key}=await nativeRequest(base,{method:'DELETE'}),name=desk.desk;
   setArrived(null);setLooking(false);setError('');
   setNotice(`${name} is disconnected. Everything kept here was deleted, and no yes to send answers there is left. ${keyWords(name,key)} If you made a webhook for HappyToHelp in ${name}, delete it there too.`);
   if(!await load())setDesk(null);
  }});
 if(denied)return <div className="move-in-page"><p role="alert">Only a workspace owner or admin can connect your help desk.</p></div>;
 const works=desk?.connected&&desk.state==='connected',greeting=desk&&(arrived==='connected')===Boolean(works)?returned[arrived]:'';
 const news=<><Feedback error={error}/>{(notice||greeting)&&<p role="status">{notice||greeting}</p>}</>;
 if(!desk)return <div className="move-in-page">{news}{error?<button type="button" className="btn btn-white" onClick={open}>Try again</button>:<p role="status">Checking your help desk…</p>}</div>;
 const connect=<OutsideDeskConnect desk={desk} busy={busy} act={act} onConnected={open}/>;
 return <div className="move-in-page" data-outside-desk={desk.connected?desk.state:'none'}>
  <p>Keep Zendesk or Freshdesk. Your agent works on the open tickets there through HappyToHelp.</p>
  {news}
  {!desk.connected?<>{connect}<p className="settings-note">Do you want to leave your old help desk? <Link to={`/projects/${encodeURIComponent(projectId)}/move-in`}>Move in</Link> brings your history here.</p></>:<>
   <WaitingNow desk={desk}/>
   {works&&!desk.paused&&<OutsideDeskFollowUp key={[desk.account,desk.report.connected_at,desk.looked_at].join()} desk={desk} base={base} disabled={busy||looking}/>}
   <p className="settings-note">Without a Run Edit Run Business, <a href="/agents/keys">make a key for your agent</a>.
    {' '}Choose <b>Look only</b> to read tickets{desk.vendor==='freshdesk'&&<> and <a href="/docs/keep-your-desk#try-one-freshdesk-reply-in-chat">try one reply in chat</a></>} without leaving a note. Even a read can put customer details and private staff notes in the model’s input and chat history.
    {' '}<b>Look and work</b> also lets it post private notes. Neither of these two can send a customer reply.
    {' '}<b>Look, work and ask</b> can. With <b>Ask first</b> on <a href="/agents">Agents</a>, each reply waits for your yes.</p>
   {works?<OutsideDeskStatus desk={desk} busy={busy} looking={looking} act={act} onLook={look} onChanged={load}/>:connect}
   {desk.reviewer&&<FreshdeskReviewer key={[desk.reviewer.version,desk.state,desk.paused].join()} desk={desk} busy={busy} act={act} onChanged={load}/>}
   <OutsideDeskReport desk={desk}/>
   <OutsideDeskRules rules={desk.rules} busy={busy} act={act} ask={ask} base={base} onChanged={load}/>
   <Section title="Disconnect"><p>This ends the access to {desk.desk} and the owner’s yes to answers there. It deletes the key and everything HappyToHelp kept of it.</p><button type="button" className="btn btn-outline-danger" disabled={busy} onClick={disconnect}>Disconnect {desk.desk}</button></Section>
  </>}
  {dialog}
 </div>;
}
