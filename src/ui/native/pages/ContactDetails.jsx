import React, {useEffect,useState} from 'react';
import {Link} from '@tanstack/react-router';
import {nativeRequest} from '../transport';
import {label} from '../../dashboard/components/tickets/ticket-model';
import {PersonAvatar} from './ManagementLists';
import {Section} from './forms';
import HubSpotContext from '../crm/HubSpotContext';
import CustomerIdentityLinks from './companies/CustomerIdentityLinks';
import CustomerFacts from '../facts/CustomerFacts';
const date=value=>value?new Date(value).toLocaleString():'Unavailable';
function Facts({values}) {return <dl className="contact-facts">{values.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value??'Unavailable'}</dd></div>)}</dl>}
/** The mark opens the message it rests on, or names the other tool this person told. */
function DoNotWrite({projectId,mark}) {
 if(!mark)return 'No';
 if(mark.opt_out)return `Since ${date(mark.at)}. They asked in ${mark.tool} on ${new Date(mark.asked_at).toLocaleDateString()}.`;
 return <Link to={`/projects/${projectId}/conversations/${mark.conversation_id}`}>Since {date(mark.at)}</Link>;
}
/** An unsubscribe told to another tool is shown apart, because it holds nothing back here. */
const newsletters=contact=>{
 const tools=new Set((contact.opt_outs||[]).filter(wish=>wish.scope==='newsletter').map(wish=>wish.tool));
 return tools.size?[["Asked for no newsletter",`In ${[...tools].join(', ')}. Nothing is held back here.`]]:[];
};
function ContactConversations({projectId,contactId}) {
 const [page,setPage]=useState(1),[result,setResult]=useState(null),[error,setError]=useState('');
 useEffect(()=>{const controller=new AbortController();setResult(null);setError('');nativeRequest(`/api/management/projects/${projectId}/contacts/${contactId}/conversations?page=${page}`,{signal:controller.signal}).then(data=>{if(!controller.signal.aborted)setResult(data)}).catch(e=>{if(!controller.signal.aborted)setError(e.message)});return()=>controller.abort();},[projectId,contactId,page]);
 return <Section title="Conversations">{error&&<p role="alert">{error}</p>}{!result&&!error&&<p role="status">Loading…</p>}{result&&<>{result.data.length?<ul className="list-unstyled">{result.data.map(conversation=><li key={conversation.id} className="mb-3"><Link to={`/projects/${projectId}/conversations/${conversation.id}`}>{conversation.preview||'Open conversation'}</Link><p className="text-muted">{label(conversation.status_category)} · {date(conversation.updated_at)}</p></li>)}</ul>:<p>No conversations yet.</p>}<nav aria-label="Conversation pages" className="d-flex flex-wrap gap-2 align-items-center"><button type="button" className="btn btn-white" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</button><span role="status">Page {page}</span><button type="button" className="btn btn-white" disabled={!result.pagination.hasMore} onClick={()=>setPage(page+1)}>Next</button></nav></>}</Section>;
}
export default function ContactDetails({contact,projectId}) {
 const name=contact.provided_name||contact.name||'Visitor',email=contact.provided_email||contact.email;
 return <div className="contact-profile"><div className="management-person mb-4"><PersonAvatar person={{...contact,name}}/><div><h2>{name}</h2>{email&&<a href={`mailto:${email}`}>{email}</a>}<p>{contact.is_online?'Online':contact.last_seen_at?`Last seen ${date(contact.last_seen_at)}`:'Last seen unavailable'}</p></div></div><div className="settings-grid"><div><Section title="Contact"><Facts values={[["Email",email],["Verified",contact.is_verified?'Yes':'No'],["Blocked",contact.is_blocked?'Yes':'No'],["Asked not to be written to",<DoNotWrite projectId={projectId} mark={contact.do_not_write}/>],...newsletters(contact)]}/></Section><Section title="Activity"><Facts values={[["First seen",date(contact.created_at)],["Last seen",contact.is_online?'Online':date(contact.last_seen_at)]]}/></Section></div><div><Section title="Location">{contact.country_name||contact.country_code||contact.timezone_name||contact.ip_address?<Facts values={[["Country",contact.country_name||contact.country_code],["Timezone",contact.timezone_name],["IP address",contact.ip_address]]}/>:<p>No location recorded.</p>}</Section><Section title="Device">{contact.browser||contact.operating_system||contact.user_agent?<Facts values={[["Browser",contact.browser],["OS",contact.operating_system],["User agent",contact.user_agent]]}/>:<p>No device recorded.</p>}</Section></div></div><CustomerFacts projectId={projectId} contactId={contact.id}/><CustomerIdentityLinks projectId={projectId} contact={contact}/><HubSpotContext projectId={projectId} contact={contact}/><details className="mb-4"><summary>Record details</summary><Facts values={[["ID",contact.id],["Identifier",contact.external_id]]}/></details><ContactConversations key={contact.id} projectId={projectId} contactId={contact.id}/></div>;
}
