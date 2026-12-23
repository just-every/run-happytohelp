import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {startApp} from '../../journeys/kit/app.mjs'
import {memberFor,issueGrant,signInLink,SigninRefusal} from '../../../scripts/hosted-signin/grant.mjs'
import {hostedD1} from '../../../scripts/installer/hosted-d1.mjs'
import {deployedEnvironment} from '../../../scripts/hosted-signin/deployment.mjs'
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// An installation that sends nothing: every request that would send refuses in words, no mail
// provider is ever contacted, and a grant written the way scripts/hosted-signin.mjs writes it
// admits exactly the named owner through the same door an emailed link uses. Nothing is faked
// but the network, which is not reached.
export async function mailOffJourney(){
 const provider=[],app=await startApp({bindings:{APP_ORIGIN:'https://app.example'},outbound:async request=>{provider.push(request.url);return new Response('unexpected',{status:500})}})
 try{
  const identity=(path,body,headers)=>app.call('/api/identity'+path,{body,headers})
  const workspace=await app.seedWorkspace('off'),owner='owner-off@example.test'
  // Asking for a link refuses; it never answers "check your inbox".
  const asked=await identity('/magic-link',{email:owner})
  assert.equal(asked.status,503);assert.match(asked.data.error,/Outbound email is off for this installation/)
  // It names the command run below and whom else to ask, and answers an address nobody has here the same.
  assert.match(asked.data.error,/node scripts\/hosted-signin\.mjs.*your agent.*somebody else installed it, ask that person/)
  assert.ok(!asked.data.error.includes(owner))
  assert.deepEqual((await identity('/magic-link',{email:'nobody@example.test'})).data,asked.data)
  const reset=await identity('/forgot-password',{email:owner})
  assert.equal(reset.status,503);assert.match(reset.data.error,/Outbound email is off for this installation/)
  assert.equal((await app.call('/api/identity/sign-in-options')).data.mailMode,'unavailable')

  // The grant: the workspace's single owner, one use, only its hash stored.
  const member=await memberFor(app.db,{project:workspace.projectId})
  assert.equal(member.email,owner)
  // Run bare, as rer prints it, the command takes the installation's one owner and the checkout's one deployed environment.
  assert.deepEqual(await memberFor(app.db,{}),member)
  await assert.rejects(memberFor(app.db,{project:workspace.projectId,email:owner}),SigninRefusal)
  const script=fileURLToPath(new URL('../../../scripts/hosted-signin.mjs',import.meta.url))
  for(const selector of ['--project','--email']){
   const result=spawnSync(process.execPath,[script,'--environment','production',selector,''],{env:{},encoding:'utf8'})
   assert.equal(result.status,2,result.stderr)
   assert.equal(result.stdout,'')
  }
  const checkout=await mkdtemp(join(tmpdir(),'hth-signin-'))
  try{
   await assert.rejects(deployedEnvironment(checkout),/no deployment record/)
   await mkdir(join(checkout,'.rer/deploy'),{recursive:true})
   const appRecord=environment=>JSON.stringify({version:1,kind:'rer-deploy-owner-state',environment})
   await writeFile(join(checkout,'.rer/deploy/production.json'),appRecord('production'))
   await writeFile(join(checkout,'.rer/deploy/production.secrets.env'),'')
   assert.equal(await deployedEnvironment(checkout),'production')
   const sitePath=join(checkout,'.rer/deploy/site-production.json')
   await writeFile(sitePath,JSON.stringify({version:1,kind:'rer-deploy-site-receipt',worker:'happytohelp-production--site'}))
   assert.equal(await deployedEnvironment(checkout),'production')
   await writeFile(sitePath,'{')
   await assert.rejects(deployedEnvironment(checkout),SigninRefusal)
   await writeFile(sitePath,appRecord('site-production'))
   await assert.rejects(deployedEnvironment(checkout),/production, site-production/)
   await rm(sitePath)
   await writeFile(join(checkout,'.rer/deploy/staging.json'),appRecord('staging'))
   await assert.rejects(deployedEnvironment(checkout),/production, staging\. Name one with --environment/)
  }finally{await rm(checkout,{recursive:true,force:true})}
  await assert.rejects(memberFor(app.db,{email:'operator-off@example.test'}),SigninRefusal)
  await assert.rejects(memberFor(app.db,{email:'nobody@example.test'}),SigninRefusal)
  const grant=await issueGrant(app.db,member),link=new URL(signInLink(app.origin,grant.token))
  assert.equal(link.pathname,'/login/magic');assert.equal(new URLSearchParams(link.hash.slice(1)).get('token'),grant.token)
  const stored=await app.sql('SELECT token_hash,email,consumed_at FROM magic_signins')
  assert.deepEqual(stored.map(row=>row.token_hash),[createHash('sha256').update(grant.token).digest('hex')])
  const entered=await identity('/magic-link/consume',{token:grant.token})
  assert.equal(entered.status,200);assert.equal(entered.data.signedIn,true)
  const session=await app.call('/api/identity/session',{headers:{Cookie:entered.headers.get('set-cookie').split(';')[0]}})
  assert.equal(session.data.id,workspace.users.owner);assert.equal(session.data.projectId,workspace.projectId)
  assert.equal((await identity('/magic-link/consume',{token:grant.token})).status,400)

  // The same grant through scripts/hosted-signin.mjs's transport, D1's REST query API, faked only at Cloudflare's edge:
  // like the new company's account on the 12ui walk, it refuses a {batch} body with 7500 and runs a {sql,params} one.
  const sent=[],edge=async(url,init)=>{
   const body=JSON.parse(init.body);sent.push(Object.keys(body).sort().join(','))
   if(typeof body.sql!=='string')return Response.json({success:false,errors:[{code:7500,message:'No SQL statements were provided.'}],messages:[],result:null},{status:400})
   return Response.json({success:true,errors:[],messages:[],result:[await app.db.prepare(body.sql).bind(...body.params).all()]})
  }
  const rest=hostedD1({accountId:'a'.repeat(32),databaseId:'00000000-0000-4000-8000-000000000000',token:'synthetic-token',fetch:edge})
  const hosted=await issueGrant(rest,await memberFor(rest,{email:owner}))
  assert.ok(sent.length>=3);assert.ok(sent.every(keys=>keys==='params,sql'),'every sign-in statement is a single query')
  assert.equal((await identity('/magic-link/consume',{token:hosted.token})).data.signedIn,true)

  // A role that changed after the lookup writes no grant.
  await app.db.prepare("UPDATE memberships SET role='operator' WHERE project_id=? AND user_id=?").bind(workspace.projectId,workspace.users.owner).run()
  await assert.rejects(issueGrant(app.db,member),SigninRefusal)
  await assert.rejects(memberFor(app.db,{}),/no workspace owner yet/)
  assert.deepEqual(provider,[]);assert.deepEqual(app.requests,[])
 }finally{await app.close()}
}
