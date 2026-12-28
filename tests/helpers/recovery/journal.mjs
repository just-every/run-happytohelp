import assert from 'node:assert/strict'
import {cp,mkdir,stat,symlink} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {createPortability} from '@runeditrun/rer/modules/portability'
import {exportArchive} from '@runeditrun/rer/modules/portability/files'
import {archivePolicy} from '../../../scripts/installer/portability-policy.mjs'
import {startApp} from '../../journeys/kit/app.mjs'
import {run} from '../rer-command.mjs'

// The same message number on the same ticket is not enough. Exercise the
// installed command on real exports, before a destination database exists.
export async function journalRequest(rebuilt){
 const app=await startApp({captureQueue:true})
 try{
  const root=join(app.directory,'target')
  await mkdir(join(root,'exports'),{recursive:true})
  for(const name of ['scripts','src','migrations','docs','management','package.json','seed.json','OPERATIONS.json','OPERATIONS.md','ACCEPTANCE.md','rer-setup.json','wrangler.jsonc','deploy.json'])
   await cp(resolve(name),join(root,name),{recursive:true})
  await symlink(resolve('node_modules'),join(root,'node_modules'),'dir')
  const {projectId:p,tokens}=await app.seedWorkspace('canoes')
  const service=await createPortability({db:app.db,buckets:{FILES:await app.files},policy:archivePolicy})
  const backup=name=>exportArchive(service,join(root,'exports',name+'.rer'),[])
  for(const name of ['fern','jo'])await app.sql("INSERT INTO contacts(id,project_id,name,email,created_at) VALUES(?,?,?,?,1)",name,p,name,name+'@example.test')
  await app.sql("INSERT INTO conversations(id,project_id,contact_id,subject,created_at,updated_at) VALUES('case',?,'fern','Tuesday repair',1,1)",p)
  await backup('missing')
  await app.sql("INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at) VALUES('request',?,'case','request','jo','contact','Please stop emailing me',1,2)",p)
  await backup('other-author')
  await app.sql("UPDATE messages SET actor_id='fern' WHERE id='request'")
  await app.call('/api/management/projects/'+p+'/contacts/fern/do-not-write',{token:tokens.owner,method:'PUT',body:{message_id:'request'},status:200})
  const held=await backup('held')
  const archived=new Set(held.tables.map(table=>table.name))
  for(const table of rebuilt)assert.ok(!archived.has(table),table+' must be rebuilt from the restored source rows')
  for(const name of ['missing','other-author']){
   const result=await run(root,['import','--input','exports/'+name+'.rer','--journal','exports/held.rer','--yes'],4)
   const error=result.events.find(event=>event.event==='error')
   assert.equal(error.code,'restore_refused')
   assert.match(error.message,/\(later_stops\)/)
   await assert.rejects(stat(join(root,'.wrangler/state/v3/d1')),{code:'ENOENT'})
  }
 }finally{await app.close()}
}
