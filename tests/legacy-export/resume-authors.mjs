import assert from 'node:assert/strict'

// The two copies start with identical refs. A new ticket gets a fresh random
// ref in each copy. Check every row against the fixture, including the old
// author's exact ref on the new reply. Replay in one store stays byte-exact.
export function assertResumeAuthors(before,whole,resumed,{projectId,conversation,customer,reply,newContact,newConversation,newMessage}){
  const prior=before.find(row=>row.conversation_id===conversation&&row.contact_id===customer&&row.message_id!==null)
  assert.ok(prior)
  const used=new Set(before.map(row=>row.ref))
  const sorted=rows=>rows.slice().sort((a,b)=>JSON.stringify([a.conversation_id,a.message_id]).localeCompare(JSON.stringify([b.conversation_id,b.message_id])))
  for(const rows of [whole,resumed]){
    const ref=rows.find(row=>row.message_id===newMessage)?.ref
    assert.match(ref,/^[0-9a-f]{32}$/)
    assert.ok(!used.has(ref),'the new ticket has an independent reference in each copy')
    used.add(ref)
    const fresh={project_id:projectId,conversation_id:newConversation,contact_id:newContact,ref}
    assert.deepEqual(sorted(rows),sorted([
      ...before,{...prior,message_id:reply},
      {...fresh,message_id:null},{...fresh,message_id:newMessage},
    ]))
  }
}
