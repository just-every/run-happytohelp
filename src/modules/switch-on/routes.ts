import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {Actor,AppEnv} from '../../platform/env'
import {scope} from '../management/common'
import {requireReportPermission} from '../reports/permission'
import {withHandling} from './handling/index'
import {readSwitchOn} from './read'
import {proposalSources} from './sources'
import {readSwitchedOn} from './switched-on'
import {ruleForMentions} from '../../edition/agent-door/money-rule'
import {replyPermission} from '../../edition/agent-door/reply-permission'
import {views,type View} from './turns-sql'
import {clearOutside,recordOutside} from './write'

const whole=(value:string|undefined,fallback:number,max:number)=>{
 const number=value===undefined?fallback:Number(value)
 if(!Number.isInteger(number)||number<1||number>max)throw new HTTPException(400,{message:'Choose a whole number in range'})
 return number
}
export const switchOn=new Hono<AppEnv>()
switchOn.get('/projects/:projectId/switch-on',async c=>{
 const actor=await scope(c)
 await requireReportPermission(c,actor,'reports.view')
 const view=c.req.query('view')??'looked'
 if(!Object.hasOwn(views,view))throw new HTTPException(400,{message:'Unknown view'})
 const now=Date.now(),report=await readSwitchOn(c.env,actor.projectId,actor.id,{days:whole(c.req.query('days'),14,90),view:view as View,page:whole(c.req.query('page'),1,10000)},now)
 return c.json(await withHandling(c.env,actor.projectId,actor.id,report,now))
})
/** What would leave if sending were on, by the policy in force. */
switchOn.get('/projects/:projectId/switch-on/on',async c=>{
 const actor=await scope(c)
 await requireReportPermission(c,actor,'reports.view')
 const manager={origin:String(c.env.APP_ORIGIN),agent:{id:'',name:'',specialist:'support agent'}},[{state},rule]=await Promise.all([replyPermission(c.env,manager),ruleForMentions(c.env,manager,'known')])
 return c.json(await readSwitchedOn(c.env,actor.projectId,actor.id,state,!!rule,whole(c.req.query('days'),14,90)))
})
/** Where the reply the manager would have sent has its dates, amounts, numbers and payments from. */
switchOn.get('/projects/:projectId/switch-on/:messageId/sources',async c=>{
 const actor=await scope(c)
 await requireReportPermission(c,actor,'reports.view')
 const sources=await proposalSources(c.env,actor as Actor,c.req.param('messageId'))
 if(!sources)throw new HTTPException(404,{message:'This message is unavailable. Your access or the ticket may have changed.'})
 return c.json(sources)
})
/** A person says what happened outside HappyToHelp to one customer message, or takes that back with null. */
switchOn.put('/projects/:projectId/switch-on/:messageId/outside',async c=>{
 const actor=await scope(c)
 await requireReportPermission(c,actor,'conversations.reply')
 const {state}=await c.req.json<{state:unknown}>().catch(()=>({state:undefined})),turn={projectId:actor.projectId,userId:actor.id,messageId:c.req.param('messageId')}
 if(state!==null&&state!=='answered'&&state!=='not_answered')throw new HTTPException(400,{message:'Say whether the customer was answered'})
 if(!await(state===null?clearOutside(c.env,turn):recordOutside(c.env,turn,{state},'person')))throw new HTTPException(404,{message:'This message is unavailable. Your access or the ticket may have changed.'})
 return c.json({recorded:state})
})
