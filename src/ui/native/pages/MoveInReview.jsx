import {Link} from '@tanstack/react-router';
import React,{useState} from 'react';
import {kindLabel,reasonLabel,recordName,vendorNames,where} from './move-in-presentation';
const PAGE=25;
const key=d=>`${d.kind}/${d.sourceId??`${where(d.location)}${d.location?.pointer??''}`}`;
// What stays behind for records that do import, grouped by its plain reason, with the records it touches.
function keptBehind(decisions){
 const groups=new Map();
 for(const d of decisions)if(!d.rejection)for(const o of d.omissions){const text=reasonLabel(o.reason),group=groups.get(text)||{text,records:[]};if(!group.records.includes(d))group.records.push(d);groups.set(text,group)}
 return [...groups.values()];
}
const names=(vendor,records)=>`${records.slice(0,3).map(d=>`${recordName(vendor,d)} (${where(d.location)})`).join(', ')}${records.length>3?` and ${records.length-3} more`:''}`;

/** The plan for one upload: what imports, what needs fixing first, and what stays in the original file. */
export default function MoveInReview({plan,vendor,state,projectId,historical=false}){
 const [staffPage,setStaffPage]=useState(0);
 const [contentsPage,setContentsPage]=useState(0);
 const [page,setPage]=useState(0),decisions=plan.decisions||[],rejected=decisions.filter(d=>d.rejection),importing=decisions.filter(d=>d.targets.length||d.carriedWith).length,targets=decisions.flatMap(d=>d.targets),kept=keptBehind(decisions),fileNotes=(plan.diagnostics||[]).filter(d=>d.sourceId==null&&d.kind==null);
 const tickets=vendor==='zendesk'?decisions.flatMap(d=>d.targets.filter(t=>t.transcript).map(t=>({...t,sourceId:d.sourceId}))):[];
 // A conflicting duplicate is reported where it repeats; show those lines beside the rejected record.
 const repeats=new Map();for(const d of plan.diagnostics||[])if(d.code==='conflicting_duplicate_id'&&d.sourceId!=null){const k=`${d.kind}/${d.sourceId}`;repeats.set(k,[...(repeats.get(k)||[]),d.location])}
 const published=targets.filter(t=>t.kind==='article'&&t.status==='published').length,drafts=targets.filter(t=>t.kind==='article'&&t.status==='draft').length,ready=state==='ready',completed=state==='completed',reversed=historical||state==='undoing'||state==='undone';
 return <>
  {!reversed&&<h3>{ready?'Review before importing':completed?'Import summary':'Planned import summary'}</h3>}
  {plan.staff?.length>0&&<details className="move-in-details"><summary>{vendorNames[vendor]} staff ({plan.staff.length})</summary><ul>{plan.staff.slice(staffPage*PAGE,(staffPage+1)*PAGE).map(person=><li key={person.id}>{person.name} · {person.role} · {person.state} (#{person.id}){person.access&&<><br/>{person.access==='carry'?(reversed?'Access in original plan':completed?'Access carried':'Access will carry'):<>Held{person.reason&&` · ${reasonLabel(person.reason)}`}</>}</>}</li>)}</ul>{plan.staff.length>PAGE&&<><button type="button" disabled={staffPage===0} onClick={()=>setStaffPage(staffPage-1)}>Previous staff</button><button type="button" disabled={(staffPage+1)*PAGE>=plan.staff.length} onClick={()=>setStaffPage(staffPage+1)}>Next staff</button></>}</details>}
  <ul>{Object.entries(plan.counts.byKind||{}).map(([kind,count])=><li key={kind}>{kindLabel(kind)}: {count}</li>)}</ul>
  {reversed?<p>The approved plan covered {importing} of {decisions.length} source records. Some may already have been here. Check the current records separately.</p>:<p>{importing} of {decisions.length} records {completed?'were':'will be'} imported. {rejected.length?`${rejected.length} ${rejected.length===1?'needs':'need'} fixing first.`:'None need fixing.'}{plan.duplicateRecords>0&&` ${plan.duplicateRecords} repeated ${plan.duplicateRecords===1?'record was':'records were'} counted once.`}{published+drafts>0&&` Articles: ${published} ${completed?(published===1?'was':'were'):'will be'} published, ${drafts} ${completed?'stayed':'will stay'} ${drafts===1?'a draft':'drafts'}.`}</p>}
  <p className="settings-note">The import sends no invitations or messages. Staff keep their authorship.{vendor==='intercom'&&' Intercom exports have no time for a conversation’s first message, so it shows the conversation’s start time.'} Your original files are kept privately, including any fields that aren’t imported.</p>
  {vendor==='zendesk'&&<section aria-label="Zendesk fields that stay behind">
   <h4>What stays behind in Zendesk</h4>
   <p>Check these losses before approving. Keeping a field in your private original does not make it a working field here.</p>
   <ul>
    <li>People: alternate identities, notes, custom user fields and external IDs stay in the source. Suspended and deleted customers arrive blocked. Staff access depends on the account and permissions recorded in the supplied files.</li>
    <li>Tickets: CCs, ticket followers, custom status labels, form/brand links, problem/follow-up links and merge relationships. Merge comments remain history, with separate source and target tickets.</li>
    <li>Files and comments: URL-only files have no bytes here. Supplied files keep their visibility. Comment metadata, voice call controls and HTML presentation stay behind; supplied voice/chat transcript text is kept.</li>
    <li>Settings: unsupported field types, additional company memberships, default routing, view columns/grouping and unsupported macro/rule meaning. Rules arrive as drafts, forms disabled and views personal; SLA policies need calendar review.</li>
    <li>Knowledge and reports: category translations, article author attribution and labels stay behind. Eligible section subscriptions appear in portal Preferences without email delivery. Restricted articles are held back. Imported ratings and history never create native surveys, SLA clocks or Reports results.</li>
   </ul>
   <p><a href="/docs/moving-in#what-comes-across-from-zendesk-and-what-does-not" target="_blank" rel="noreferrer">Read the full Zendesk field ledger</a> and check each record’s notes below.</p>
  </section>}
  {tickets.length>0&&<details className="move-in-details"><summary>Ticket contents ({tickets.length})</summary>
   <p>These counts describe the tickets in this plan. After import, check the public replies and private notes separately in the Inbox.</p>
   <ul>{tickets.slice(contentsPage*PAGE,contentsPage*PAGE+PAGE).map(t=><li key={t.id}><b>#{t.sourceId}</b> {t.label} — {t.transcript.status}: {t.transcript.comments} public comments, {t.transcript.notes} internal notes, {t.transcript.tags} tags, {t.transcript.fields} typed fields. {t.history?`${t.history.events} imported history events; metric file ${t.history.metrics}, audit file ${t.history.audits}.`:'Historical events unavailable: no offline history supplied.'}</li>)}</ul>
   {tickets.length>PAGE&&<div><button type="button" className="btn btn-white" disabled={!contentsPage} onClick={()=>setContentsPage(contentsPage-1)}>Previous tickets</button><button type="button" className="btn btn-white" disabled={(contentsPage+1)*PAGE>=tickets.length} onClick={()=>setContentsPage(contentsPage+1)}>Next tickets</button></div>}
   <p>History stays inert. Missing files never imply an SLA result.</p>
  </details>}
  {targets.some(t=>t.attachments?.length>0)&&<details className="move-in-details"><summary style={{minHeight:44}}>Supplied attachments ({targets.reduce((n,t)=>n+(t.attachments?.length||0),0)})</summary><p>Each attachment stays with its source message or private note. SHA-256 verifies the supplied bytes; no attachment links are fetched.</p><ul>{targets.flatMap(t=>t.attachments||[]).slice(0,PAGE).map(a=><li key={a.id}>{a.filename} — {a.visibility}<br/><code className="text-break">{a.sha256}</code></li>)}</ul>{targets.reduce((n,t)=>n+(t.attachments?.length||0),0)>PAGE&&<p>The first {PAGE} attachments are shown. Open imported conversations to inspect the rest.</p>}</details>}
  {decisions.some(d=>d.kind==='sla_policy')&&<p>Review every calendar association and priority before approving. Policies arrive inactive. <Link to={`/projects/${projectId}/workflow-settings`} search={{tab:'sla'}}>Review native SLA policies</Link></p>}
  {rejected.length>0&&<details open className="move-in-details"><summary>Needs fixing ({rejected.length})</summary>
   <p>This review excludes the records below. Correct file errors before uploading a new export. Check conflicts against the earlier import and any later work.</p>
   <ul>{rejected.slice(page*PAGE,page*PAGE+PAGE).map(d=><li key={key(d)}><b>{recordName(vendor,d)}</b> <small>({where(d.location)})</small>: {reasonLabel(d.rejection)}{repeats.has(`${d.kind}/${d.sourceId}`)&&` Repeated at ${repeats.get(`${d.kind}/${d.sourceId}`).map(where).join('; ')}.`}{d.omissions.length>0&&<ul>{d.omissions.map(o=><li key={o.reason}>{reasonLabel(o.reason)}</li>)}</ul>}</li>)}</ul>
   {rejected.length>PAGE&&<div className="move-in-actions"><button className="btn btn-white" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous records</button><span>Page {page+1}</span><button className="btn btn-white" disabled={(page+1)*PAGE>=rejected.length} onClick={()=>setPage(p=>p+1)}>Next records</button></div>}
  </details>}
  {kept.length>0&&<details className="move-in-details"><summary>Imported with notes ({kept.length})</summary><ul>{kept.map(group=><li key={group.text}>{group.text} <small>{group.records.length===1?'1 record':`${group.records.length} records`}: {names(vendor,group.records)}</small></li>)}</ul></details>}
  {fileNotes.length>0&&<details open className="move-in-details"><summary>About the file ({fileNotes.length})</summary><ul>{fileNotes.slice(0,PAGE).map((d,i)=><li key={i}>{where(d.location)}: {reasonLabel(d.message)}</li>)}</ul></details>}
 </>;
}
