import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Link} from '@tanstack/react-router';
import {Section} from '../forms';
import {useConfirmation} from '../ConfirmDialog';
import MailboxEditor from './MailboxEditor';
import MailboxHistory from './MailboxHistory';
import MailboxDetails from './MailboxDetails';
import MailboxFollow from './MailboxFollow';
import {connectedWords} from './mailbox-words';
import {jsonBody,mailboxPath,readMail} from './mail-api';
import './email.css';

export default function Mailboxes({projectId,role}) {
 // Coming back from Google or Microsoft: the mailbox that was connected, or that nothing was.
 const [returned]=useState(()=>new URLSearchParams(window.location.search).get('mailbox'));
 const [result,setResult]=useState(null),[agents,setAgents]=useState([]),[selected,setSelected]=useState(null),[editor,setEditor]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const {ask,dialog}=useConfirmation(), path=mailboxPath(projectId), allowed=['owner','admin'].includes(role), alive=useRef(true);
 const load=useCallback(async()=>{const response=await readMail(path);if(alive.current)setResult(response);return response;},[path]);
 // Mailboxes stand low on a long page: bring what happened into view.
 const news=useRef(null);useEffect(()=>{if(returned&&notice)news.current?.scrollIntoView({block:'center'});},[returned,notice]);
 useEffect(()=>{alive.current=true;setResult(null);setError('');setNotice(returned==='cancelled'?'Access was not given, so nothing was connected.':returned==='no_access'?'Nothing was connected: the person who signed in at Microsoft cannot open that shared mailbox. Check its address, give that person access in the Microsoft 365 admin center, and try again.':'');setSelected(returned);setEditor(null);if(allowed){load().then(response=>{const box=response.data.find(row=>row.id===returned&&row.status==='connected');if(alive.current&&box)setNotice(connectedWords(box));}).catch(failure=>setError(failure.message));readMail(`/api/management/projects/${encodeURIComponent(projectId)}/agents`).then(response=>{if(alive.current)setAgents(response.data.filter(agent=>agent.id&&!agent.pending));}).catch(failure=>{if(alive.current)setError(failure.message);});}return()=>{alive.current=false;};},[load,allowed,projectId,returned]);
 const act=async(suffix,init,message)=>{
  if(busy)return null;setBusy(true);setError('');setNotice('');
  try{const response=await readMail(path+suffix,init);if(alive.current){setNotice(message);await load();}return response;}
  catch(failure){if(alive.current)setError(failure.message);return null;}finally{if(alive.current)setBusy(false);}
 };
 const reconnect=async mailbox=>{
  if(mailbox.provider==='imap'){setEditor(mailbox);return;}
  const response=await act(`/${encodeURIComponent(mailbox.id)}/reconnect`,jsonBody('POST',{}),mailbox.provider==='forwarding'?'Mailbox reconnected.':'Opening provider authorization…');
  if(response?.url){const target=new URL(response.url,location.origin);if(target.protocol==='https:')location.assign(target.href);else setError('Authorization returned an invalid URL.');}
 };
 const turnOnLive=mailbox=>ask({title:'Turn on live mail?',body:<p>This adds sending and live Inbox receiving. Enabled replies, AI and workflows can act on incoming mail. Your imported history stays private. A technical person may need to configure sending first.</p>,confirmLabel:'Continue to authorization',run:async()=>{if(mailbox.provider==='imap'){setEditor({...mailbox,turnOnLive:true});return;}const result=await readMail(`${path}/${encodeURIComponent(mailbox.id)}/live`,jsonBody('POST',{}));const target=new URL(result.url);if(target.protocol!=='https:')throw new Error('Invalid authorization URL');location.assign(target.href);}});
 const disconnect=mailbox=>ask({title:`Disconnect ${mailbox.address}?`,body:<><p>Mail sync stops. Existing conversations and email history remain. Reconnect this mailbox to resume receiving.</p>{['gmail','microsoft'].includes(mailbox.provider)&&<p>HappyToHelp deletes its own copy of the access. To withdraw the permission too, remove HappyToHelp from the connected apps in that {mailbox.provider==='gmail'?'Google':'Microsoft'} account.</p>}</>,confirmLabel:'Disconnect',busyLabel:'Disconnecting…',run:async()=>{await readMail(`${path}/${encodeURIComponent(mailbox.id)}`,{method:'DELETE'});setNotice('Mailbox disconnected.');await load();}});
 if(!allowed)return null;
 return <Section title="Mailboxes" description="Connect shared support addresses, choose sender names and signatures, and manage receiving history.">
  <div className="email-workspace" aria-busy={busy} onKeyDown={event=>{if(event.key==='Enter'&&event.target.tagName==='INPUT')event.preventDefault();}}>
   {error&&<p role="alert" className="alert alert-danger">{error}</p>}{notice&&<p ref={news} role="status" className="alert alert-info">{notice}</p>}
   <div className="email-actions"><button type="button" className="btn btn-primary" onClick={()=>setEditor('create')} disabled={busy}>Add mailbox</button><button type="button" className="btn btn-white" onClick={()=>setEditor('read')} disabled={busy}>Read a mailbox you still answer from</button><button type="button" className="btn btn-white" disabled={busy} onClick={()=>load().catch(failure=>setError(failure.message))}>Refresh</button><Link to={`/projects/${projectId}/suspended`}>Suspended mail</Link></div>
   {!result&&!error&&<p role="status">Loading mailboxes…</p>}
   {result?.data.length===0&&<div className="settings-empty"><p>No connected mailboxes yet.</p>Forward an address on your domain or connect Google, Microsoft or IMAP. Still answering somewhere else? Have that mailbox read, and nothing is sent from here.</div>}
   {result?.data.map(mailbox=><div className="email-mailbox" key={mailbox.id}>
    <div className="email-mailbox-heading"><button type="button" className="btn btn-link email-mailbox-title" aria-expanded={selected===mailbox.id} onClick={()=>{setSelected(selected===mailbox.id?null:mailbox.id);setEditor(null);}}><strong>{mailbox.display_name||mailbox.address}</strong><span>{mailbox.address}</span></button><span className="h2h-chip h2h-chip--muted">{mailbox.provider==='microsoft'?'Microsoft Graph':mailbox.provider} · {mailbox.mode==='history'?'Import history only':mailbox.mode==='follow'&&mailbox.status==='connected'?'Read only':mailbox.status?.replaceAll('_',' ')}</span></div>
    {selected===mailbox.id&&mailbox.mode==='history'&&<MailboxHistory mailbox={mailbox} projectId={projectId} act={act} busy={busy} onReconnect={reconnect} onDisconnect={disconnect} onLive={turnOnLive}/>}
    {selected===mailbox.id&&mailbox.mode==='follow'&&<MailboxFollow mailbox={mailbox} projectId={projectId} act={act} busy={busy} onReconnect={reconnect} onDisconnect={disconnect} onLive={turnOnLive}/>}
    {selected===mailbox.id&&mailbox.mode==='live'&&<MailboxDetails key={mailbox.id} mailbox={mailbox} projectId={projectId} agents={agents} act={act} busy={busy} onReconnect={reconnect} onDisconnect={disconnect}/>}
   </div>)}
   {editor&&<MailboxEditor key={editor.id||editor} readOnly={editor==='read'} canConfirm={result?.canConfirm!==false} act={act} oauth={result?.oauth} socketHosts={result?.socketHosts} socketPorts={result?.socketPorts} busy={busy} reconnect={typeof editor==='string'?null:editor} onDone={saved=>{setEditor(null);if(saved?.mode==='follow')setSelected(saved.id);}}/>}
   {dialog}
  </div>
 </Section>;
}
