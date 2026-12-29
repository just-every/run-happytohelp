import React from 'react';
import {Link} from '@tanstack/react-router';

const numbers=tickets=>tickets.slice(0,10).map(t=>'#'+t.sourceId).join(', ')+(tickets.length>10?` and ${tickets.length-10} more`:'');

const when=at=>new Date(at).toLocaleString(undefined,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short'});
/** Where the file ends. A review from before 0.4.160 did not note it. */
const FileEnd=({at})=><p>{at?<><b>Newest message in this file: <time dateTime={new Date(at).toISOString()}>{when(at)}</time>.</b> Later tickets and replies are not in it.</>:'This older review does not say where its file ends. Choose Review again to see the time of its newest message.'}</p>;

/** The saved review describes the file. The ticket check describes only what
 * the reviewer can find now. Neither is a comparison of the current text. */
export function ZendeskRecovery({projectId,run,busy,onOpen,onReview}){
 const ready=run.state==='ready',tickets=run.ticketCheck?.tickets||[];
 const refused=tickets.filter(t=>t.refused),missing=tickets.filter(t=>!t.conversationId),visible=tickets.filter(t=>t.conversationId);
 const held=new Map();
 for(const ticket of tickets){
  if(!ticket.importId||ticket.importId===run.id)continue;
  const prior=held.get(ticket.importId);
  if(!prior||ticket.refused&&!prior.refused)held.set(ticket.importId,ticket);
 }
 const latest=run.latestReviewId,newer=latest&&latest!==run.id;
 if(!run.reviewNumber||(!run.ticketCheck&&!['ready','completed','undone'].includes(run.state)))return null;
 return <>
  {run.reviewNumber>1&&<p><b>Review {run.reviewNumber}</b> of the same file. {ready&&'Check this new plan before approving. Earlier approvals do not carry over.'}</p>}
  {refused.length>0&&<div role="alert" className="move-in-warning">
   <b>{ready?'Approval will skip':'This review excluded'} {numbers(refused)}.</b> This applies to the whole ticket, including new public replies and private notes. A team note can explain a correction privately. It cannot change an earlier public reply.
   {ready&&<p>Check Needs fixing before approving. To start over, keep the complete source file, discard this unapproved review and upload again after resolving the conflict. If a saved import opens, choose Review again.</p>}
  </div>}
  {!ready&&tickets.length>0&&<section aria-label="Current Zendesk tickets">
   <h3>Inbox check</h3>
   <p>{visible.length} of {tickets.length} Zendesk ticket numbers found when this review opened. Reload to check again. Finding a number does not verify the text. Check public replies and private notes separately in the Inbox or a fresh workspace JSON export from Reports. Saved downloads do not change.</p>
   <FileEnd at={run.plan?.newestMessageAt}/>
   {missing.length>0&&<p className="move-in-warning" role="alert"><b>Unavailable in your Inbox · {numbers(missing)}</b><br/>An undo or a change in access can make a ticket unavailable. The saved review does not restore it.</p>}
   {visible.length>0&&<div className="move-in-actions">
    {visible.slice(0,10).map(t=><Link key={t.sourceId} to={`/projects/${projectId}/conversations`} search={{q:'#'+t.sourceId}}>Check #{t.sourceId} in Inbox</Link>)}
    {visible.length>10&&<span>Search the Inbox by number for the other {visible.length-10} tickets.</span>}
   </div>}
  </section>}
  {held.size>0&&<p>Some tickets here belong to other imports. Undoing those imports can remove these tickets too. Check what else would be removed. {Array.from(held).slice(0,5).map(([id,t])=><button key={id} className="btn btn-link" disabled={busy} onClick={()=>onOpen(id)}>Inspect import for #{t.sourceId}</button>)}{held.size>5&&` and ${held.size-5} more imports`}</p>}
  {newer?<p>This is an older review. <button className="btn btn-white" disabled={busy} onClick={()=>onOpen(latest)}>Open latest review</button></p>:latest&&<div className="move-in-recovery">
   <h3>Review the same file again</h3>
   {run.state==='undone'&&<p><b>This is the file you undid.</b> For a correction, open the corrected upload or upload that file again, even if it has the same name.</p>}
   <p>Review again checks this exact saved file against the workspace. Make sure it contains every ticket and correction you need. Nothing returns until you approve the new review.</p>
   <div className="move-in-actions"><button className="btn btn-white" disabled={busy} onClick={onReview}>Review again</button><a href="/docs/moving-in#recover-a-corrected-zendesk-upload">How to recover a corrected upload</a></div>
  </div>}
 </>;
}

export function UndoImport({run,busy,onUndo}){
 const scope=run.undoScope;
 if(!scope)return null;
 const owned=(run.ticketCheck?.tickets||[]).filter(t=>t.importId===run.id);
 return <div className="move-in-warning">
  <div id="move-in-undo-scope">
   <b>Before you undo {run.filename}</b>
   {scope.changes>0&&<p>Do not undo live work to correct one ticket. This reverses the whole import and can remove unrelated conversations, including their replies and private notes, even if a later file also listed them.</p>}
   <p>{scope.changes} recorded {scope.changes===1?'change':'changes'}, including {scope.conversations} {scope.conversations===1?'conversation':'conversations'}{owned.length>0&&` (${numbers(owned)})`}. {scope.changes===0?'This import made no changes to reverse. Undo cannot release records held by another import.':'Keep a complete source file and save a fresh workspace export first. Later edits or references can stop undo partway. Nothing is reimported automatically.'}</p>
  </div>
  <button className="btn btn-outline-danger" aria-describedby="move-in-undo-scope" disabled={busy} onClick={onUndo}>Undo whole import</button>
 </div>;
}
