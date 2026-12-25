import React from 'react';

/** The shortest way to have a mailbox read that people still answer from: its address, its server and a password. */
export default function MailboxReadForm({id,draft,field,busy,error,reconnect,oauth,first,onGoogle,onMicrosoft,onSave,onCancel}) {
 const google=/(^|\.)(gmail|googlemail)\.com$/i.test(draft.imapHost.trim())||/@(gmail|googlemail)\.com$/i.test(draft.address.trim());
 return <fieldset className="email-editor" disabled={busy} onKeyDown={event=>{if(event.key==='Enter'&&event.target.tagName==='INPUT'){event.preventDefault();onSave();}}}>
  <legend>{reconnect?'Connect this mailbox again':'Read a mailbox you still answer from'}</legend>
  <p>You keep answering customers in your mailbox. HappyToHelp reads it and shows who still waits. It sends nothing, and it changes nothing there: no reply, no read mark, no label.</p>
  {first}
  {error&&<p className="alert alert-danger" role="alert">{error}</p>}
  {!reconnect&&<p className="settings-note">Is it a Microsoft 365 mailbox? Microsoft takes no password for this, and no app password either. <button type="button" className="btn btn-link" onClick={onMicrosoft}>Sign in with Microsoft instead</button>.</p>}
  {!reconnect&&field('address','Mailbox address','email')}
  {field('imapHost','Mail server (IMAP)','text','Your mail provider’s help page names it. For Gmail and Google Workspace it is imap.gmail.com.')}
  {field('password','Password','password','Use an app password where your provider has them. It is encrypted and never shown again.')}
  {google&&<p className="settings-note">Google needs an app password. In your Google Account, turn on 2-Step Verification, open <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">App passwords</a>, create one and paste it here. In Google Workspace, your admin must allow IMAP.{oauth?.gmail?.ready&&!reconnect&&<> This installation also has its own Google app: <button type="button" className="btn btn-link" onClick={onGoogle}>sign in with Google instead</button>.</>}</p>}
  <details className="email-editor"><summary>If your mailbox is set up differently</summary>{field('username','User name','text','Leave it empty when it is the mailbox address.')}{field('sentFolder','Folder with your sent mail','text','Leave it empty. HappyToHelp finds it, and says so when it cannot.')}</details>
  <div className="email-actions"><button type="button" className="btn btn-primary" onClick={onSave} disabled={busy}>{busy?'Connecting…':'Start reading'}</button><button type="button" className="btn btn-white" onClick={onCancel}>Cancel</button></div>
  <p className="settings-note" id={`${id}-end`}>You can end it at any time: Disconnect here, and delete the app password at your mail provider.</p>
 </fieldset>;
}
