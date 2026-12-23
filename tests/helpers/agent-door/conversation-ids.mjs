import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

const read='happytohelp.conversations.read'

/** An agent that holds another name of a ticket is told which ticket it is, and nothing of one it may not see. */
export async function conversationIds({app,call,owner,foreign}){
 const {id,last_message_id:message}=await app.first(`SELECT id,last_message_id FROM conversations c WHERE project_id=? AND last_message_id IS NOT NULL AND length(id)=36
  AND NOT EXISTS(SELECT 1 FROM conversations o WHERE o.id<>c.id AND substr(o.id,1,8)=substr(c.id,1,8)) ORDER BY created_at LIMIT 1`,owner.projectId)
 const refused=async(name,args)=>{const answer=await call(name,args);return answer.error??answer}
 const number=id.slice(0,8).toUpperCase()
 for(const [given,what] of [['#'+number,/number people see/],[number.toLowerCase(),/number people see/],[message,/message's id/]]){
  const answer=await refused(read,{id:given})
  assert.deepEqual([answer.code,answer.conversation_id],['not_found',id],JSON.stringify(answer))
  assert.match(answer.reason,what)
 }
 const reply=await refused('happytohelp.conversations.reply',{id:message,content:'Not sent.',revision:0,last_message_id:null,idempotency_key:randomUUID()})
 assert.deepEqual([reply.code,reply.conversation_id],['not_found',id],JSON.stringify(reply))
 // One that is not there and one of another workspace read the same.
 const missing=await refused(read,{id:'#00000000'})
 assert.match(missing.reason,/^id: no ticket you can read has this id\. Use id from a row of happytohelp\.conversations\.list/)
 assert.equal('conversation_id' in missing,false)
 for(const given of [foreign,'#'+foreign.slice(0,8).toUpperCase()])assert.deepEqual((({reason,conversation_id})=>({reason,conversation_id}))(await refused(read,{id:given})),{reason:missing.reason,conversation_id:undefined})
 // A wrong name for the argument is answered with the right one.
 const named=await refused(read,{conversation_id:id})
 assert.equal(named.code,'invalid_arguments')
 assert.match(named.reason,/\bid\b/)
 const [argument]=named.arguments.filter(row=>row.argument==='id')
 assert.match(argument.accepted,/happytohelp\.conversations\.list/,JSON.stringify(named))
}
