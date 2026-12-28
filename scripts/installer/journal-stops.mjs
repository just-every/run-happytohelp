import {RerError} from '@runeditrun/rer/errors';
import {fileRecords} from '@runeditrun/rer/modules/portability/files';
import {contactRequests} from './journal-requests.mjs';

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

const modes=['off','draft','auto'];
function replies(row){
 const settings=object(row.settings_json),mode=settings.ai_reply_mode??'auto',stop=settings.ai_reply_stopped;
 if(stop?.by&&mode!=='off')refuse('the later AI stop does not turn replies off');
 // Absent means auto, including the choice that would return on Resume.
 const choice=stop?.by?stop.mode??'auto':mode;
 if(!modes.includes(mode)||!modes.includes(choice))refuse('the contact or AI settings cannot be compared');
 return {mode,choice,by:stop?.by};
}

// The dispatcher carries whole permission rows. A pause may create a new
// singleton, but neither new access nor a Resume belongs on the older desk.
function access(){
 const agents=new Set();
 let door,business;
 return {
  read(table,row){
   if(table==='agent_door_state')door=row;
   if(table==='bs_settings')business=row;
   if(table==='agent_door_agents'&&!row.revoked)agents.add(JSON.stringify([row.id,row.sponsor,row.specialist,row.tombstone]));
  },
  get paused(){return door?.local_paused??0;},
  agents,
  get policy(){return JSON.stringify([door?.local_document,door?.envelope,business]);},
  check(before){
   if(before.paused&&before.paused!==this.paused||before.policy!==this.policy||[...agents].some(agent=>!before.agents.has(agent)))
    refuse('agent access or Pause cannot be preserved');
  },
 };
}

export function historicalJournal(){
 refuse('a journal requires matching current backup formats');
}

// Read only the references needed to compare the two archives, before any
// restore writes. A later-only contact or settings row is outside a field merge.
export async function journalStops(path){
 const marks=contactRequests(object,()=>refuse('a later do-not-write mark needs a matching contact and its source message'));
 const before=access(),later=access(),projects=new Map();
 let manifest;
 for await(const record of fileRecords(path)){
  if(record.kind==='manifest')manifest=record;
  for(const {kind,table,row} of record.items??[])if(kind==='row'){
   later.read(table,row);
   if(table==='contacts')marks.include(row);
   if(table==='project_settings')projects.set(row.project_id,replies(row));
  }
 }
 const input=marks.snapshot();
 return {
  manifest(older){
   if(older.schema!==manifest.schema||older.product!==manifest.product||older.sourceIdentity!==manifest.sourceIdentity||
      older.epoch!==manifest.epoch||!(Date.parse(older.exportedAt)<=Date.parse(manifest.exportedAt)))historicalJournal();
  },
  input(table,row){
   before.read(table,row);
   input.read(table,row);
   if(table==='projects'&&later.paused&&!projects.get(row.id)?.by)refuse('Pause has no matching AI stop');
   if(table!=='project_settings')return;
   const old=replies(row),now=projects.get(row.project_id);
   if(!now)refuse('a later AI restriction has no matching project settings');
   if(modes.indexOf(now.mode)>modes.indexOf(old.mode)||modes.indexOf(now.choice)>modes.indexOf(old.choice))
    refuse('the later AI mode would allow more replies');
   now.matched=true;
  },
  async check(){
   later.check(before);
   for(const {by,mode,matched} of projects.values()){
    if(!matched&&(by||mode!=='auto'))refuse('a later AI restriction has no matching project settings');
    // An unpaired stop can lift on startup. Only a matching local Pause
    // is portable without the Business and its installation-specific policy.
    if(by&&!(by==='here'&&later.paused===1||by==='business-here'&&later.paused===2))refuse('Pause has no matching AI stop');
   }
   await marks.check(input,()=>fileRecords(path));
  },
 };
}
