import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {archivePolicy} from '../../../scripts/installer/portability-policy.mjs'

export async function restrictedDraft({app,native,owner,member,memberCall,create,adopt,P,C,args,group,shared}){
 const {ticket}=await create('restricted-field'),id=ticket.id,path=C(id)+'/macro-draft'
 const field=(await native(P+'/ticket-fields',{body:{name:'Synthetic ticket reference',type:'text'}})).data
 const value='Synthetic restricted reference'
 const macro=(await native(P+'/macros',{body:{title:'Field reminder',content:'Reference {{ticket.custom.'+field.id+'}}',
  actions:{fields:{[field.id]:value}},scope:{visibility:'group',groups:[group.id]}}})).data
 const asMember=(url,options={})=>app.ok(url,{token:member.token,...options})
 const apply=async reply=>{
  const current=await app.first('SELECT ticket_version FROM conversations WHERE id=?',id)
  return (await asMember(P+'/macros/'+reply.id+'/apply',{body:{conversation_id:id,expected_ticket_version:current.ticket_version,version:reply.version,command_id:randomUUID()}})).data.results[0]
 }
 const stored=()=>app.first('SELECT * FROM macro_drafts WHERE conversation_id=? AND actor_id=?',id,member.actor.id)
 const read=()=>memberCall('happytohelp.drafts.read',{id})
 const restrict=read_roles=>native(P+'/ticket-fields/'+field.id,{method:'PATCH',body:{read_roles}})
 const members=members=>native(P+'/ticket-groups/'+group.id,{method:'PATCH',body:{members}})
 assert.equal((await apply(macro)).status,'applied')
 const row=await stored(),visible=(await asMember(path)).data
 assert.equal(visible.content,'Reference '+value)
 assert.equal(visible.usage_id,row.usage_id)
 const hidden=async()=>{
  const result=await read()
  assert.deepEqual(result.result,{draft:null})
  assert.deepEqual(await stored(),row)
  assert.deepEqual(await asMember(path),{data:null})
  assert.deepEqual(await stored(),row)
  for(const part of [value,field.id,macro.id,row.usage_id])assert.ok(!JSON.stringify(result).includes(part))
 }
 await restrict(['owner'])
 await adopt({...autonomousPolicy(),rules:[{id:'no-reads',class:'*',do:'blocked'}]})
 assert.equal((await read()).code,'policy_blocked')
 assert.deepEqual(await stored(),row)
 await adopt()
 await hidden()
 for(const version of [null,row.usage_id])assert.equal((await memberCall('happytohelp.conversations.draft',args(ticket,'Refused replacement',version))).code,'revision_conflict')
 assert.equal((await apply(shared)).status,'stale')
 await app.configure({})
 assert.deepEqual(archivePolicy.exportRow('macro_drafts',await stored()),row)
 await restrict([])
 assert.deepEqual((await read()).result.draft,visible)
 await members([])
 await hidden()
 await members([member.actor.id,owner.userId])
 assert.deepEqual((await asMember(path)).data,visible)
 const discard=(who,version)=>who(path+'?usage_id='+version,{method:'DELETE'})
 assert.equal((await discard(native,row.usage_id)).data.discarded,false)
 assert.equal((await discard(asMember,randomUUID())).data.discarded,false)
 assert.deepEqual(await stored(),row)
 assert.equal((await discard(asMember,row.usage_id)).data.discarded,true)
 assert.equal(await stored(),null)
 assert.equal((await apply(macro)).status,'applied')
 assert.equal((await discard(asMember,row.usage_id)).data.discarded,false)
 assert.ok(await stored())
 await restrict(['owner'])
 await native(P+'/macros/'+macro.id,{method:'DELETE',body:{expected_version:macro.version}})
 assert.equal(await stored(),null)
 await restrict([])
 assert.equal((await read()).result.draft,null)
}
