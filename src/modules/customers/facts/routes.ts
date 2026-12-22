import {Hono,type Context} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {Actor,AppEnv} from '../../../platform/env'
import {ticketScopeSql} from '../../access/ticket-scope'
import {auditStatement,requestSource} from '../../audit/record'
import {scope} from '../../management/common'
import {getTicket,ticketAuthority,ticketReadAccess} from '../../tickets/model'
import {parseFactId} from './model'
import {customerFacts,listFacts,waitingForAddress} from './read'
import {changeFact,removeFact,type FactChange} from './write'

/** What a teammate sees and does with facts from other tools. Agents record them through the agent door. */
export const factRoutes=new Hono<AppEnv>()
const inTicket=20,everything=2000,pageSize=50

// Follows the ticket: whoever may read it may read what tools said about its customer.
factRoutes.get('/projects/:projectId/conversations/:conversationId/facts',async c=>{
 const actor=await scope(c) as Actor,ticket=await getTicket(c.env,actor,c.req.param('conversationId'))
 const manage=(await ticketReadAccess(c.env,actor)).permissions.has('contacts.manage')
 const [read,waiting]=await Promise.all([customerFacts(c.env,actor.projectId,ticket.contact_id,inTicket),waitingForAddress(c.env,actor.projectId,ticket.contact_id,inTicket)])
 return c.json({data:{...read,waiting,customer_id:ticket.contact_id,manage}})
})
/** Everything held about one customer, also for answering their request for access. */
factRoutes.get('/projects/:projectId/contacts/:contactId/facts',async c=>{
 const actor=await scope(c) as Actor
 return c.json({data:{...await customerFacts(c.env,actor.projectId,c.req.param('contactId'),everything),waiting:await waitingForAddress(c.env,actor.projectId,c.req.param('contactId'),everything),customer_id:c.req.param('contactId'),manage:true}})
})
/** Facts no customer has yet. */
factRoutes.get('/projects/:projectId/facts/waiting',async c=>{
 const actor=await scope(c) as Actor
 const rows=await listFacts(c.env,actor.projectId,{show:'waiting'},{limit:pageSize+1,userId:actor.id,conversationScope:ticketScopeSql('?')})
 return c.json({data:rows.slice(0,pageSize).map(({view,waiting,email})=>({...view,waiting,email})),more:rows.length>pageSize})
})

async function writer(c:Context<AppEnv>,action:string){
 const actor=await scope(c) as Actor,ref=parseFactId(c.req.param('factId')!)
 if(!ref)throw new HTTPException(404,{message:'This fact is no longer here'})
 const source=requestSource(c),guard=await ticketAuthority(c.env,actor,{sessionHash:c.get('sessionHash'),source},'contacts.manage')
 return {actor,ref,options:{guard,after:[auditStatement(c.env.DB,{projectId:actor.projectId,category:'data',action,actor:{type:'user',id:actor.id},source,target:{type:'customer_fact',id:ref.key}},Date.now(),{sql:'changes()>0',params:[]})]}}
}
factRoutes.patch('/projects/:projectId/facts/:factId',async c=>{
 const body=await c.req.json<{told?:unknown;customer_id?:unknown}>().catch(()=>null)
 let change:FactChange
 if(typeof body?.told==='boolean'&&body.customer_id===undefined)change={told:body.told}
 else if(body?.told===undefined&&(body?.customer_id===null||typeof body?.customer_id==='string'))change={customer:body.customer_id}
 else throw new HTTPException(400,{message:'Give either told or customer_id'})
 const {actor,ref,options}=await writer(c,'told' in change?'customer_fact.told':'customer_fact.matched')
 await changeFact(c.env,actor,ref,change,options)
 return c.json({ok:true})
})
factRoutes.delete('/projects/:projectId/facts/:factId',async c=>{
 const {actor,ref,options}=await writer(c,'customer_fact.removed')
 await removeFact(c.env,actor.projectId,ref.key,options)
 return c.json({ok:true})
})
