import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {packZendesk} from '../../scripts/pack-zendesk-offline.mjs'

export async function paginatedZendeskFiles(){
 const dir=await mkdtemp(join(tmpdir(),'zendesk-pages-'))
 const save=(name,data)=>writeFile(join(dir,name),JSON.stringify(data))
 const pack=async files=>{
  await save('manifest.json',{format:'happytohelp-zendesk-offline-v1',files})
  return (await packZendesk(join(dir,'manifest.json'))).trim().split('\n').map(JSON.parse)
 }
 try{
  const files=[2,1].map(page=>({kind:'user',path:'users'+page+'.json',page,pages:2}))
  await save(files[1].path,{users:[{user:{id:101}}],next_page:'https://desk.example.org/users?page=2'})
  await save(files[0].path,{users:[{id:102}],meta:{has_more:false},links:{next:'https://desk.example.org/users?page=3'}})
  assert.deepEqual((await pack(files)).map(r=>r.user.id).sort(),[101,102])
  await assert.rejects(pack([files[1],{kind:'user',path:files[0].path}]),/page missing/)
  await assert.rejects(pack([files[0],files[0]]),/page conflict/)
  const ticket={kind:'ticket',path:'ticket.json'}
  await save(ticket.path,{ticket:{id:1}})
  const parts=[2,1].map(page=>({kind:'comments',ticket_id:1,complete:true,page,pages:2,path:'comments'+page+'.json'}))
  for(const part of parts)await save(part.path,{comments:[{id:part.page}],next_page:part.page===1?'https://desk.example.org/page2':null})
  const [wrapped]=await pack([ticket,...parts])
  assert.deepEqual(wrapped.ticket.comments.map(c=>c.id),[1,2])
  assert.equal(wrapped.ticket._offline.comments_complete,true)
 }finally{await rm(dir,{recursive:true,force:true})}
}
