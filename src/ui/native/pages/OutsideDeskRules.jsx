import React,{useState} from 'react';
import {nativeRequest} from '../transport';
import {Field,Section} from './forms';

const LONGEST=500;
const origin=rule=>rule.source==='correction'?`learned from a reply${rule.number?` on #${rule.number}`:''}`:'written here';

/** What the agent keeps to in every answer: the owner's own rules, and those taken from corrections of its drafts. */
export default function OutsideDeskRules({rules,busy,act,ask,base,onChanged}){
 const [content,setContent]=useState(''),length=content.trim().length;
 const add=async event=>{event.preventDefault();if(await act('/rules','POST',{content})){setContent('');await onChanged()}};
 const remove=rule=>ask({title:'Remove this rule?',confirmLabel:'Remove',busyLabel:'Removing…',body:<p>{rule.content}</p>,
  run:async()=>{await nativeRequest(`${base}/rules/${encodeURIComponent(rule.id)}`,{method:'DELETE'});await onChanged()}});
 return <Section title="Rules for the answers">
  <p>Your agent reads these rules before it writes. It can suggest a general rule by comparing a draft with a later public reply and save it here.</p>
  {rules.some(rule=>rule.source==='correction')&&<p className="settings-note">Check learned rules against the original tickets. Older rules may come from a reply that was already public when the draft arrived. They still apply until you remove them.</p>}
  {rules.length?<ul>{rules.map(rule=><li key={rule.id}>{rule.content} <span className="settings-note">({origin(rule)})</span> <button type="button" className="btn btn-link" aria-label={`Remove the rule: ${rule.content}`} disabled={busy} onClick={()=>remove(rule)}>Remove</button></li>)}</ul>:<p>There are no rules yet.</p>}
  <form onSubmit={add}>
   <Field name="outside-rule" type="textarea" rows={3} label="New rule" hint={`For example: Never promise a refund date. At most ${LONGEST} characters.`} error={length>LONGEST?`This rule has ${length} characters. Shorten it to ${LONGEST}.`:''} value={content} onChange={(_,value)=>setContent(value)}/>
   <button type="submit" className="btn btn-white" disabled={busy||!length||length>LONGEST}>Add rule</button>
  </form>
 </Section>;
}
