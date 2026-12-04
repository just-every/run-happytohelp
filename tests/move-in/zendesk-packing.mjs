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
  // Ticket pages side-load their groups and organizations once each, for a grant that cannot list them.
  const group={id:77,name:'synthetic-group',is_public:true},sided=[1,2].map(page=>({kind:'ticket',path:'sided'+page+'.json',page,pages:2}))
  await save(sided[0].path,{tickets:[{id:11,group_id:77}],groups:[group],organizations:[{id:88,name:'synthetic-org'}],next_page:'https://desk.example.org/tickets?page=2'})
  await save(sided[1].path,{tickets:[{id:12,group_id:77}],groups:[group],next_page:null})
  assert.deepEqual((await pack(sided)).map(r=>Object.keys(r)[0]),['ticket','group','organization','ticket'])
  await save(sided[1].path,{tickets:[{id:12,group_id:77}],groups:[{...group,name:'synthetic-renamed'}],next_page:null})
  await assert.rejects(pack(sided),/conflicting repeated source ID/)
 }finally{await rm(dir,{recursive:true,force:true})}
}

export async function incompleteZendeskPages(t){
 const dir=await mkdtemp(join(tmpdir(),'zendesk-history-pages-'))
 const pack=async(files)=>{
  const path=join(dir,'manifest.json')
  await writeFile(path,JSON.stringify({format:'happytohelp-zendesk-offline-v1',files}))
  return packZendesk(path)
 }
 try{
  const ticket={kind:'ticket',path:'ticket.json'}
  await writeFile(join(dir,ticket.path),JSON.stringify({ticket:{id:1}}))
  for(const [kind,field] of [['metrics','ticket_metric_events'],['audits','audits']]){
   await t.test(kind+' requires all declared history pages',async()=>{
    const history=[1,2].map(page=>({kind,path:kind+page+'.json',ticket_id:1,page,pages:2}))
    for(const file of history){
     const data={[field]:[{ticket_id:1,id:file.page}],next_page:file.page===1?'https://desk.example.org/page2':null}
     await writeFile(join(dir,file.path),JSON.stringify(data))
    }
    await assert.rejects(pack([ticket,history[0]]),/incomplete|missing/)
    const result=JSON.parse(await pack([ticket,...history]))
    assert.equal(result.ticket._offline.history[kind],'supplied')
    assert.deepEqual(result.ticket._offline[kind==='metrics'?'metric_events':'audits'].map(r=>r.id),[1,2])
   })
  }
  await t.test('an offset list ending on page two cannot stand in for the entire list',async()=>{
   await writeFile(join(dir,'users.json'),JSON.stringify({users:[{id:2}],previous_page:'https://desk.example.org/page1',next_page:null}))
   await assert.rejects(pack([{kind:'user',path:'users.json'}]),/incomplete|missing/)
  })
  await t.test('a terminal comment page cannot replace the start of the thread',async()=>{
   await writeFile(join(dir,'comments.json'),JSON.stringify({comments:[{id:2}],previous_page:'https://desk.example.org/page1',next_page:null}))
   const result=JSON.parse(await pack([ticket,{kind:'comments',ticket_id:1,path:'comments.json',complete:true}]))
   assert.equal(result.ticket._offline.comments_complete,false)
  })
  await t.test('an empty terminal cursor page completes a nonempty comment thread',async()=>{
   const files=[1,2].map(page=>({kind:'comments',ticket_id:1,path:'cursor'+page+'.json',complete:true,page,pages:2}))
   await writeFile(join(dir,files[0].path),JSON.stringify({comments:[{id:1}],meta:{has_more:true}}))
   await writeFile(join(dir,files[1].path),JSON.stringify({comments:[],meta:{has_more:false}}))
   const result=JSON.parse(await pack([ticket,...files]))
   assert.equal(result.ticket._offline.comments_complete,true)
   assert.deepEqual(result.ticket.comments,[{id:1}])
  })
  await t.test('supplied comments must account for the comments already on the ticket',async()=>{
   await writeFile(join(dir,ticket.path),JSON.stringify({ticket:{id:1,comments:[{id:1,body:'Original request',public:true}]}}))
   const file={kind:'comments',ticket_id:1,path:'comments.json',complete:true}
   for(const comments of [[{id:2,body:'Second message',public:true}],[{id:1,body:'Different body',public:true}]]){
    await writeFile(join(dir,file.path),JSON.stringify({comments,next_page:null}))
    await assert.rejects(pack([ticket,file]),/comment.*conflict|comment.*missing/)
   }
  })
 }finally{await rm(dir,{recursive:true,force:true})}
}
