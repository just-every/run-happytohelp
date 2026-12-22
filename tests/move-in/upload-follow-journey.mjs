import assert from 'node:assert/strict'
import {followInstallation} from './follow-installation.mjs'

/** An agent with its own read access to Zendesk uploads changed tickets whole, and undo puts the ticket back. */
export async function uploadFollowJourney(){
 const f=await followInstallation(),{desk,call}=f
 try{
  const ann=desk.customer('Ann Synthetic'),bob=desk.customer('Bob Synthetic'),owner=desk.agent('Desk Owner')
  const old=desk.opens(ann,'Open for years','Is anybody there?',{at:'2021-05-01T09:00:00Z',status:'open'}),solved=desk.opens(bob,'Solved long ago','Thank you',{at:'2021-06-01T09:00:00Z',status:'solved'})
  const upload=async ids=>{const done=await f.upload(desk.file(ids));assert.deepEqual([done.refused,done.plan.rejected,done.job?.state],[undefined,[],'completed']);return done}
  await upload([old,solved]);assert.deepEqual(await f.waiting(),{})
  desk.writes(solved,bob,'It broke again');const fresh=desk.opens(ann,'New','A new question');await upload([solved,fresh])
  assert.deepEqual(Object.keys(await f.waiting()).sort(),[solved,fresh].map(String))
  desk.writes(fresh,owner,'Here is the answer');desk.sets(solved,'solved');await upload([solved,fresh]);assert.deepEqual(await f.waiting(),{})
  desk.writes(solved,bob,'Once more');const last=await upload([solved,fresh]);assert.deepEqual(Object.keys(await f.waiting()),[String(solved)])
  assert.equal((await call('import.undo',{vendor:'zendesk',planId:last.plan.planId})).job?.state,'undone')
  const back=await f.ticket(solved);assert.deepEqual([back.status,back.other_desk.status,back.excerpt],['solved','solved','It broke again']);assert.deepEqual(await f.waiting(),{})
  assert.equal(f.left().length,0)
 }finally{await f.app.close()}
}
