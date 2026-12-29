import React,{useEffect,useRef,useState} from 'react';
import {Link} from '@tanstack/react-router';
import {nativeRequest} from '../transport';
import {Feedback,Section} from './forms';
import './move-in.css';
import LegacyPackage from './legacy-package/LegacyPackage';
import MoveInReview from './MoveInReview';
import MoveInUndoConflict from './MoveInUndoConflict';
import MoveInOwnership from './MoveInOwnership';
import MoveInReport from './MoveInReport';
import {UndoImport,ZendeskRecovery} from './MoveInRecovery';
import MoveInZendesk from './MoveInZendesk';
import {reasonLabel} from './move-in-presentation';
import {vendorGuides} from './MoveInGuide';
import '../setup-help/setup-help.css';
const active=['uploaded','parsing','planning','applying','undoing'];
const label={uploaded:'Preparing export',parsing:'Reading export',planning:'Preparing review',ready:'Ready for review',applying:'Importing',completed:'Complete',undoing:'Undoing import',undone:'Undone',erased:'Source erased',discarding:'Discarding review'};
export default function MoveIn({projectId}){return <MoveInWorkspace key={projectId} projectId={projectId}/>;}
function MoveInWorkspace({projectId}){
 const selectedId=useRef(null);
 const base=`/api/move-in/projects/${projectId}/imports`,[vendor,setVendor]=useState(()=>new URLSearchParams(window.location.search).get('legacy')==='1'?'happytohelp':'zendesk'),[file,setFile]=useState(null),[runs,setRuns]=useState([]),[selected,setSelected]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[repeated,setRepeated]=useState(false),[access,setAccess]=useState('loading');
 const reload=()=>nativeRequest(base).then(r=>{setAccess('ready');setRuns(r.data)}).catch(e=>{setError(e.message);setAccess(e.status===403?'denied':'failed');setSelected(null);setRuns([]);setFile(null)});
 // Keep the specific review on reload, even when several reviews share a filename.
 const remember=id=>{
  const url=new URL(window.location.href);
  if(url.pathname!==`/projects/${projectId}/move-in`)return;
  if(id)url.searchParams.set('import',id);else url.searchParams.delete('import');
  if(url.href!==window.location.href)window.history.replaceState(window.history.state,'',url);
 };
 const showRun=run=>{
  selectedId.current=run.id;setSelected(run);
  if(run.reviewNumber||new URLSearchParams(window.location.search).has('import'))remember(run.id);
  setRuns(old=>old.map(item=>item.id===run.id?{...item,state:run.state,plan:{counts:run.plan?.counts}}:item));
 };
 // A list row is a historical summary. Always fetch the current ticket check
 // and journal scope before offering any action on that review.
 const openRun=(id,refreshList=true)=>{
  selectedId.current=id;setSelected(null);setRepeated(false);setError('');
  nativeRequest(`${base}/${encodeURIComponent(id)}`).then(({data})=>{
   if(selectedId.current!==id)return;
   if(data.vendor!==vendor){setVendor(data.vendor);setFile(null)}
   showRun(data);
   if(refreshList&&!runs.some(item=>item.id===id))reload();
  }).catch(e=>{if(selectedId.current===id)setError(e.message)});
 };
 useEffect(()=>{reload();const id=new URLSearchParams(window.location.search).get('import');if(id)openRun(id,false)},[base]);
 useEffect(()=>{if(!selected||!active.includes(selected.state)||selected.error)return;let cancelled=false;const id=selected.id,timer=setInterval(()=>nativeRequest(`${base}/${id}`).then(r=>{if(!cancelled&&selectedId.current===id)showRun(r.data)}).catch(e=>{if(!cancelled&&selectedId.current===id)setError(e.message)}),1500);return()=>{cancelled=true;clearInterval(timer)}},[base,selected?.id,selected?.state,selected?.error]);
 const upload=async event=>{event.preventDefault();if(!file)return;setBusy(true);setError('');setRepeated(false);try{const result=await nativeRequest(`${base}?vendor=${vendor}`,{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Import-Filename':encodeURIComponent(file.name),'X-Import-Schema':vendor==='intercom'?'2.16':''},body:file});showRun(result.data);setRepeated(result.writes===0);await reload()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const action=async name=>{setBusy(true);setError('');try{const result=await nativeRequest(`${base}/${selected.id}/${name}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fingerprint:selected.plan?.fingerprint})});showRun(result.data);setRepeated(false);if(name==='review-again')await reload()}catch(e){setError(e.message)}finally{setBusy(false)}};
 // Discard removes a never-approved review and its private files; nothing was imported.
 const discard=async()=>{const id=selected.id;setBusy(true);setError('');try{await nativeRequest(`${base}/${id}/discard`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});selectedId.current=null;remember(null);setSelected(null);setRuns(old=>old.filter(item=>item.id!==id));setRepeated(false)}catch(e){setError(e.message)}finally{setBusy(false)}};
 const undoing=selected?.state==='undoing',undone=selected?.state==='undone',reversing=undoing||undone,progress=selected?.report;
 const plan=selected?.plan,decisions=plan?.decisions||[],importable=decisions.some(d=>d.targets.length);
 const tickets=selected?.ticketCheck?.tickets||[];
 const available=new Set(tickets.map(t=>t.conversationId).filter(Boolean));
 const links=decisions.flatMap(d=>d.targets).filter(t=>!tickets.length||t.kind!=='conversation'||available.has(t.id));
 // The state is about the import. The heading must not call a file complete while its tickets are not all here.
 const found=tickets.filter(t=>t.conversationId).length,absent=selected?.state==='completed'&&found<tickets.length;
 const heading=absent?`${found} of ${tickets.length} tickets in your Inbox`:label[selected?.state]||selected?.state;
 const historical=selected?.state==='completed'&&(tickets.some(t=>t.refused||!t.conversationId||t.importId&&t.importId!==selected.id)||selected.latestReviewId&&selected.latestReviewId!==selected.id);
 if(access!=='ready')return <div className="move-in-page">{access==='loading'?<p role="status">Checking import access…</p>:access==='denied'?<p role="alert">Only a workspace owner or admin can move in support history. Ask your workspace owner to review the export.</p>:<><Feedback error={error}/><button className="btn btn-white" onClick={reload}>Check import access</button></>}</div>;
 return <div className="move-in-page"><p>Bring your support history into this workspace. Imports preserve source details and stay out of Reports. Importing does not send messages, run AI, or notify customers. Switching a source over? Record it in <Link to={`/projects/${encodeURIComponent(projectId)}/cutover`}>Cutover</Link>.</p><p>Not switching? <Link to={`/projects/${encodeURIComponent(projectId)}/outside-desk`}>Keep your Zendesk or Freshdesk instead</Link>.</p><Feedback error={error}/>
 <Section title="Choose an export"><label htmlFor="move-in-vendor" className="form-label">Export format</label><select id="move-in-vendor" className="form-select" value={vendor} onChange={e=>{if(e.target.value!==vendor){setVendor(e.target.value);setFile(null)}}}>{Object.entries(vendorGuides).map(([value,{label}])=><option key={value} value={value}>{label}</option>)}</select>{vendor==='zendesk'&&<MoveInZendesk projectId={projectId} onOpenRun={openRun}/>}{vendor==='happytohelp'?<LegacyPackage projectId={projectId}/>:<div className="sh-steps mt-3" data-guide={vendor}><p><b>{vendor==='zendesk'?'Upload an export file':`Get the file from ${vendorGuides[vendor].label}`}</b></p>{vendorGuides[vendor].guide}</div>}{vendorGuides[vendor].accept&&<form onSubmit={upload}><label htmlFor="move-in-file" className="form-label">Export file</label><input key={vendor} id="move-in-file" className="form-control" type="file" accept={vendorGuides[vendor].accept} onChange={e=>setFile(e.target.files?.[0]||null)}/><p className="mt-2 settings-note">Each file can be up to 2 MiB. A file we can’t read completely is refused before anything is saved, with the file, line and field to fix. Export files stay private to you. Uploading the same file opens its saved review. It does not reimport anything. A different file never overwrites an earlier ticket. <a href="/docs/moving-in#files-and-limits">All limits</a></p>{file?.size>2*1024*1024&&<p role="alert">This file exceeds the 2 MiB upload limit. Make smaller batches with the script above.</p>}<button className="btn btn-primary" disabled={busy||!file||file.size>2*1024*1024}>{busy?'Working…':'Upload and review'}</button></form>}</Section>
 {selected&&<Section title={`${heading}: ${selected.filename}`}><p role="status">{reversing?`${undone?'Undo complete.':'Undoing import.'} ${progress?.checkpoint??0} of ${progress?.total??0} imported changes reversed. ${progress?.removed??0} ${(progress?.removed??0)===1?'record':'records'} removed, ${progress?.restored??0} prior ${(progress?.restored??0)===1?'record':'records'} restored; ${progress?.retained??0} imported changes ${undone?'retained':'remaining'}.`:active.includes(selected.state)?`${label[selected.state]}. ${selected.state==='applying'?`${selected.cursor} of ${selected.report?.total||plan?.counts.unique||0} source records processed.`:`${selected.parsed} source records read.`}`:absent?`This file was imported earlier. ${found?`Only ${found}`:'None'} of its ${tickets.length} tickets ${found>1?'are':'is'} in your Inbox now.`:label[selected.state]}</p>{repeated&&<p role="status">{selected.state==='completed'?'This export was already processed.':'This file is already on record.'} You’re viewing the saved review. This upload changed nothing and restored no records.</p>}{selected.error!=='NATIVE_EDIT_CONFLICT'&&selected.error&&<p role="alert">{reasonLabel(selected.error)} {undoing?'Check the committed reversals. Resume undo can remove more records.':'Records already imported stay imported. Resolve the problem before choosing Resume import.'}</p>}
 <ZendeskRecovery projectId={projectId} run={selected} busy={busy} onOpen={openRun} onReview={()=>action('review-again')}/>
 <MoveInUndoConflict report={progress} error={selected.error}/>
 {plan?.decisions&&(reversing||historical)?<details className="move-in-details"><summary>Original import review</summary><MoveInReview historical key={selected.id} plan={plan} projectId={projectId} vendor={selected.vendor} state={selected.state}/></details>:plan?.decisions?<MoveInReview key={selected.id} plan={plan} projectId={projectId} vendor={selected.vendor} state={selected.state}/>:plan&&<p role="status">Loading the review…</p>}
 {selected.state==='ready'&&plan?.decisions&&!importable&&<p role="alert">This review has no changes to approve. Check any refusals before trying another file.</p>}
 <div className="move-in-actions">{selected.state==='ready'&&plan?.decisions&&importable&&<button className="btn btn-primary" disabled={busy} onClick={()=>action('apply')}>Approve and import</button>}{active.includes(selected.state)&&<button className="btn btn-white" disabled={busy} onClick={()=>action('resume')}>{undoing?'Resume undo':'Resume import'}</button>}{['ready','discarding'].includes(selected.state)&&selected.source!=='zendesk-pull'&&<button className="btn btn-outline-secondary" disabled={busy} onClick={discard}>Discard review</button>}</div>
 {selected.state==='completed'&&<>{links.length>0&&<MoveInReport key={selected.id} projectId={projectId} links={links} historical={historical}/>}<MoveInOwnership key={selected.id} projectId={projectId} runId={selected.id}/></>}{selected.state==='erased'&&<p>Contact erasure removed this import’s source custody. This export cannot be resumed, replayed, or undone.</p>}
 <UndoImport run={selected} busy={busy} onUndo={()=>action('undo')}/>
 </Section>}
 <Section title="Your imports">{runs.length?<ul>{runs.map(run=><li key={run.id}><button className="btn btn-link" disabled={busy} onClick={()=>openRun(run.id)}>{run.filename} — {label[run.state]||run.state}{run.reviewNumber>1&&` (review ${run.reviewNumber})`}</button>{run.reviewNumber&&run.plan?.counts?.rejected>0&&<span> · {run.plan.counts.rejected} excluded from this review</span>}</li>)}</ul>:<p>{vendor==='happytohelp'?'HappyToHelp package imports are listed in Package import history above.':'No imports yet.'}</p>}</Section></div>
}
