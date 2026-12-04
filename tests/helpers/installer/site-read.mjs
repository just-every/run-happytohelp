import assert from 'node:assert/strict';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {findDatabase} from '../upgrade-snapshot.mjs';

// Creating a workspace queues a site.read job. It opens a ConversationSocket
// actor even when it skips the fixture's local origin. Wait for its committed
// outcome before reserving the writers for shutdown.
export async function waitForLocalSiteRead(root,projectId){
 const path=await findDatabase(join(root,'.wrangler/state/v3/d1'));
 const db=new DatabaseSync(path,{readOnly:true});
 try{
  const read=db.prepare("SELECT json_extract(settings_json,'$.site_read') AS result FROM project_settings WHERE project_id=?");
  const deadline=Date.now()+60000;
  for(;;){
   const result=JSON.parse(read.get(projectId)?.result??'null');
   if(result&&!['queued','running'].includes(result.state)){
    assert.equal(result.state,'skipped');assert.equal(result.reason,'non_public_origin');return;
   }
   if(Date.now()>=deadline)throw Error('The local workspace site read did not finish before shutdown');
   await delay(100);
  }
 }finally{db.close();}
}
