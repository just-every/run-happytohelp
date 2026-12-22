import assert from 'node:assert/strict'
import {sha} from '../../journeys/kit/app.mjs'

/** The owner in a session that proves nothing about them (the claim, or a sign-in link made by whoever holds the deployment)
 * sees what waits and how to get in, and cannot answer. Nobody else learns that anything waits. */
export async function unprovenOwnerJourney({app,owner,person,opened,waiting}){
 const title=opened.summary.target?.name??opened.summary.items[0],page='/agents/approvals/'+opened.id,list='/agents/api/approvals'
 const now=Date.now(),insert=async(table,rows)=>{for(const row of rows)await app.db.prepare(`INSERT INTO ${table}(${Object.keys(row)}) VALUES(${Object.keys(row).map(()=>'?')})`).bind(...Object.values(row)).run()}
 const saved={credentials:await app.sql('SELECT * FROM credentials WHERE user_id=?',owner.userId),session_factors:await app.sql('SELECT * FROM session_factors WHERE user_id=?',owner.userId)}
 assert.ok(saved.credentials.length+saved.session_factors.length)
 await insert('users',[{id:'teammate',email:'teammate@support.example.test',name:'Teammate',created_at:now}])
 await insert('memberships',[{project_id:owner.projectId,user_id:'teammate',role:'operator'}])
 await insert('sessions',[{token_hash:sha('teammate-session'),actor_id:'teammate',project_id:owner.projectId,role:'operator',expires_at:now+3600000}])
 for(const table of Object.keys(saved))await app.sql(`DELETE FROM ${table} WHERE user_id=?`,owner.userId)

 const [agents,request,answer,one,state]=await Promise.all([person('/agents'),person(page),person(list),person(list+'/'+opened.id),person('/agents/api/state')])
 assert.ok(agents.data.includes(`data-waiting="${waiting}"`));assert.ok(agents.data.includes(`data-approval-id="${opened.id}"`));assert.ok(agents.data.includes(title))
 for(const html of [agents.data,request.data]){assert.match(html,/data-way-in=/);assert.doesNotMatch(html,/data-approval-action/)}
 assert.ok(request.data.includes(title))
 assert.equal(answer.status,200);assert.equal(answer.data.approvals.length,waiting);assert.equal(answer.data.sign_in.waiting,waiting)
 assert.equal(answer.data.sign_in.code,'owner_sign_in_required')
 assert.equal(one.data.approval.id,opened.id);assert.equal(one.data.sign_in.url,app.origin+page)
 assert.equal(state.status,401);assert.equal(state.data.sign_in.waiting,waiting)
 for(const action of ['approve','reject'])assert.equal((await opened.answer(action)).status,401)

 for(const Cookie of ['','h2h_session=teammate-session','h2h_session='+(await app.seedWorkspace('elsewhere')).tokens.owner]){
  for(const path of [list,list+'/'+opened.id]){const refused=await person(path,undefined,{Cookie});assert.equal(refused.status,401);assert.deepEqual(refused.data,{code:'unauthenticated'})}
  for(const path of ['/agents',page]){
   const html=(await person(path,undefined,{Cookie})).data
   assert.ok(html.includes('returnTo='+encodeURIComponent(path)));assert.ok(!html.includes(title));assert.doesNotMatch(html,/data-waiting|data-approval-id/)
  }
 }
 for(const [table,rows] of Object.entries(saved))await insert(table,rows)
 assert.equal((await opened.view()).state,'pending')
}
