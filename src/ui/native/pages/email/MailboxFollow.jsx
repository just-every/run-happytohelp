import React, {useState} from 'react';
import {Link} from '@tanstack/react-router';
import {jsonBody,readableDate} from './mail-api';

/** A mailbox that people still answer from: what is read, how it went, and how to end it. */
export default function MailboxFollow({mailbox,projectId,act,busy,onReconnect,onDisconnect,onLive}) {
 const [result,setResult]=useState(null),gmail=mailbox.provider==='gmail',microsoft=mailbox.provider==='microsoft',connected=mailbox.status==='connected',{sent,shared,left_out:leftOut=0,reading,answered}=mailbox.cursor||{};
 const read=async()=>{const response=await act(`/${encodeURIComponent(mailbox.id)}/poll`,jsonBody('POST',{}),'');if(response)setResult(response.state);};
 return <div className="email-mailbox-detail">
  <h3>Read only</h3>
  <p>You keep answering in this mailbox. HappyToHelp reads its Inbox{gmail||microsoft?' and your answers there':` and ${sent||'sent mail'}`} every five minutes and shows who still waits. It sends nothing, and it changes nothing in the mailbox: no reply, no read mark, no label.</p>
  <dl className="email-facts"><div><dt>Last read</dt><dd>{readableDate(mailbox.last_sync_at)}</dd></div><div><dt>Connection</dt><dd>{connected?reading?'Still reading':'Up to date':mailbox.status?.replaceAll('_',' ')}</dd></div>{leftOut>0&&<div><dt>Newsletters and notices left out</dt><dd>{leftOut}</dd></div>}</dl>
  {shared&&<p className="settings-note">This is a shared mailbox. An answer counts once a copy lies in the shared mailbox’s own Sent Items. Microsoft keeps it with the person who wrote it unless your administrator turns that copy on: <a href="/docs/moving-in#a-shared-mailbox">how to turn it on</a>.</p>}
  {connected&&mailbox.error_code&&<p role="alert" className="alert alert-danger">The mailbox could not be read at the last try. HappyToHelp tries again every five minutes.</p>}
  {mailbox.status==='reconnect_required'&&<p role="alert" className="alert alert-danger">The mailbox no longer accepts the sign-in. Connect it again to go on.</p>}
  {result&&<p role="status">{result==='up_to_date'?'Read to the end. ':'Messages are on their way in. '}<Link to={`/projects/${projectId}/conversations`}>Open conversations</Link></p>}
  <h4>Mail you have already answered</h4>
  {answered?<p>HappyToHelp also reads what you answered in the last 30 days, and every answer from now on. Your agent looks there how you answered the same question before. These conversations come in as solved.</p>
   :<p>HappyToHelp now reads only the words of mail that still waits, so your agent does not know how you answered the same question last week. It can also bring in what you answered in the last 30 days, and every answer from now on. Those customers’ words are then stored here too, as solved conversations.</p>}
  <div className="email-actions"><button type="button" className="btn btn-white" disabled={busy||!connected} onClick={()=>act(`/${encodeURIComponent(mailbox.id)}/answered`,jsonBody('POST',{on:!answered}),answered?'No more answered mail comes in. What is here stays.':'Answered mail comes in over the next minutes.')}>{answered?'Stop bringing in answered mail':'Bring in answered mail too'}</button></div>
  <div className="email-actions"><button type="button" className="btn btn-primary" disabled={busy||!connected} onClick={read}>{busy?'Reading…':'Read now'}</button><button type="button" className="btn btn-white" disabled={busy} onClick={()=>onReconnect(mailbox)}>Connect again</button><button type="button" className="btn btn-outline-danger" disabled={busy} onClick={()=>onDisconnect(mailbox)}>Disconnect mailbox</button></div>
  <p className="settings-note">{gmail?'To end it for good, disconnect it here and remove HappyToHelp under Third-party apps in your Google Account.':microsoft?'To end it for good, disconnect it here. Your Microsoft 365 administrator can then delete the app under Enterprise applications in Microsoft Entra.':'To end it for good, disconnect it here and delete the app password at your mail provider.'}</p>
  {!shared&&<details className="email-editor"><summary>Answer customers here instead</summary><p>When you want to answer in HappyToHelp, turn on live mail. New and existing Inbox messages then arrive as tickets and may start your enabled replies, AI and workflows.</p><button type="button" className="btn btn-white" disabled={busy} onClick={()=>onLive(mailbox)}>Turn on live mail</button></details>}
 </div>;
}
