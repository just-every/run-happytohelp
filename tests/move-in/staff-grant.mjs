import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {apply,json,review,root,rows,state,undo} from './journey-kit.mjs'

/** Native import permissions follow the current membership and custom role. */
export async function staffGrantJourney(h,source){
 const token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex')
 const actor='deputy'
 h.rememberSession(actor,token)
 await h.db.batch([
  h.db.prepare("INSERT INTO users(id,email,name,created_at) VALUES('deputy','deputy@example.test','Deputy',1)"),
  h.db.prepare("INSERT INTO memberships VALUES('p','deputy','admin')"),
  h.db.prepare("INSERT INTO sessions(token_hash,actor_id,project_id,role,expires_at) VALUES(?,'deputy','p','admin',?)").bind(hash,Date.now()+86400000),
  h.db.prepare("INSERT INTO session_factors(token_hash,user_id,method,verified_at) VALUES(?,'deputy','password',?)").bind(hash,Date.now()),
  h.db.prepare("INSERT INTO project_roles(id,project_id,name,base,permissions_json,created_at,updated_at) VALUES('migrator','p','Migrator','admin','[\"data.import\"]',1,1)")
 ])
 const narrow=()=>h.db.prepare("INSERT INTO member_roles(project_id,user_id,role_key,assigned_at) VALUES('p','deputy','migrator',1)").run()
 const expand=()=>h.db.prepare("DELETE FROM member_roles WHERE project_id='p' AND user_id='deputy'").run()
 const imported=()=>rows(h,"SELECT m.role FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.project_id='p' AND u.email IN ('person-51@harbor.example','person-52@harbor.example') ORDER BY m.role")
 const inspect=(n)=>review(h,'zendesk',source+'\n'.repeat(n),`deputy-export-${n}.json`,actor)
 const staff=plan=>plan.staff.slice(0,2).map(({access,reason})=>[access,reason])
 const held=['held','staff_grant_exceeds_importer']

 await narrow()
 const restricted=await inspect(1)
 assert.deepEqual(staff(restricted.plan),[held,held])
 assert.equal(restricted.plan.decisions.find(row=>row.kind==='identity'&&row.sourceId==='3051').carriedWith,undefined)
 await apply(h,restricted,actor)
 assert.deepEqual(await imported(),[])
 await undo(h,restricted,actor)

 await expand()
 const admin=await inspect(2)
 assert.deepEqual(staff(admin.plan),[['carry',undefined],held])
 await h.call(`${root}/${admin.id}/apply`,{...json({fingerprint:admin.plan.fingerprint}),actor})
 await narrow()
 await h.drain()
 assert.equal((await state(h,admin,actor)).error,'staff_grant_exceeds_importer')
 assert.deepEqual(await imported(),[])
 await expand()
 await h.call(`${root}/${admin.id}/resume`,{...json({}),actor})
 await h.drain()
 assert.equal((await state(h,admin,actor)).state,'completed')
 assert.deepEqual(await imported(),[{role:'operator'}])
 await undo(h,admin,actor)
 assert.deepEqual(await imported(),[])
 assert.equal(h.outbound,0)
}
