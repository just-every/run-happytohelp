const prefix='agent-files/';
export const mailFileAdvice='On the original installation, review pending mail and reject unwanted requests or withdraw waiting replies. Check interrupted sends without replaying them. Let scheduled maintenance expire unused uploads (normally a day) and remove their bytes. Stop writers and export again. If files still disagree, preserve the original and investigate before moving.';

// Temporary uploads and committed attachments share a bucket prefix. Only a
// message can own these bytes in a portable copy, including an older archive.
export function mailFileInventory(){
 const files=new Map();
 let unsafe=false;
 return {
  object({key,size}){if(typeof key==='string'&&key.startsWith(prefix))files.set(key,size);},
  media(row){
   if(typeof row.object_key!=='string'||!row.object_key.startsWith(prefix))return;
   if(!row.message_id||row.object_key!==prefix+row.project_id+'/'+row.id||files.get(row.object_key)!==row.size)unsafe=true;
   files.delete(row.object_key);
  },
  approval({state,saved}){
   if(state!=='pending'&&state!=='executing')return;
   try{if(JSON.parse(saved).args?.file_ids?.length)unsafe=true;}catch{unsafe=true;}
  },
  complete:()=>!unsafe&&files.size===0,
 };
}

// Check both the stopped source and the final staged rows. A later erasure
// journal can change which rows and objects remain after archive verification.
export async function validMailFiles(db,tables,inventory){
 const q=name=>'"'+tables[name].replaceAll('"','""')+'"';
 // An older transfer may already have separated a request from its upload.
 if(tables.agent_files&&await db.prepare(`SELECT 1 FROM ${q('agent_files')} LIMIT 1`).first())return false;
 if(tables.api_upload_disposals&&await db.prepare(`SELECT 1 FROM ${q('api_upload_disposals')} WHERE object_key GLOB 'agent-files/*' LIMIT 1`).first())return false;
 if(tables.agent_door_approvals&&await db.prepare(`SELECT 1 FROM ${q('agent_door_approvals')}
  WHERE state IN ('pending','executing') AND CASE WHEN json_valid(saved) THEN json_array_length(saved,'$.args.file_ids')>0 ELSE 1 END LIMIT 1`).first())return false;
 if(tables.media){
  let last='';
  for(;;){
   const {results}=await db.prepare(`SELECT f.object_key,f.id,f.project_id,f.size,m.id message_id FROM ${q('media')} f
    LEFT JOIN ${q('messages')} m ON m.id=f.message_id AND m.project_id=f.project_id AND m.conversation_id=f.conversation_id
    WHERE f.object_key GLOB 'agent-files/*' AND f.object_key>? ORDER BY f.object_key LIMIT 500`).bind(last).all();
   for(const row of results)inventory.media(row);
   if(results.length<500)break;
   last=results.at(-1).object_key;
  }
 }
 return inventory.complete();
}
