import type {Env} from '../../platform/env'
import {excluded} from '../../modules/outside-desk/follow-up'
import {deskRow} from '../../modules/outside-desk/store'
import {ToolRefusal,type ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {isOwnKeyAgent} from '../../vendor/agent-base/modules/agent-door/own-keys'
import {EARLIER,LIST,READ} from './outside-desk-names'
import {connectedDesk,deskActor,object} from './outside-desk-shared'
import {invalidArgument} from './refusals'
import {seesPeople} from './requester'

const text={type:'string'},flag={type:'boolean'}
export const customerInput={...text,minLength:1,maxLength:320,description:'Freshdesk only, with the owner’s own key. Exact full name or email address instead of a ticket number. Read history.coverage. Ask for the email if the name is ambiguous or the search incomplete.'}
export const historyOutput=object({
 match:{enum:['one','ambiguous','none_seen','need_email']},since:{type:'integer'},limited:flag,coverage:text,
 tickets:{type:'array',items:object({number:text,url:text,subject:text,more_replies:flag,
  replies:{type:'array',description:'Public company replies only, oldest first. Check cut before quoting.',items:object({at:{type:['integer','null']},text,cut:flag})}})},
})

export async function customerHistory(env:Env,ctx:ToolContext,customer:string){
 if(ctx.consent||!isOwnKeyAgent(ctx.agent.id)||!seesPeople(ctx)||![LIST,READ,EARLIER].every(scope=>ctx.scopes.includes(scope)))throw new ToolRefusal('insufficient_scope')
 const actor=await deskActor(env,ctx)
 if(actor.role!=='owner')throw new ToolRefusal('not_found')
 if(!customer.trim()||customer.includes('@')&&!/^[^@\s]+@[^@\s]+$/.test(customer.trim()))throw invalidArgument('customer','a full name or email address','Sam Reed')
 const row=await deskRow(env,actor.projectId)
 if(!row)throw new ToolRefusal('no_desk_connected')
 if(row.vendor!=='freshdesk')throw invalidArgument('customer','available only with a connected Freshdesk')
 const desk=await connectedDesk(env,row)
 await excluded(env,row,[],desk.generation)
 return desk.customerHistory!(customer,numbers=>excluded(env,row,numbers,desk.generation))
}
