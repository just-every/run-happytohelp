import React,{useState} from 'react';
import {Field,Section} from './forms';
import CopyCommand from '../setup-help/CopyCommand';
import DeveloperHandoff from '../setup-help/DeveloperHandoff';

const vendors=[{value:'zendesk',label:'Zendesk'},{value:'freshdesk',label:'Freshdesk'}];
const clientsPage='Apps and integrations → APIs → OAuth clients';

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
  {again?<p role="alert">{name} no longer accepts the connection to {desk.account}. HappyToHelp does nothing there until you connect again. Your rules and counts are kept.</p>
   :<Field name="outside-vendor" label="Your help desk" value={vendor} options={vendors} onChange={(_,value)=>{setVendor(value);setSecret('')}}/>}
  <div className="sh-steps mt-3">
   {!again&&<Asked name={name} zendesk={zendesk}/>}
   {zendesk?again?<p>The Identifier is the one you used before. You also find it in Zendesk Admin Center under {clientsPage}.</p>:<ZendeskSteps {...desk}/>
    :<><p><b>Get your API key</b></p><ol>
     <li>In Freshdesk, choose your picture at the top right, then <b>Profile settings</b>.</li>
     <li>Choose <b>View API key</b> and copy it.</li>
    </ol><p className="sh-note">The key can do what you can do in Freshdesk. HappyToHelp stores it encrypted.</p></>}
   <form onSubmit={connect}>
    {!again&&<Field name="outside-account" label={`Your ${name} account`} hint={`The name before .${vendor}.com in your ${name} address.`} value={account} onChange={(_,value)=>setAccount(value)} required/>}
    {zendesk?<Field name="outside-client" label="Identifier" hint="Of the OAuth client. No secret is needed." value={secret} onChange={(_,value)=>setSecret(value)} required/>
     :<Field name="outside-key" type="password" label="API key" value={secret} onChange={(_,value)=>setSecret(value)} required/>}
    <button type="submit" className="btn btn-primary" disabled={busy||!account.trim()||!secret.trim()}>{busy?'Connecting…':'Connect'}</button>
    {zendesk&&<p className="sh-note">Zendesk opens and asks you to allow this. Then you come back here.</p>}
   </form>
  </div>
 </Section>;
}

function Asked({name,zendesk}){
 return <>
  <p><b>What HappyToHelp does there</b></p>
  <ul>
   <li>It reads tickets and people.</li>
   <li>It writes notes and answers on tickets.</li>
  </ul>
  {zendesk&&<p>Zendesk asks you to allow “read”, which covers everything you can see there. The search for open tickets needs it.</p>}
  <p>Your tickets stay in {name}, and your history is not copied. HappyToHelp keeps only the text it works with, and only for a short time.</p>
  <p>This is meant for Cloudflare’s paid plan, Workers Paid. Nobody has tried it on the free one.</p>
 </>;
}

function ZendeskSteps({callback,scopes}){
 const steps=`1. In Zendesk Admin Center, open ${clientsPage} and add a client.\n2. Choose Client kind: Public.\n3. Set redirect URL: ${callback}\n4. If Zendesk asks for allowed scopes, enter: ${scopes}\n5. Save. Send the client's Identifier and the Zendesk account name to the workspace owner. No client secret is needed.`;
 return <>
  <p><b>Prepare Zendesk</b></p>
  <ol>
   <li>In Zendesk Admin Center, open <b>{clientsPage}</b> and add a client.</li>
   <li>Choose the client kind <b>Public</b>.</li>
   <li>Paste this as the redirect URL:<CopyCommand text={callback} label="Copy address"/></li>
   <li>If Zendesk asks for allowed scopes, enter <code>{scopes}</code>.</li>
   <li>Save, then copy the client’s <b>Identifier</b> into the field below.</li>
  </ol>
  <details className="sh-guide"><summary>Does somebody else manage your Zendesk?</summary>
   <DeveloperHandoff what="Whoever manages your Zendesk makes a connection there." unlocks="Then you can connect it here." subject="Connect our Zendesk to HappyToHelp" steps={steps}/>
  </details>
 </>;
}
