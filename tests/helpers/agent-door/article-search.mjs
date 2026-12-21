import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {accessToken} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'

// A teammate's role selects some of a large knowledge base. Their agent finds
// every selected article by title, however many it may not read come first, and
// the answers are the same as if the others did not exist.
export async function agentDoorArticleSearch({app,native,call,rpc,context,owner,member,memberSub,memberEmail}){
 const p=owner.projectId,roles=`/api/management/projects/${p}/roles`,seat=`/api/management/projects/${p}/agents/${member.actor.id}`
 const list='happytohelp.articles.list',people='happytohelp.people.read',exact='Reset password',topic='Parcel guide'
 const key=n=>String(n).padStart(4,'0'),numbers=count=>Array.from({length:count},(_,i)=>i+1)
 const hidden=[...numbers(100).map(n=>['a-hidden-'+key(n),exact+' v'+n]),...numbers(130).map(n=>['g-'+key(n)+'-hidden',topic+' internal '+n])]
 const guides=numbers(130).map(n=>['g-'+key(n)+'-open',topic+' '+n]),wanted=['z-wanted',exact]
 const add=rows=>app.db.prepare(`INSERT INTO knowledge_articles(id,project_id,slug,title,content,status,updated_at)
  SELECT json_extract(value,'$[0]'),?,json_extract(value,'$[0]'),json_extract(value,'$[1]'),'Synthetic article text','draft',1 FROM json_each(?)`).bind(p,JSON.stringify(rows)).run()
 const credential=()=>accessToken(context,{sub:memberSub,email:memberEmail,act:{sub:randomUUID(),name:'Synthetic article helper',specialist:context.surface.specialist}})
 const tool=async(name,args)=>call(name,args,await credential())
 const page=async(name,args)=>{const answer=await tool(name,args);assert.equal(answer.outcome,'done',JSON.stringify(answer));return answer.result}
 const walk=async(name,args={})=>{
  const pages=[]
  let cursor
  do{pages.push(await page(name,{...args,...(cursor?{cursor}:{})}));cursor=pages.at(-1).next_cursor}while(cursor)
  return pages
 }
 const ids=(pages,field='articles')=>pages.map(result=>result[field].map(row=>row.id))
 await add([...hidden,...guides,wanted])
 const selection=[...guides,wanted].map(([id])=>id)
 const role=(await native(roles,{body:{name:'Synthetic article reader',base:'operator',permissions:['knowledge.read'],knowledgeArticleIds:selection}})).data.id
 const setRole=change=>native(roles+'/'+role,{method:'PUT',body:{name:'Synthetic article reader',base:'operator',permissions:['knowledge.read'],knowledgeArticleIds:selection,...change}})
 await native(seat,{method:'PUT',body:{role}})
 try{
  assert.equal((await tool('happytohelp.articles.read',{id:wanted[0]})).result?.article.title,exact)
  assert.deepEqual((await page(list,{q:exact})).articles.map(row=>row.id),[wanted[0]],'the exact title finds the readable article behind 100 others')
  const found=await walk(list,{q:topic})
  assert.deepEqual(ids(found),[guides.slice(0,100).map(([id])=>id),guides.slice(100).map(([id])=>id)])
  const answers=async()=>JSON.stringify([await walk(list,{q:exact}),await walk(list,{q:topic}),await walk(list),await walk(list,{q:topic+' internal'})])
  const answered=await answers(),cursor=found[0].next_cursor
  for(const args of [{q:exact,cursor},{cursor},{q:topic,cursor:'x'}])assert.equal((await tool(list,args)).code,'queue_restart_required')

  // Withdrawal while a page is read refuses it whole. Withdrawal between pages
  // drops the article and keeps the reader's place.
  const kept=selection.filter(id=>id!=='g-0120-open'&&id!=='g-0100-open')
  const race=await rpc('tools/call',{name:list,arguments:{q:topic}},await credential(),{'x-test-statement':'FROM knowledge_articles',
   'x-test-before-statement':`UPDATE project_roles SET knowledge_article_ids='${JSON.stringify(kept)}' WHERE id='${role}'`})
  assert.equal(race.data.result._meta['com.runeditrun/error'].code,'native_evidence_changed');assert.equal(race.data.result.structuredContent,undefined)
  assert.deepEqual((await page(list,{q:topic,cursor})).articles.map(row=>row.id),guides.slice(100).map(([id])=>id).filter(id=>kept.includes(id)))
  await setRole({knowledgeArticleIds:[]})
  assert.deepEqual(await page(list,{q:topic,cursor}),{articles:[],next_cursor:null})
  await setRole({permissions:[]})
  assert.equal((await tool(list,{q:topic,cursor})).code,'not_found')
  await setRole({})
  await app.db.prepare('UPDATE bs_settings SET stopped=1 WHERE singleton=1').run()
  assert.equal((await rpc('tools/call',{name:list,arguments:{q:topic,cursor}},await credential())).status,401)
  await app.db.prepare('UPDATE bs_settings SET stopped=0 WHERE singleton=1').run()
  await app.db.prepare('DELETE FROM knowledge_articles WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(hidden.map(([id])=>id))).run()
  assert.equal(await answers(),answered,'no answer changes when the unreadable articles are gone')

  await app.db.prepare(`INSERT INTO contacts(id,project_id,name,email,created_at)
   SELECT 'synthetic-person-'||value,?,'Synthetic person '||value,'person-'||value||'@example.test',1 FROM json_each(?)`).bind(p,JSON.stringify(numbers(120))).run()
  const everyone=(await walk(people)).flatMap(result=>result.people.map(row=>row.id))
  assert.equal(new Set(everyone).size,everyone.length)
  assert.ok(numbers(120).every(n=>everyone.includes('synthetic-person-'+n)),'every customer is reachable')
 }finally{
  await native(seat,{method:'PUT',body:{role:'operator'}})
  await app.db.batch([app.db.prepare("DELETE FROM contacts WHERE id LIKE 'synthetic-person-%'"),
   app.db.prepare('DELETE FROM knowledge_articles WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify([...hidden,...guides,wanted].map(([id])=>id)))])
 }
}
