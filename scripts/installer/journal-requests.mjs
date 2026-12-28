import {createHash} from 'node:crypto';

// Mirror changeDoNotWrite's author check. A ticket can have several
// participants, and two contacts in one project can share an address.
const email=row=>row.email?.replace(/[A-Z]/g,c=>c.toLowerCase())||null;
const present=value=>typeof value==='string'&&value.length>0;
const key=(project,id)=>JSON.stringify([project,id]);

export function contactRequests(object,refuse){
 // Each imported opt-out also prevents a corrected request from being
 // re-applied. A field merge cannot reconstruct that separate history.
 function wishes(data){
  const entries=data.opt_outs??[];
  if(!Array.isArray(entries))refuse();
  return entries.filter(entry=>entry?.scope==='everything');
 }
 const people=new Map(),addresses=new Set(),requests=new Set(),tickets=new Set();
 function include(row){
  const data=object(row.metadata_json),mark=data.do_not_write,history=wishes(data);
  if(mark==null&&!history.length)return;
  const project=row.project_id;
  people.set(row.id,{project,address:email(row),mark,history});
  if(mark==null)return;
  if(!Number.isSafeInteger(mark.at)||mark.at<=0)refuse();
  if(row.email)addresses.add(key(project,email(row)));
  if(mark.opt_out){
   if(!present(mark.opt_out)||!present(mark.tool)||!present(mark.reference)||!mark.asked_at||mark.message_id||mark.conversation_id)refuse();
   if(!history.some(entry=>entry.id===mark.opt_out&&entry.tool===mark.tool&&entry.reference===mark.reference&&entry.asked_at===mark.asked_at))refuse();
  }else{
   if(!present(mark.message_id)||!present(mark.conversation_id))refuse();
   requests.add(mark.message_id);
   tickets.add(mark.conversation_id);
  }
 }
 function snapshot(){
  const contacts=new Map(),messages=new Map(),conversations=new Map();
  function read(table,row){
   if(table==='contacts'){
    const data=object(row.metadata_json);
    // A correction must refer to the same person too. The current mark
    // decides, even if an earlier audit entry is still in the backup.
    if(!people.has(row.id)){
     if(wishes(data).length)refuse();
     if(data.do_not_write)people.set(row.id,{project:row.project_id,address:email(row),history:[]});
    }
    if(!people.has(row.id)&&!addresses.has(key(row.project_id,email(row))))return;
    if(data.is_erasing||data.is_erased||data.system_contact==='no_requester')refuse();
    contacts.set(row.id,row);
   }
   if(table==='messages'&&requests.has(row.id)){
    if(row.actor_role!=='contact'||!present(row.actor_id)||row.erased_at!=null)refuse();
    const digest=createHash('sha256').update(JSON.stringify([row.actor_id,row.created_at,row.content])).digest('hex');
    messages.set(row.id,{project:row.project_id,ticket:row.conversation_id,author:row.actor_id,digest});
   }
   if(table==='conversations'&&tickets.has(row.id))conversations.set(row.id,row.project_id);
  }
  function verify(id,{project,address,mark,history}){
   const contact=contacts.get(id);
   if(!contact||contact.project_id!==project||email(contact)!==address)refuse();
   if(JSON.stringify(wishes(object(contact.metadata_json)))!==JSON.stringify(history))refuse();
   if(!mark||mark.opt_out)return;
   const message=messages.get(mark.message_id),author=contacts.get(message?.author);
   if(!message||message.project!==project||message.ticket!==mark.conversation_id||conversations.get(message.ticket)!==project||
      !author||author.project_id!==project||author.id!==id&&(!address||email(author)!==address))refuse();
   return message.digest;
  }
  return {read,verify};
 }
 async function check(input,records){
  if(!people.size)return;
  // Rows can arrive in any order. Re-read the later archive once, keeping
  // only referenced contacts, tickets and message digests from either file.
  const later=snapshot();
  for await(const record of records())for(const item of record.items??[])if(item.kind==='row')later.read(item.table,item.row);
  for(const [id,person] of people)if(input.verify(id,person)!==later.verify(id,person))refuse();
 }
 return {include,snapshot,check};
}
