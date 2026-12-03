import {createHash,randomInt,randomUUID} from 'node:crypto'

const sha=bytes=>createHash('sha256').update(bytes).digest('hex')

/** A Zendesk admin with verified identity and a second record attempting to
 * import the existing sponsor's address. Both formats are documented exports. */
export function importPhaseFixture({email,now}){
 const staffEmail=`import-${randomUUID()}@example.test`,id=randomInt(10_000_000,90_000_000),createdAt=new Date(now-86_400_000).toISOString()
 const admin=(sourceId,name,address)=>({user:{id:sourceId,name,email:address,role:'admin',active:true,suspended:false,verified:true,shared:false,shared_agent:false,role_type:null,custom_role_id:null,only_private_comments:false,ticket_restriction:null,restricted_agent:false,created_at:createdAt,updated_at:createdAt}})
 const identity=(sourceId,userId,address)=>({identity:{id:sourceId,user_id:userId,type:'email',value:address,verified:true,primary:true}})
 const source=[
  admin(id,'Imported conformance administrator',staffEmail),identity(id+2,id,staffEmail),
  admin(id+1,'Conflicting conformance sponsor',email),identity(id+3,id+1,email)
 ]
 const bytes=Buffer.from(source.map(record=>JSON.stringify(record)).join('\n')+'\n'),hash=sha(bytes)
 return {bundleSha256:hash,totalBytes:bytes.length,base64:bytes.toString('base64')}
}
