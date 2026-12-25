import React from 'react';
import {Section} from './forms';
import {when} from './OutsideDeskStatus';

const tickets=n=>`${n} ${n===1?'ticket':'tickets'}`;
const drafts=[
 ['sent_as_written','sent as written'],['sent_changed','sent with changes'],['thrown_away','not used'],
 ['overtaken','overtaken, because the customer wrote again first'],['replaced','replaced by a newer draft'],['waiting','still waiting for somebody to act'],
];
const span=minutes=>minutes<120?`${minutes} ${minutes===1?'minute':'minutes'}`:minutes<2880?`about ${Math.round(minutes/60)} hours`:`about ${Math.round(minutes/1440)} days`;
const waited=measured=>typeof measured?.median_minutes==='number'?`${span(measured.median_minutes)} by the clock${typeof measured.open_minutes==='number'?`, ${span(measured.open_minutes)} of your opening hours`:''} (${tickets(measured.tickets)})`:`not enough yet${measured?` (${tickets(measured.tickets)})`:''}`;

/** Who waits is what brings the owner here, so it stands first. Before the first look nothing is known. */
export function WaitingNow({desk}){
 const {waiting_now:now}=desk.report;
 return desk.looked_at?<><p>Waiting for you now: <b>{tickets(now.tickets)}</b>{now.oldest_since?`, the oldest ${now.beyond>0?'of these ':''}since ${when(now.oldest_since)}`:''}</p>{now.beyond>0&&<p className="settings-note">HappyToHelp looks at {now.looks_at} open tickets{desk.vendor==='zendesk'?', the ones that changed last':''}. {now.beyond} more {now.beyond===1?'is':'are'} open in {desk.desk}. Somebody can wait there longer without being counted here, so check the oldest open tickets in {desk.desk}.</p>}</>:null;
}

/** Only what the server counted. */
export default function OutsideDeskReport({desk}){
 const {report}=desk,{first_answer:first}=report;
 return <Section title="What it did">
  <ul>
   {typeof report.open_there==='number'&&<li>Open in {desk.desk} at the last look: {tickets(report.open_there)}</li>}
   <li>Answers sent by your agent: {report.answers_sent}</li>
   <li>Drafts written: {report.drafts.written}{report.drafts.written>0&&<ul>{drafts.map(([key,label])=><li key={key}>{report.drafts[key]} {label}</li>)}</ul>}</li>
   {report.questions.asked>0&&<li>Questions to your team: {report.questions.asked}, {report.questions.stands===0?'none of them open':`${report.questions.stands} still open`}</li>}
  </ul>
  {desk.paused&&desk.looked_at&&report.drafts.waiting>0&&<p className="settings-note">Your agents are paused, so what your team sent after {when(desk.looked_at)} is not counted yet. It is counted once you resume them, if that is within {desk.keep_days} days.</p>}
  {desk.answers_of_kinds?.length>0&&<><h3>Last answers by kind</h3>
   <p className="settings-note">Your agent names the kinds and decides what belongs to each. A yes to one kind stands on the <a href="/agents">Agents</a> page, where you take it back.</p>
   <ul>{desk.answers_of_kinds.map(answer=><li key={answer.id}>{answer.url?<a href={answer.url}>#{answer.number}</a>:`#${answer.number}`} {answer.kind}, {when(answer.created_at)}{answer.without_asking?', sent without asking you':''}</li>)}</ul></>}
  <h3>Time to the first answer</h3>
  <ul>
   <li>Before you connected: {waited(first.before)}</li>
   <li>Since {when(report.connected_at)}: {waited(first.since)}</li>
  </ul>
  <p className="settings-note">Half of these tickets got their first answer within this time. The times come from {desk.desk}. By the clock counts nights and weekends. {first.opening_hours?<>Your opening hours are {first.opening_hours}. A time that was measured before version 0.4.143 is there by the clock only.</>:'HappyToHelp knows no opening hours of yours, so it cannot leave them out. Set them under Settings, Business hours.'} They do not say why a time changed.</p>
  <h3>How long text is kept</h3>
  <p>HappyToHelp deletes the text of a ticket, its drafts and its answers here {desk.keep_days} days after nobody waits for your answer there any more. In {desk.desk} everything stays. The counts and your rules stay here until you disconnect.</p>
 </Section>;
}
