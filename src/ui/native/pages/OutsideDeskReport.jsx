import React from 'react';
import {Section} from './forms';
import {when} from './OutsideDeskStatus';

const tickets=n=>`${n} ${n===1?'ticket':'tickets'}`;
const results={
 sent_as_written:'Later reply matched the draft',
 sent_changed:'Later reply differed but shared at least half the words',
 thrown_away:'Later reply shared fewer than half the words',
 answered_first:'Public reply came first',
 unknown:'Order or wording unverified',
 finished:'Ticket finished without a reply',
 overtaken:'Customer wrote again first',
 replaced:'Agent replaced the draft',
 waiting:'No result yet',
};
function savedTime(label,at){
 if(!at)return `${label} at an unknown time`;
 const date=new Date(at);
 return <>{label} <time dateTime={date.toISOString()}>{date.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'medium'})}</time></>;
}
function RecentDraft({row,desk}){
 const {for_message_id:base,saved_message_id:last}=row;
 const message=id=>desk.vendor==='freshdesk'&&id==='0'?'the opening message (0)':`public message ${id??'unknown'}`;
 return <li>
  <a className="btn btn-link" href={row.url} rel="noreferrer">Open ticket #{row.number} in {desk.desk}</a> · {results[row.result]}
  <div>Note {row.note_id??'unknown'} for {message(base)} · {savedTime('Drafted',row.drafted_at)}</div>
  <div className="settings-note">
   {last==null?'Last public message unknown':last===base?'Same message ID on file':<><b>Last on file is {message(last)}.</b> Check the order in the ticket.</>}
   {' · '}{savedTime('Ticket seen',row.ticket_seen_at)}
  </div>
 </li>;
}
function Drafts({desk}){
 const {report:{drafts},recent_drafts:recent}=desk;
 return <>
  <h3>How the drafts compared</h3>
  <p className="settings-note">We compare the first public reply to the customer only when it clearly followed the note. A match cannot tell you whether anyone used the draft. Even a reply that only acknowledges receipt counts. Check for promises still due.</p>
  <ul>{Object.entries(results).filter(([key])=>drafts[key]>0).map(([key,label])=><li key={key}><b>{drafts[key]}</b> · {label}</li>)}</ul>
  {(drafts.unknown>0||drafts.answered_first>0)&&<p className="settings-note">Your agent cannot learn a rule from an earlier or unverified reply.{drafts.unknown>0&&' Unverified results include tied times, missing or edited messages and older comparisons that did not check the order.'}</p>}
  {recent.length>0&&<details className="move-in-details">
   <summary>Recent drafts by ticket</summary>
   <p className="settings-note">Up to ten saved drafts. Last look can skip a ticket. “Ticket seen” can mean only its listing was checked. Even if the IDs match, open the ticket and read the latest public messages and private staff notes before using a draft.</p>
   <ul>{recent.map(row=><RecentDraft key={row.note_id} row={row} desk={desk}/>)}</ul>
  </details>}
 </>;
}
const span=minutes=>minutes<120?`${minutes} ${minutes===1?'minute':'minutes'}`:minutes<2880?`about ${Math.round(minutes/60)} hours`:`about ${Math.round(minutes/1440)} days`;
const waited=measured=>typeof measured?.median_minutes==='number'?`${span(measured.median_minutes)} (${tickets(measured.tickets)})`:`not enough yet${measured?` (${tickets(measured.tickets)})`:''}`;

/** Who waits is what brings the owner here, so it stands first. Before the first look nothing is known. */
export function WaitingNow({desk}){
 const {waiting_now:now}=desk.report;
 return desk.looked_at?<><p><b>Saved waits · {tickets(now.tickets)}</b>{now.oldest_since?` · oldest known since ${when(now.oldest_since)}`:''}</p>
  <p>Last look {when(desk.looked_at)}{now.searched_at&&` · Last Open search ${when(now.searched_at)}`}</p>
  <p className="settings-note">{now.coverage}</p></>:null;
}

/** Only what the server counted. */
export default function OutsideDeskReport({desk}){
 const {report}=desk,{first_answer:first}=report;
 return <Section title="What it did">
  <ul>
   {typeof report.open_there==='number'&&<li>Open in {desk.desk} at the last successful search: {tickets(report.open_there)}</li>}
   <li>Answers sent by your agent: {report.answers_sent}</li>
   <li>Drafts written: {report.drafts.written}</li>
   {report.questions.asked>0&&<li>Questions to your team: {report.questions.asked}, {report.questions.stands===0?'none of them open':`${report.questions.stands} still open`}</li>}
  </ul>
  {report.drafts.written>0&&<Drafts desk={desk}/>}
  {desk.paused&&desk.looked_at&&report.drafts.waiting>0&&<p className="settings-note">Your agents are paused. Even replies from before the last look on {when(desk.looked_at)} may be missing. Check the ticket in {desk.desk}. After {desk.keep_days} days without a look, HappyToHelp deletes the saved text.</p>}
  {desk.answers_of_kinds?.length>0&&<><h3>Last answers by kind</h3>
   <p className="settings-note">Your agent names the kinds and decides what belongs to each. A yes to one kind stands on the <a href="/agents">Agents</a> page, where you take it back.</p>
   <ul>{desk.answers_of_kinds.map(answer=><li key={answer.id}>{answer.url?<a href={answer.url}>#{answer.number}</a>:`#${answer.number}`} {answer.kind}, {when(answer.created_at)}{answer.without_asking?', sent without asking you':''}</li>)}</ul></>}
  <h3>Time to the first answer</h3>
  <ul>
   <li>Before you connected: {waited(first.before)}</li>
   <li>Since {when(report.connected_at)}: {waited(first.since)}</li>
  </ul>
  <p className="settings-note">Half of these tickets got a first response within this time, including nights and weekends. {desk.desk} may count an acknowledgment. Check the public messages to see what help was given.</p>
  <h3>How long text is kept</h3>
  <p>HappyToHelp deletes the text of a ticket, its drafts and its answers here {desk.keep_days} days after the saved wait ends. A public receipt or a move to Pending can end that wait while help is still due. In {desk.desk} everything stays. The counts and your rules stay here until you disconnect.</p>
  <p>Each private reminder lasts through 7 days after its date (UTC), up to 90 days from the reply, or 30 days without a date. Only the reminder, references and email fingerprint can stay longer than the saved text. Disconnection, erasure or 7 days without a successful look can remove it sooner. Check promises under <a href="/agents">Agents</a>.</p>
 </Section>;
}
