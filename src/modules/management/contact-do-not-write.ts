import {Hono,type Context} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {Actor,AppEnv} from '../../platform/env'
import {requestSource} from '../audit/record'
import {changeDoNotWrite} from '../customers/do-not-write'
import {ticketAuthority} from '../tickets/model'
import {scope} from './common'
import {person} from './dashboard-data'

/** A teammate marks a person who asked not to be written to, from the message that says so, or
 * takes the mark back. */
export const contactDoNotWrite=new Hono<AppEnv>()
const path='/projects/:projectId/contacts/:contactId/do-not-write'
async function change(c:Context<AppEnv>,messageId:string|null){
 const actor=await scope(c) as Actor,contactId=c.req.param('contactId')!
 const guard=await ticketAuthority(c.env,actor,{sessionHash:c.get('sessionHash'),source:requestSource(c)},'contacts.manage')
 await changeDoNotWrite(c.env,actor,{contactId,messageId,by:{type:'user',id:actor.id},source:requestSource(c),guard})
 return c.json({data:person(await c.env.DB.prepare('SELECT * FROM contacts WHERE project_id=? AND id=?').bind(actor.projectId,contactId).first())})
}
contactDoNotWrite.put(path,async c=>{
 const messageId=(await c.req.json<{message_id?:unknown}>()).message_id
 if(typeof messageId!=='string'||!messageId||messageId.length>200)throw new HTTPException(400,{message:'Choose the message that asks not to be written to'})
 return change(c,messageId)
})
contactDoNotWrite.delete(path,c=>change(c,null))
