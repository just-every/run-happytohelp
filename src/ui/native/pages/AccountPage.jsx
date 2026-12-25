import { useUnsavedChanges } from '../NavigationGuard';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { invalidateDashboardSession } from '../dashboard-state';
import React, { useEffect, useState } from 'react';
import {TimezoneField,SettingsTabs} from './ProjectControls';
import AvatarUpload from './AvatarUpload';
import { confirmStepUp, nativeRequest } from '../transport';
import { Field, Section, Feedback } from './forms';
import { newLink } from '../../../platform/mail-off-sign-in';
import { agentAnswerRule } from '../../../modules/integrations/agent-answer-rule';
import TwoFactorSettings from './security/TwoFactorSettings';
import PersonalNotificationSettings from './notifications/PersonalNotificationSettings';
import NotificationInbox from './notifications/NotificationInbox';
export default function AccountPage({projectId}) {
 const {markDirty,markSaved}=useUnsavedChanges();

    const router=useRouter(),navigate=useNavigate();

    const path='/api/management/profile'+(projectId?'?projectId='+encodeURIComponent(projectId):'');
    const [data,setData]=useState(null),[tab,setTab]=useState(()=>location.hash==='#security'?'security':'general'),[error,setError]=useState(''),[saved,setSaved]=useState(false),[pendingEmail,setPendingEmail]=useState('');
    useEffect(()=>{nativeRequest(path).then(r=>setData(r.data||r)).catch(e=>setError(e.message));},[path]);
    const change=(key,value)=>{markDirty();setSaved(false);setData(d=>({...d,[key]:value}));};
    const settingPassword=!data?.has_password||data?.mailbox_confirmed||data?.password_installation_confirmed;
    const field=(name,label,type,hint)=><Field key={name} {...{name,label,type,hint}} value={data[name]} onChange={change}/>;
    const submit=async e=>{e.preventDefault();setError('');try{
        if(tab==='security'&&data.password!==data.password_confirmation)throw new Error('Passwords do not match.');
        setPendingEmail('');const result=await nativeRequest(tab==='security'?'/api/identity/password':path,{method:tab==='security'?'POST':'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(tab==='security'?{...(settingPassword?{mailboxReset:Boolean(data.has_password)}:{currentPassword:data.current_password}),password:data.password}:data)});
        markSaved();if(tab==='security'){await invalidateDashboardSession(router);await navigate({to:'/login',search:data.first_password?{returnTo:'/setup'}:{},replace:true});return;}setSaved(true);
        // A new sign-in email waits for its own inbox to confirm it; the profile keeps showing the current one.
        if(result?.data?.pending_email){setPendingEmail(result.data.pending_email);const current=await nativeRequest(path);setData(old=>({...old,email:(current.data||current).email}));}
    }catch(e){setError(e.message);}};
    if(!data)return <Feedback error={error}/>;
    return <div className="workspace-settings project-account"><Feedback {...{error,saved}}/>{pendingEmail&&<div role="status" className="alert alert-info">Check {pendingEmail} for a link to confirm your new sign-in email. Until you open it, you keep signing in with {data.email}.</div>}<SettingsTabs tab={tab} onChange={setTab} tabs={[["general","General"],["notifications","Notification"],["security","Security"]]}/><form onSubmit={submit}>
        {tab==='general'&&<Section title="Profile"><div className="project-avatar">{!data.avatar_url&&<span className="project-avatar-placeholder">{data.name?.slice(0,1)}</span>}<AvatarUpload projectId={projectId} value={data.avatar_url} onChange={value=>change('avatar_url',value)}/></div>{field('name','Name')}{field('email','Email','email')}<TimezoneField value={data.timezone} onChange={change}/></Section>}
        {tab==='notifications'&&<Section title="Notifications">{projectId&&<><p>For this workspace</p>{field('is_notified_on_unassigned_activity','Notify on unassigned conversation activity','checkbox',agentAnswerRule)}</>}</Section>}
        {tab==='security'&&<Section title={settingPassword?(data.has_password?"Set a new password":"Set a password"):"Change your password"}>{data.first_password&&<p>{data.first_password==='now'?'HappyToHelp sends no mail here, so this password is how you sign in from now on and confirm it is you. Set it within 15 minutes after you opened the one-time link.':newLink}</p>}{!settingPassword&&field('current_password','Current password','password')}{field('password','New password','password')}{field('password_confirmation','Confirm password','password')}{!settingPassword&&!data.has_second_factor&&<button type="button" className="btn btn-outline-secondary" onClick={async()=>{if(await confirmStepUp({accountId:data.id,methods:['email_link']})){const result=await nativeRequest(path);setData(old=>({...old,...result.data}));}}}>Confirm by email to set a password</button>}</Section>}
        <div className="settings-actions"><button className="btn btn-primary">Update</button></div>
    </form>{tab==='notifications'&&projectId&&<><PersonalNotificationSettings projectId={projectId}/><NotificationInbox projectId={projectId}/></>}{tab==='security'&&<div className="account-two-factor"><TwoFactorSettings/></div>}</div>;
}
