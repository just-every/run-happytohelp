import React,{useEffect,useState} from 'react';
import {nativeRequest} from '../../transport';
import {Field,Section} from '../forms';
import {jsonBody} from './mail-api';

/** One of the lines as a choice: what stands there by itself (null), the owner's own words, or nothing at all (false). */
const choiceOf=value=>({pick:value===false?'none':value?'own':'usual',words:value||''});
const valueOf=({pick,words})=>pick==='none'?false:pick==='own'?words.trim():'';
/** The lines above every email an AI agent writes: whose name stands there, and what it says about AI. */
export default function AgentMail({projectId,savedFromName}) {
 const path=`/api/management/projects/${encodeURIComponent(projectId)}/email-settings/agent-mail`;
 const [saved,setSaved]=useState(null),[draft,setDraft]=useState({name:choiceOf(null),line:choiceOf(null)}),[state,setState]=useState(''),[error,setError]=useState('');
 const [loadError,setLoadError]=useState('');
 const show=({data,you})=>{setSaved({...data,mine:!data.by||data.by.id===you.id});setDraft({name:choiceOf(data.name),line:choiceOf(data.line)});};
 // The server resolves a default sender against the current brand. On sender
 // autosave refresh only that name, keeping any edits to these two lines.
 useEffect(()=>{
  let active=true;
  nativeRequest(path).then(result=>{
   if(!active)return;
   setLoadError('');
   if(saved)setSaved(current=>({...current,company:result.data.company}));
   else show(result);
  },failure=>{if(active)setLoadError(failure.message);});
  return()=>{active=false;};
 },[path,savedFromName]);
 const change=(key,part)=>(_,value)=>{setDraft(now=>({...now,[key]:{...now[key],[part]:value}}));setState('');};
 const save=async event=>{event.preventDefault();setState('Saving…');setError('');try{show(await nativeRequest(path,jsonBody('PUT',{name:valueOf(draft.name),line:valueOf(draft.line)})));setState('Saved');}catch(failure){setState('');setError(failure.message);}};
 const name=saved&&(valueOf(draft.name)===false?'':valueOf(draft.name)||saved.company),line=saved&&(valueOf(draft.line)===false?'':valueOf(draft.line)||saved.plain),who=saved?.mine?'you':saved?.by?.name;
 return <div id="agent-mail"><Section title="Email your AI agent writes" description="Choose what stands above the words of every email that an AI agent writes to a customer. The request you approve shows the whole email as it leaves, with these lines and the signature.">
  {loadError&&<p role="alert">{loadError}</p>}
  {error&&<p role="alert">{error}</p>}
  {saved&&<form onSubmit={save}>
   <blockquote className="email-agent-lines" data-agent-mail>{name&&<><b>{name}</b><br/></>}{line&&<>{line}<br/></>}<span className="settings-note">Your agent’s words</span></blockquote>
   <Field name="agent_mail_name" label="Name on top" value={draft.name.pick} onChange={change('name','pick')} options={[{value:'usual',label:`${saved.company} (your company’s name)`},{value:'own',label:'Another name'},{value:'none',label:'No name'}]} hint="It is never the name of the agent’s computer."/>
   {draft.name.pick==='own'&&<Field name="agent_mail_own_name" label="The other name" required value={draft.name.words} onChange={change('name','words')}/>}
   <Field name="agent_mail_line" label="Line about AI" value={draft.line.pick} onChange={change('line','pick')} options={[{value:'usual',label:saved.plain},{value:'own',label:'Other words on emails you approve yourself'},{value:'none',label:'No line about AI'}]} hint={draft.line.pick==='none'?'It is left out of every email your agent writes, also of those that go out without asking you. Some countries require that customers are told about AI. Check what holds for you.':undefined}/>
   {draft.line.pick==='own'&&<Field name="agent_mail_own_line" label="The words" required value={draft.line.words} onChange={change('line','words')} placeholder="Written with an AI assistant, read and approved by Tamsin" hint={`Write only what is true. They stand on an email only when ${who} approved that very email. Every other one says: ${saved.plain}`}/>}
   {!saved.mine&&<p className="settings-note">{who} chose these words about AI. If you change them, they stand on the emails you approve instead.</p>}
   <div className="settings-actions"><button className="btn btn-white" disabled={state==='Saving…'}>Save these lines</button> {state&&<span role="status">{state}</span>}</div>
  </form>}
 </Section></div>;
}
