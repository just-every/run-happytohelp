import React, {useId, useState} from 'react';
import {Field} from '../forms';
import {jsonBody} from './mail-api';
import MailboxReadForm from './MailboxReadForm';
import MailProviderHandoff from '../../setup-help/MailProviderHandoff';
import ConfirmFirst from './ConfirmFirst';

/** Independent controls inside ProjectSettings' form; never submits the parent. */
export default function MailboxEditor({act,oauth,socketHosts,socketPorts,busy,onDone,reconnect,readOnly=false,canConfirm=true}) {
 const [draft,setDraft] = useState({mode:reconnect?.turnOnLive?'live':reconnect?.mode||(readOnly?'follow':''),provider:reconnect?.provider || (readOnly?'imap':'forwarding'),address:reconnect?.address || '',displayName:reconnect?.display_name || '',imapHost:'',smtpHost:'',imapPort:'',smtpPort:'',sentFolder:'',sharedMailbox:'',username:'',password:'',smtpUsername:'',smtpPassword:''});
 const [error,setError] = useState('');const id = useId();
 const follow=draft.mode==='follow',history=(follow||draft.mode==='history')&&draft.provider!=='forwarding';
 // Live mail and reading only are different decisions: neither stands there until the person makes one.
 const undecided=!draft.mode&&draft.provider!=='forwarding';
 const oauthProvider = ['gmail','microsoft'].includes(draft.provider),readsMicrosoft=follow&&draft.provider==='microsoft';
 const unavailable = oauthProvider ? oauth?.[draft.provider]?.ready !== true : draft.provider === 'imap' && !follow && socketHosts?.length === 0;
 const change = (key,value) => setDraft(current=>({...current,[key]:value}));
 const field = (key,label,type='text',hint) => <Field key={key} name={`${id}-${key}`} label={label} type={type==='email'?'text':type} value={draft[key]} onChange={(_,value)=>change(key,value)} hint={hint}/>;
 const save = async () => {
  setError('');
  if(unavailable||undecided)return;
  const isAddress=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),shared=readsMicrosoft&&draft.sharedMailbox.trim();
  if(!oauthProvider && !isAddress(draft.address) || shared&&!isAddress(shared)){setError('Enter a valid mailbox email address.');return;}
  if(draft.provider==='imap' && (follow?['imapHost','password']:history?['imapHost','username','password']:['imapHost','smtpHost','username','password']).some(key=>!draft[key].trim())){setError(follow?'Enter the mail server and the password.':history?'Enter the IMAP host, username and password.':'Enter both mail hosts, username and password.');return;}
  const {imapPort,smtpPort,smtpHost,smtpUsername,smtpPassword,sentFolder,sharedMailbox,...reading}=draft,receiving=follow?{...reading,username:draft.username.trim()||draft.address,...(sentFolder.trim()?{sentFolder}:{})}:reading,connection=history?receiving:{...receiving,smtpHost,smtpUsername,smtpPassword};
  const body = oauthProvider ? {provider:draft.provider,displayName:draft.displayName,mode:draft.mode,...(shared?{sharedMailbox:shared}:{})} : draft.provider==='forwarding' ? {provider:'forwarding',address:draft.address,displayName:draft.displayName} : {...connection,...(imapPort!==''?{imapPort:Number(imapPort)}:{}),...(!history&&smtpPort!==''?{smtpPort:Number(smtpPort)}:{})};
  const suffix = reconnect ? `/${encodeURIComponent(reconnect.id)}/${reconnect.turnOnLive?'live':'reconnect'}` : oauthProvider ? '/connect' : draft.provider==='imap' ? '/imap' : '';
  const result = await act(suffix,jsonBody('POST',body),oauthProvider?'Opening provider authorization…':'Mailbox saved.');
  if(!result)return;
  setDraft(current=>({...current,password:'',smtpPassword:''}));
  if(result.url) {const target = new URL(result.url,location.origin);if(target.protocol!=='https:'){setError('Authorization returned an invalid URL.');return;}location.assign(target.href);}
  else onDone(result.data);
 };
 const first=!canConfirm&&<ConfirmFirst/>;
 if(follow&&draft.provider==='imap')return <MailboxReadForm first={first} id={id} draft={draft} field={field} busy={busy} error={error} reconnect={reconnect} oauth={oauth} onGoogle={()=>change('provider','gmail')} onMicrosoft={()=>change('provider','microsoft')} onSave={save} onCancel={()=>onDone()}/>;
 return <fieldset className="email-editor" disabled={busy} onKeyDown={event=>{if(event.key==='Enter'&&event.target.tagName==='INPUT'){event.preventDefault();save();}}}>
  <legend>{reconnect?'Reconnect IMAP mailbox':'Connect a mailbox'}</legend>
  {error && <p className="alert alert-danger" role="alert">{error}</p>}
  {first}
  {!reconnect && <Field name={`${id}-provider`} label="Connection" value={draft.provider} onChange={(_,value)=>change('provider',value)} options={[{value:'forwarding',label:'Email forwarding'},{value:'gmail',label:'Google Gmail'},{value:'microsoft',label:'Microsoft 365 / Graph'},{value:'imap',label:'IMAP and SMTP'}]}/>}
  {draft.provider!=='forwarding'&&<>{reconnect?<p>Mode: {follow?'Read only':history?'Import history only':'Live mail: send and receive'}</p>:<Field name={`${id}-mode`} label="Mode" value={draft.mode} onChange={(_,value)=>{if(!reconnect)change('mode',value)}} options={[...(draft.mode?[]:[{value:'',label:'Choose one'}]),{value:'live',label:'Live mail: send and receive'},{value:'history',label:'Import history only'},{value:'follow',label:'Read only: you keep answering there'}]}/>}<p>{undecided?'Will you answer customers from HappyToHelp? Choose Live mail. Do you keep answering in this mailbox? Choose Read only.':follow?'HappyToHelp reads this mailbox every five minutes and shows who still waits. It sends nothing and changes nothing there.':history?'Read selected folders once and review the history in Move in. No sending permission, live receiving or automatic replies.':'Connect sending and live Inbox receiving. Enabled replies and workflows apply to incoming mail.'}</p></>}
  {undecided?null:<>{field('displayName',history?'Mailbox name':'Sender / brand name')}
  {oauthProvider ? unavailable ? <MailProviderHandoff provider={draft.provider} reading={readsMicrosoft}/> : readsMicrosoft ? <>{field('sharedMailbox','Shared mailbox address','text','Leave it empty to read the mailbox you sign in to. For a shared mailbox, enter its address, then sign in as somebody who can open it.')}<p>Choose Authorize mailbox to sign in at Microsoft. It asks for permission to read mail and nothing more. In most companies a Microsoft 365 administrator has to agree first: <a href="/docs/moving-in#microsoft-365">what to do at Microsoft</a>.</p></> : <p>Choose Authorize mailbox. HappyToHelp asks you to confirm that it is you, then you sign in to your email account and approve access.</p> : field('address','Mailbox address','email')}
  {draft.provider==='forwarding' && <p className="settings-note">Use an address on your domain, then route it using the receiving instructions above. Replies use the installation’s verified sender.</p>}
  {draft.provider==='imap' && <><p className="settings-note">The installation owner must allow the mail server hosts and TLS ports. <a href="/docs/email#connect-imap-and-smtp">IMAP and SMTP setup</a>.</p><div className="settings-grid">{field('imapHost','IMAP host')}{!history&&field('smtpHost','SMTP host')}{(history?['imapPort']:['imapPort','smtpPort']).map(key=><Field key={key} name={`${id}-${key}`} label={key==='imapPort'?'IMAP TLS port':'SMTP TLS port'} value={draft[key]} onChange={(_,value)=>change(key,value)} options={[{value:'',label:key==='imapPort'?'Default (993)':'Default (465)'},...(socketPorts||[]).map(port=>({value:String(port),label:String(port)}))]}/>)}{field('username','IMAP username')}{field('password','IMAP password','password')}{!history&&<>{field('smtpUsername','SMTP username (if different)')}{field('smtpPassword','SMTP password (if different)','password')}</>}</div><p className="settings-note">Use an app password where your provider requires one. Passwords are encrypted and are never shown again.{socketHosts?.length>0 && <> Allowed socket hosts: {socketHosts.join(', ')}.</>}</p></>}
  {draft.provider==='imap' && unavailable && <p className="settings-note" role="status">{history?'History import is unavailable until the installation owner allows the IMAP host.':'IMAP and SMTP connections are unavailable until the installation owner allows the mail server hosts.'}</p>}
  </>}
  <div className="email-actions">{!undecided&&!(oauthProvider && unavailable) && <button className="btn btn-primary" type="button" onClick={save} disabled={unavailable}>{busy?'Connecting…':['gmail','microsoft'].includes(draft.provider)?'Authorize mailbox':'Save mailbox'}</button>}<button className="btn btn-white" type="button" onClick={()=>onDone()}>Cancel</button></div>
 </fieldset>;
}
