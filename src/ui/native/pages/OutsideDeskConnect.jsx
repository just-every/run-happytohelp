import React,{useState} from 'react';
import {Field,Section} from './forms';
import CopyCommand from '../setup-help/CopyCommand';
import DeveloperHandoff from '../setup-help/DeveloperHandoff';

const vendors=[{value:'zendesk',label:'Zendesk'},{value:'freshdesk',label:'Freshdesk'}];
const clientsPage='Apps and integrations → APIs → OAuth clients';
const workersPrice='https://developers.cloudflare.com/workers/platform/pricing/';

/** `desk` is what the server says of the connection. One that no longer works is connected again to the same account. */
export default function OutsideDeskConnect({desk,busy,act,onConnected}){
 const again=desk.connected,[vendor,setVendor]=useState(desk.vendor||'zendesk'),[account,setAccount]=useState(desk.account||''),[secret,setSecret]=useState(desk.client_id||''),name=vendors.find(({value})=>value===vendor).label;
 const zendesk=vendor==='zendesk';
 const connect=async event=>{
  event.preventDefault();
  const result=await act(`/${vendor}/connect`,'POST',zendesk?{account,client_id:secret}:{account,key:secret});
  if(result?.url)return window.location.assign(result.url);
  if(result){setSecret('');await onConnected()}
 };
 return <Section title={again?`Connect ${name} again`:'Connect your help desk'}>
  {again?<p role="alert">{name} no longer accepts the connection to {desk.account}. HappyToHelp does nothing there until you connect again. Your rules and counts are kept. So is the name on the answers, if the person who connects may use it.</p>
   :<Field name="outside-vendor" label="Your help desk" value={vendor} options={vendors} onChange={(_,value)=>{setVendor(value);setSecret('')}}/>}
  <div className="sh-steps mt-3">
   {!again&&<Asked name={name} zendesk={zendesk}/>}
   {zendesk?again?<p>The Identifier is the one you used before. You also find it in Zendesk Admin Center under {clientsPage}.</p>:<ZendeskSteps {...desk}/>
    :<><p><b>Step 1, in Freshdesk: get your API key</b></p><ol>
     <li>Sign in as the person in whose name your agent works. They need not be an administrator. In Freshdesk, choose your picture at the top right, then <b>Profile settings</b>.</li>
     <li>Choose <b>View API key</b> and copy it.</li>
    </ol><p className="sh-note">The key can do what that person can do in Freshdesk, and sees only the tickets that they see. HappyToHelp stores it encrypted.</p></>}
   {!again&&<p><b>Step 2, here: connect</b></p>}
   <form onSubmit={connect}>
    {!again&&<Field name="outside-account" label={`Your ${name} account`} hint={`The name before .${vendor}.com in your ${name} address.`} value={account} onChange={(_,value)=>setAccount(value)} required/>}
    {zendesk?<Field name="outside-client" label="Identifier" hint="Zendesk shows it on the entry from step 1. No secret is needed." value={secret} onChange={(_,value)=>setSecret(value)} required/>
     :<Field name="outside-key" type="password" label="API key" value={secret} onChange={(_,value)=>setSecret(value)} required/>}
    <button type="submit" className="btn btn-primary" disabled={busy||!account.trim()||!secret.trim()}>{busy?'Connecting…':'Connect'}</button>
    {zendesk&&<p className="sh-note">Zendesk opens. Sign in there as somebody who may see the tickets, and choose Allow. Then you come back here.</p>}
   </form>
  </div>
 </Section>;
}

