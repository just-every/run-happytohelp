import assert from 'node:assert/strict'

const staged=new Map()

async function roster({request,origin,cookie}){
 const read=async path=>{
  const response=await request(origin+path,{headers:{Origin:origin,Cookie:cookie}})
  assert.ok(response.ok,'Native import witness could not read the workspace')
  return response.json()
 }
 const {projectId}=await read('/api/identity/session')
 return (await read(`/api/management/projects/${projectId}/agents`)).data
}

export async function afterStep(input){
 const {step,args,phase,result,origin,email,tool}=input
 if(!step.id.startsWith('import-'))return
 const key=`${origin}/${phase}`,people=await roster(input)
 if(step.id==='import-upload'){
  const records=Buffer.from(args.base64,'base64').toString('utf8').trim().split('\n').map(line=>JSON.parse(line))
  const sponsor=people.find(person=>person.email===email),staffEmail=records[0].user.email
  assert.equal(sponsor?.role,'owner')
  assert.ok(!people.some(person=>person.email===staffEmail))
  assert.equal(result.complete,true)
  assert.equal(result.bundleSha256,args.bundleSha256)
  staged.set(key,{sponsorId:sponsor.id,staffEmail,identitySourceId:String(records[1].identity.id),sponsorSourceId:String(records[2].user.id)})
  return
 }
 const witness=staged.get(key)
 assert.ok(witness,'The native import witness must follow its real staged upload')
 const sponsor=people.filter(person=>person.email===email),staff=people.filter(person=>person.email===witness.staffEmail)
 assert.deepEqual(sponsor.map(({id,role})=>({id,role})),[{id:witness.sponsorId,role:'owner'}])
 if(step.id==='import-plan'){
  assert.equal(staff.length,0)
  assert.ok(result.unmapped.some(item=>item.sourceId===witness.sponsorSourceId&&item.reasons.includes('staff_existing_identity_held')))
  assert.ok(!result.unmapped.some(item=>item.kind==='identity'&&item.sourceId===witness.identitySourceId))
 }else if(step.id==='import-undo'){
  assert.equal(result.job.state,'undone')
  assert.equal(staff.length,0)
  staged.delete(key)
 }else{
  assert.equal(result.job.state,'completed')
  assert.equal(staff.length,1)
  assert.equal(staff[0].role,'admin')
  assert.ok(!staff[0].pending)
  if(step.id==='import-status')assert.ok(!result.unmapped.some(item=>item.kind==='identity'&&item.sourceId===witness.identitySourceId))
  if(step.id==='import-apply'&&phase==='autonomous'){
   const repeated=await tool(step.tool,args)
   assert.equal(repeated.result?.isError,false)
   assert.equal(repeated.result.structuredContent.job.id,result.job.id)
   assert.deepEqual(await roster(input),people)
  }
 }
}

export default async function(){assert.equal(staged.size,0,'Completed import phases must release their test witnesses')}
