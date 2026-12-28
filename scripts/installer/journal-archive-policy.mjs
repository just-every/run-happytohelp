import {archivePolicy} from './portability-policy.mjs';
import {RerError} from '@runeditrun/rer/errors';

// Only a journal import needs these rules. A dispatcher without contactStops
// refuses this policy before restore. Plain imports and exports keep their policy.
// The current mark (including a correction) decides, never the audit history.
export default {
 ...archivePolicy,
 contactStops:{
  contacts:['metadata_json.do_not_write'],
  project_settings:['settings_json.ai_reply_stopped','settings_json.ai_reply_mode','settings_json.ai_reply_mode_since'],
 },
};

function refuse(reason){
 throw new RerError('restore_refused',`Restore refused (later_stops): ${reason}. Nothing was changed. Restore the later backup by itself with rer import --input FILE.`,4);
}
function object(text){
 try{
  const value=JSON.parse(text??'{}');
  if(value&&typeof value==='object'&&!Array.isArray(value))return value;
 }catch{}
 refuse('the contact or AI settings cannot be compared');
}

// Field rules apply only to matching rows. A message reference inside JSON
// has no foreign key, and a later-only contact can be absent from the receipt.
// Keep just the references needed while the input archive is already being read.
export async function journalStops(records){
 const contacts=new Map(),messages=new Set(),projects=new Map();
 let paused=false;
 const message=(project,ticket,id)=>JSON.stringify([project,ticket,id]);
 for await(const record of records)for(const {kind,table,row} of record.items??[]){
  if(kind!=='row')continue;
  if(table==='agent_door_state'&&row.local_paused)paused=true;
  if(table==='contacts'){
   const mark=object(row.metadata_json).do_not_write;
   if(!mark)continue;
   contacts.set(row.id,{project:row.project_id,email:row.email});
   if(!mark.opt_out)messages.add(message(row.project_id,mark.conversation_id,mark.message_id));
  }
  if(table==='project_settings'){
   const settings=object(row.settings_json),mode=settings.ai_reply_mode??'auto',held=!!settings.ai_reply_stopped?.by;
   if(held&&mode!=='off')refuse('the later AI stop does not turn replies off');
   projects.set(row.project_id,{mode,held});
  }
 }
 return {
  input(table,row){
   if(table==='contacts'&&contacts.has(row.id)){
    const {project,email}=contacts.get(row.id);
    if(row.project_id===project&&row.email===email){object(row.metadata_json);contacts.delete(row.id);}
   }
   if(table==='messages'&&row.actor_role==='contact'&&row.erased_at==null)messages.delete(message(row.project_id,row.conversation_id,row.id));
   if(table==='projects'&&paused&&!projects.get(row.id)?.held)refuse('Pause has no matching AI stop');
   if(table==='project_settings'&&projects.has(row.project_id)){
    const modes=['off','draft','auto'],before=object(row.settings_json).ai_reply_mode??'auto';
    const {mode}=projects.get(row.project_id);
    if(!modes.includes(mode)||modes.indexOf(mode)>modes.indexOf(before))refuse('the later AI mode would allow more replies');
    projects.get(row.project_id).matched=true;
   }
  },
  check(){
   if(contacts.size||messages.size)refuse('a later do-not-write mark needs a matching contact and its source message');
   for(const {held,mode,matched} of projects.values())if(!matched&&(held||mode!=='auto'))refuse('a later AI restriction has no matching project settings');
  },
 };
}
