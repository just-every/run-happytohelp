import React,{useEffect,useRef,useState} from 'react';
import {nativeRequest} from '../transport';
import {Feedback,Section} from './forms';
import {when} from './OutsideDeskStatus';
import './outside-desk-follow-up.css';

const labels={new:'New',open:'Open',pending:'Pending',hold:'On hold',custom:'Custom',unknown:'Unknown'};
const roles={customer:'Customer',company:'Company',unknown:'Unknown sender'};
const evidence={seen:'Public reply seen',none_seen:'No public reply seen',unknown:'Reply unclear'};
const moment=at=>new Date(at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'long'});

function Ticket({ticket,desk}){
 const {messages,number,subject,provider_status,status_code,public_reply,unanswered_since}=ticket;
 const request=messages.find(m=>m.from==='customer'&&m.id===ticket.request_resolution?.customer_message_id);
 const latest=messages.at(-1);
 return <details className="follow-ticket">
  <summary>
   <b>#{number} · {subject||'Untitled ticket'}</b>
   <span className="follow-facts">
    <span className="follow-status">{labels[provider_status]||provider_status}{provider_status==='custom'&&` (${status_code})`}</span>
    {evidence[public_reply]}{unanswered_since&&` since ${when(unanswered_since)}`} · Resolution unverified
   </span>
   {!request&&<span className="follow-preview">Check the full ticket in {desk} for the latest request.</span>}
   {messages.filter(m=>m===request||m===latest).map(m=><span key={m.id} className="follow-preview">{roles[m.from]} · {m.text||'No text available'}{m.text_cut&&'…'}</span>)}
  </summary>
  <p className="settings-note">{ticket.updated_at?`Ticket updated ${moment(ticket.updated_at)}. `:'Update time unknown. '}Status change time unknown.</p>
  {ticket.older_messages&&<p className="settings-note">Earlier messages are missing. Check the full ticket in {desk}.</p>}
  <ol aria-label={`Public messages on ticket ${number}`}>
   {messages.map((m,i)=><li key={i}>
    <b>{roles[m.from]}</b>{m.author&&` · ${m.author}`}{m.author_id&&` · account ${m.author_id}`}
    <span className="follow-time">{m.at?<time dateTime={new Date(m.at).toISOString()}>{moment(m.at)}</time>:'Time unknown'} · message {m.id}</span>
    <p>{m.text||'No text available'}{m.text_cut&&<b>… (shortened)</b>}</p>
   </li>)}
  </ol>
  <a className="btn btn-link" href={ticket.url} rel="noreferrer">Open #{number} in {desk}</a>
 </details>;
}

/** Explicit reads only. Keep the current page in memory and discard it on
 * a change of workspace, connection or saved look. */
export default function OutsideDeskFollowUp({desk,base,disabled}){
 const [scope,setScope]=useState('recent'),[page,setPage]=useState(null),[back,setBack]=useState([]);
 const [loading,setLoading]=useState(false),[error,setError]=useState('');
 const request=useRef(null),results=useRef(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 const clear=()=>{setError('');setPage(null);setBack([])};
 const check=async(offset=0,prior=[])=>{
  const controller=new AbortController();
  request.current=controller;
  setLoading(true);setError('');setPage(null);
  try{
   const view=await nativeRequest(`${base}/follow-up?scope=${scope}&offset=${offset}`,{signal:controller.signal});
   if(view.account!==desk.account||view.desk!==desk.desk)throw new Error('The connection changed. Reload this page.');
   setPage(view);setBack(prior);
  }catch(cause){if(!controller.signal.aborted)setError(cause.message)}
  finally{
   if(!controller.signal.aborted){
    setLoading(false);
    results.current?.focus({preventScroll:true});
    if(page&&results.current?.getBoundingClientRect().top<80)results.current.scrollIntoView({block:'start'});
   }
  }
 };
 const blocked=disabled||loading;
 return <Section title="Check for follow-up">
  <p>A receipt can leave a promise open. Pending can hide a request that never got a public reply. Read the latest public messages without changing the ticket.</p>
  <div className="move-in-actions follow-actions">
   <select className="form-select" disabled={blocked} aria-label="Tickets to check" value={scope} onChange={event=>{clear();setScope(event.target.value)}}>
    <option value="recent">Recently updated</option>
    <option value="open">{desk.vendor==='zendesk'?'New and Open':'Open'}</option>
    <option value="pending">Pending</option>
    {desk.vendor==='zendesk'&&<option value="hold">On hold</option>}
   </select>
   <button type="button" className="btn btn-white" disabled={blocked} onClick={()=>check()}>{page?'Check again':'Check tickets'}</button>
   {page&&<button type="button" className="btn btn-link" onClick={clear}>Hide tickets</button>}
  </div>
  <div ref={results} className="follow-results" tabIndex={-1}>
   <Feedback error={error}/>
   {loading&&<p role="status">Checking public messages in {desk.desk}…</p>}
   {page&&<>
    <p role="status"><b>{page.tickets.length? `${page.tickets.length} shown`:'No tickets to show on this page'}</b> · {desk.account}.{desk.vendor}.com · Checked {when(page.checked_at)}</p>
    <p className="settings-note">{page.since&&`Changes since ${when(page.since)}. `}{page.search_total!==null&&`${page.search_total} indexed for this search. `}{page.coverage}</p>
    {page.too_long.length>0&&<p>Too long to read here. Check {page.too_long.map(n=>'#'+n).join(', ')} in {desk.desk}.</p>}
    {page.tickets.map(ticket=><Ticket key={ticket.number} ticket={ticket} desk={desk.desk}/>)}
    {(back.length>0||page.next_offset!==null)&&<div className="move-in-actions">
     {back.length>0&&<button type="button" disabled={blocked} className="btn btn-white" onClick={()=>check(back.at(-1),back.slice(0,-1))}>Previous tickets</button>}
     {page.next_offset!==null&&<button type="button" disabled={blocked} className="btn btn-white" onClick={()=>check(page.next_offset,[...back,page.offset])}>Next tickets</button>}
    </div>}
    {page.tickets.length>0&&<p className="settings-note">Up to six public messages per ticket. One account can serve people and scripts. Check the full thread, the sender’s records and any deadline with the person responsible.</p>}
   </>}
  </div>
 </Section>;
}
