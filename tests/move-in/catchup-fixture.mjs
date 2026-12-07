import assert from 'node:assert/strict'
import {mkdtemp,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {packZendesk} from '../../scripts/pack-zendesk-offline.mjs'

// Seven closed tickets, seven requesters and 102 public comments, one carrying
// attachment metadata: the shape of ChargeDesk's held remainder. Content is synthetic.
const stamp='2024-01-01T00:00:00Z',counts=[10,12,13,14,15,17,21]
export const heldKiB=[147,180,213,215,290,317,578]
const bytes=value=>Buffer.byteLength(JSON.stringify(value))
export const person=id=>({id,role:'end-user',name:`Synthetic ${id}`,email:`synthetic-${id}@example.test`,created_at:stamp,updated_at:stamp})

export function ticket(id,count,size=0){
 const requester=person(501+id)
 const comments=Array.from({length:count},(_,index)=>{
  const body=`Synthetic message ${id}/${index+1}. `
  return {id:id*100+index,author_id:requester.id,public:true,body,plain_body:body,created_at:new Date(Date.parse(stamp)+index*1000).toISOString()}
 })
 const result={id,requester_id:requester.id,subject:`Synthetic ticket ${id}`,status:'closed',priority:'normal',created_at:stamp,
  updated_at:comments.at(-1).created_at,via:{channel:'email'},comment_count:comments.length,comments}
 if(id===7806)comments[0].attachments=[{id:6201,file_name:'packing-slip.txt',content_type:'text/plain',size:1200}]
 if(size){
  const extra=size-bytes({ticket:result});assert.ok(extra>=0)
  const each=Math.floor(extra/(2*count)),remainder=extra%(2*count)
  for(const [index,comment] of comments.entries()){
   const pad='Synthetic history '.repeat(Math.ceil((each+1)/18))
   comment.body+=pad.slice(0,each+Number(index*2<remainder))
   comment.plain_body+=pad.slice(0,each+Number(index*2+1<remainder))
  }
  assert.equal(bytes({ticket:result}),size)
 }
 return result
}
/** `sized` gives each ticket the held record's real size in KiB. */
export const heldTickets=(sized=false)=>counts.map((count,index)=>ticket(7800+index,count,sized?heldKiB[index]*1024:0))

let folder
/** Pack through the shipped offline packer; `prefix` changes only file names and provenance. */
export async function pack(prefix,tickets){
 folder??=await mkdtemp(join(tmpdir(),'catchup-fixture-'))
 const files=[{kind:'user',path:`${prefix}-users.json`},{kind:'ticket',path:`${prefix}-tickets.json`}]
 await writeFile(join(folder,files[0].path),JSON.stringify({users:tickets.map(row=>person(row.requester_id))}))
 await writeFile(join(folder,files[1].path),JSON.stringify({tickets}))
 const manifest=join(folder,`${prefix}.json`)
 await writeFile(manifest,JSON.stringify({format:'happytohelp-zendesk-offline-v1',files}))
 return packZendesk(manifest)
}