function Asked({name,zendesk}){
 return <>
  <p>When you connect, HappyToHelp starts reading open tickets in {name}. Your team goes on working there as today.</p>
  <p>Your agent gets in through your Run Edit Run Business, or without one with <a href="/agents/keys">a key that you make yourself</a>.</p>
  <ul>
   <li><b>Who does what.</b> {zendesk?'A Zendesk admin makes one entry in Zendesk (step 1). Then you sign in at Zendesk and allow the access (step 2). It takes a few minutes, and one person can do both.':'You copy your key in Freshdesk (step 1) and paste it here (step 2).'}</li>
   <li><b>What it costs.</b> HappyToHelp charges nothing{zendesk?', and the entry is part of your Zendesk plan, from Support Team or Suite Team up':'. Your Freshdesk plan must have API access'}. On your own computer, HappyToHelp needs no Cloudflare plan. In a Cloudflare account it should run on Workers Paid: from US$5 a month for the whole account (<a href={workersPrice} target="_blank" rel="noreferrer">Cloudflare’s prices</a>, read in December 2026). If you have that plan, this adds nothing.</li>
   <li><b>What your agent may do there.</b> With a <b>Look only</b> key it reads. With a <b>Look and work</b> key it also leaves private notes. Neither of these two can send an answer to a customer: a person on your team does that in {name}. A <b>Look, work and ask</b> key, or an agent of your Run Edit Run Business, can send answers through HappyToHelp. They wait for your yes until you allow them to go without it.</li>
   <li><b>What the connection could do.</b> {zendesk?'More than your agent may. Zendesk asks you to allow “read”, which covers everything you can see there, because the search for open tickets needs it, and “tickets:write”, which covers answers to customers too.':'More than your agent may. Your API key can do everything that you can do in Freshdesk. If you may answer customers there, so can whoever holds the key.'} HappyToHelp stores it encrypted and does not show it to your agent. If HappyToHelp runs on your own computer, whoever may read your files there, an agent too, could still find it.</li>
   <li><b>Who sees the notes.</b> Everybody who can open the ticket in {name}, but not the customer. HappyToHelp never turns a note into an answer. What your team sends, and what your own rules in {name} do, stays up to you.</li>
   <li><b>Where the words go.</b> Whoever runs your agent’s model, such as Anthropic or OpenAI, receives the tickets it reads, including customers’ names and your team’s private notes. Even with <b>Look only</b> on your own computer, the chat history may keep a copy.</li>
   <li><b>What is kept here.</b> Your tickets stay in {name}. HappyToHelp keeps the subject, the customer’s name, one line of a message that waits, your agent’s notes and what your team sent instead. These go after 7 days without a saved wait.</li>
   <li><b>Private reminders.</b> A promise can stay with its ticket number, reply details and email fingerprint through 7 days after its date (UTC), up to 90 days from the reply. Without a date it stays 30 days. Disconnection, erasure or 7 days without a successful look can end it sooner.</li>
  </ul>
  <p><b>Not now?</b> Keep answering in {name} as you do today. Your agent sees none of those tickets. For a first try, use an invented question in chat.</p>
 </>;
}

function ZendeskSteps({callback,scopes}){
 const steps=`1. In Zendesk Admin Center, open ${clientsPage} and choose Add OAuth client.\n2. Name: HappyToHelp. Client kind: Public.\n3. Redirect URLs, paste exactly this: ${callback}\n4. Scopes: ${scopes}\n5. Save. Send the Identifier of the entry and the Zendesk account name to the workspace owner. No secret is needed.`;
 return <>
  <p><b>Step 1, in Zendesk: a Zendesk admin makes the entry</b></p>
  <p>Zendesk calls it an “OAuth client”. It lets HappyToHelp ask for access and holds no password.</p>
  <ol>
   <li>In Zendesk Admin Center, open <b>{clientsPage}</b> and choose <b>Add OAuth client</b>.</li>
   <li>As <b>Name</b>, enter HappyToHelp. As <b>Client kind</b>, choose <b>Public</b>.</li>
   <li>Into <b>Redirect URLs</b>, paste this address of your HappyToHelp. Zendesk sends you back to it after you allowed the access.<CopyCommand text={callback} label="Copy address"/></li>
   <li>Under <b>Scopes</b>, enter <code>{scopes}</code>.</li>
   <li>Save, then copy the <b>Identifier</b> of the entry. You need it in step 2.</li>
  </ol>
  <details className="sh-guide"><summary>Does somebody else manage your Zendesk?</summary>
   <DeveloperHandoff what="Whoever manages your Zendesk makes a connection there." unlocks="Then you can connect it here." subject="Connect our Zendesk to HappyToHelp" steps={steps}/>
  </details>
 </>;
}
