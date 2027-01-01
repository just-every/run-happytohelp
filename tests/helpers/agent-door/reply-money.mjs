import assert from 'node:assert/strict'
import {autonomousPolicy} from '../../../src/vendor/agent-base/modules/agent-door/conformance/crypto.mjs'
import {shop} from './ask-owner.mjs'

/** An adopted Business policy still governs customer mail. Only the owner's
 * separate choice lets a refund promise use it, and a narrower rule prevails. */
export async function replyMoneyJourney(t){
 const {person,f,call,write,args,mailed}=await shop(t)
 const policy=(extra=[])=>({...autonomousPolicy(),rules:[...autonomousPolicy().rules,
  {id:'mail',class:'external',do:'autonomous'},{id:'old',class:'money',counterparty:'known',do:'autonomous'},...extra]})
 const version=async()=>(await person('/agents')).data.split('id="reply-money"')[1].match(/name="revision"[^>]+value="&quot;([^&]+)&quot;"/)[1]
 const save=(yes,revision)=>person('/agents/api/reply-money',{yes,revision})
 const offer='We will refund $36 to the original card.'
 const send=async (name,ask)=>call('happytohelp.conversations.reply',await args(await write(name),offer,ask,'decides'))
 await f.advanceRevision(policy())
 assert.ok((await send('kim')).approval)
 const before=await version()
 assert.equal((await save('allow',before)).status,200)
 assert.ok((await send('jo')).content?.message)
 assert.equal(await mailed(offer),1)
 assert.ok((await send('drew','No order found.')).approval)
 await f.advanceRevision(policy([{id:'mentions',class:'money',seed:'happytohelp',do:'approval',approver:['role:owner'],wait:'P1D'}]))
 assert.ok((await send('ren')).approval)
 await f.advanceRevision(policy([{id:'small',class:'money',do:'autonomous',max:{amount:10,currency:'USD'}}]))
 assert.ok((await send('alex')).approval)
 await f.advanceRevision(policy())
 assert.equal((await save('ask',await version())).status,200)
 assert.equal((await save('allow',before)).status,409)
 assert.ok((await send('lee')).approval)
 assert.equal(await mailed(offer),1)
}
