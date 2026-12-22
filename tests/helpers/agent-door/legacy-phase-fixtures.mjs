import {randomUUID} from 'node:crypto'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {packageFixture} from '../../move-in/legacy-adoption-integration/fixture.mjs'

/** The owner stages a fresh synthetic legacy package through Move in for each
 * phase; the agent journey stages its manifest again, then reviews, approves,
 * starts and reads it. */
export async function legacyPhaseFixture({request,origin,cookie,database},project){
 // One legacy run per workspace at a time: the previous phase's run ends here.
 const db=await database('DB')
 await db.prepare("UPDATE legacy_import_worker_runs SET state='stopped',version=version+1,lease_token=NULL,lease_until=NULL WHERE project_id=? AND state IN ('queued','running','paused')").bind(project).run()
 const directory=await mkdtemp(join(tmpdir(),'legacy-phase-')),sourceProjectId='synthetic-legacy-'+randomUUID()
 try{
  const p=await packageFixture(join(directory,'package'),sourceProjectId),base=`${origin}/api/move-in/projects/${project}/legacy-import/${p.manifestSha256}`
  const put=async(path,body,type,headers={})=>{
   const response=await request(base+path,{method:'PUT',headers:{Origin:origin,Cookie:cookie,'Content-Type':type,...headers},body})
   // A file the import leaves out, such as AI usage history, is refused by name and the owner's upload goes on.
   if(!response.ok&&(await response.json().catch(()=>null))?.code!=='excluded_file')throw new Error('Legacy package staging refused')
  }
  await put('/manifest',p.bytes,'application/json',{'X-Manifest-SHA256':p.manifestSha256})
  for(const part of [...p.manifest.chunks,...p.manifest.context,...p.manifest.objects])await put('/files/'+part.file,await readFile(join(p.root,part.file)),'application/octet-stream')
  return {manifestSha256:p.manifestSha256,manifestBase64:p.bytes.toString('base64'),sourceProjectId}
 }finally{await rm(directory,{recursive:true,force:true})}
}
