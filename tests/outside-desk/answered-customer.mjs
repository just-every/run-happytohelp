import assert from 'node:assert/strict'

/** Starting with the customer's name alone, find what we told them on finished
 * tickets. Never infer the requester from text, or combine two people's replies. */
export async function answeredCustomer({app,played,call,look,make}){
 const read=(customer,key=look)=>call(key,'outside_desk.read',{customer})
 const {name,email}=played.ticket(7).customer,other=played.ticket(8).customer
 const start=played.asked.length,privateNote='Check with the warehouse before offering a voucher.'
 played.staffAnswers(7,privateNote,{public:false})
 played.staffAnswers(47,'Use the code before Friday.')
 played.moves(27)
 try{
  const replies=[7,47].map(n=>[String(n),played.ticket(n).comments.slice(1).filter(c=>c.public).map(c=>c.text)])
  const check=async customer=>{
   const {history}=await read(customer)
   assert.equal(history.match,'one')
   assert.deepEqual(history.tickets.map(t=>[t.number,t.replies.map(r=>r.text)]).sort(),[...replies].sort())
   assert.ok(!JSON.stringify(history).includes(privateNote))
  }
  await check(name.toUpperCase())
  assert.deepEqual(new Set(played.asked.slice(start).flatMap(r=>r.ticketIds)),new Set([7,47]))
  played.renameCustomer(8,name)
  const at=played.asked.length,{history}=await read(name)
  assert.equal(history.match,'ambiguous')
  assert.deepEqual(history.tickets,[])
  assert.ok(!JSON.stringify(history).includes(other.email))
  assert.ok(played.asked.slice(at).every(r=>!r.ticketIds.length))
  await check(email)
  assert.deepEqual((await read('Unknown Customer')).history.tickets,[])
  const limited=await make('look')
  await app.sql("UPDATE agent_door_installer_grants SET scopes=(SELECT json_group_array(value) FROM json_each(scopes) WHERE value<>'happytohelp.people.read') WHERE id=?",limited.id)
  const before=played.asked.length
  assert.equal((await read(email,limited)).refused,'insufficient_scope')
  assert.equal(played.asked.length,before)
  assert.ok(played.asked.slice(start).every(r=>r.method==='GET'))
 }finally{played.renameCustomer(8,other.name);played.moves(27,false)}
}
