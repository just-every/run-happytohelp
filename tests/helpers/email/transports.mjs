import assert from 'node:assert/strict'
import {recipients,replyTo,message} from './app.mjs'

// The same customer's real reply is sent through each supported HTTPS transport.
export async function transportsJourney(m,id){
 const {app,mail,operator}=m
 let customerMail=null
 for(const provider of ['sendgrid','resend','cloudflare']){
  await app.configure({EMAIL_PROVIDER:provider,EMAIL_API_KEY:'fixture-key',EMAIL_ACCOUNT_ID:'a'.repeat(32)})
  const upload=await app.ok(`/api/conversations/${id}/media`,{raw:true,headers:{...operator,'Content-Type':'text/plain','X-Filename':provider+'-label.txt'},body:'Retained return label'})
  // Two team replies in a row, before the customer writes back.
  const reply=async(localId,content,mediaIds=[])=>{
   const head=await app.first('SELECT revision,last_message_id FROM conversations WHERE id=?',id),before=mail.sent.length
   const sent=await app.ok(`/api/conversations/${id}/messages`,{headers:operator,body:{localId,content,mediaIds,expectedRevision:head.revision,expectedLastMessageId:head.last_message_id}})
   const deliveries=()=>app.sql('SELECT state FROM email_deliveries WHERE id LIKE ?',`message:${sent.message.id}:%`)
   await app.until(async()=>{const rows=await deliveries();return rows.length&&rows.every(row=>row.state==='sent')},{message:provider+' acceptance'})
   const wires=mail.sent.slice(before).filter(entry=>JSON.stringify(entry.body).includes(content))
   assert.ok(wires.length>0)
   const copy=recipient=>{const wire=wires.find(entry=>recipients(entry.body).includes(recipient));return wire&&{wire,threading:wire.body.headers||{}}}
   return {sent,wires,copy,toCustomer:copy('requester@example.com').wire,threading:copy('requester@example.com').threading}
  }
  const header=(threading,name)=>Object.entries(threading).find(([key])=>key.toLowerCase()===name)?.[1]
  const first=await reply('protocol-'+provider,'Replacement transport '+provider,[upload.id])
  for(const wire of first.wires){assert.equal(wire.body.attachments[0].content,Buffer.from('Retained return label').toString('base64'));assert.ok(replyTo(wire.body));assert.ok(recipients(wire.body).length)}
  const second=await reply('protocol-again-'+provider,'Second transport '+provider)
  for(const {threading}of[first,second]){
   assert.match(threading['In-Reply-To']||'',/^<[^<>\s]+>$/,provider+' reply carries In-Reply-To')
   assert.equal(threading.References,threading['In-Reply-To'],provider+' reply carries References')
  }
  // The reply threads under the customer's own latest mail, not a copy of it sent to another participant.
  if(customerMail)assert.equal(first.threading['In-Reply-To'],customerMail,provider+' reply names the customer\'s latest mail')
  // Cloudflare assigns every Message-ID itself and rejects a supplied one.
  if(provider==='cloudflare')for(const wire of first.wires)assert.equal(header(wire.body.headers||{},'message-id'),undefined)
  // A second reply in a row names, for each recipient, mail that recipient received: their copy of the first
  // reply where it carried our Message-ID, otherwise the same mail the first reply named (Cloudflare).
  for(const wire of second.wires)for(const recipient of recipients(wire.body)){
   const earlier=first.copy(recipient)
   assert.ok(earlier,provider+' first reply reached '+recipient)
   assert.equal((wire.body.headers||{})['In-Reply-To'],header(earlier.threading,'message-id')??earlier.threading['In-Reply-To'],provider+' second reply in a row to '+recipient+' names mail they received')
  }
  const address=replyTo(first.toCustomer.body)
  await m.email(message({id:'back-'+provider,to:address,from:'requester@example.com',text:'Thanks for the '+provider+' update.'}),{from:'requester@example.com',to:address})
  assert.equal((await m.admitted('back-'+provider)).conversation_id,id)
  customerMail=`<back-${provider}>`
  // The incoming customer reply can legitimately enqueue a separate notice.
  // Redelivering this admitted operator message must never send its answer twice.
  await m.replay(first.sent.message)
  assert.equal(mail.sent.filter(entry=>JSON.stringify(entry.body).includes('Replacement transport '+provider)).length,first.wires.length)
 }
 await app.configure({EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'fixture-resend'})
}
