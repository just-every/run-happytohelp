import type {Vendor} from '../../modules/outside-desk/contract'
import {statusWord,type Plan} from '../../modules/outside-desk/answer-status'
import {validateSchema} from '../../vendor/agent-base/modules/agent-door/json-schema'
import {invalidArgument} from './refusals'

export interface Reminder {what:string;by:string|null}
export const planInput={
 then:{enum:['solved','pending','open','unchanged'],description:'Choose solved for a complete answer (Resolved in Freshdesk), pending when waiting for the customer, or open when the team needs to act. Only on a finished Freshdesk ticket choose unchanged for one follow-up with the owner’s explicit approval. No other finished ticket takes a reply.'},
 owed:{type:['object','null'],description:'One private reminder for new work the company promises in these words, including a refund after a return or a call. Include any condition and amount. Use null for no new promise. Earlier reminders stand separately. Never include secrets. After confirmation the owner and this agent can check it through seven days after the date (UTC), up to 90 days from the reply, or 30 days without a date. Keep longer commitments separately.',
  properties:{what:{type:'string',minLength:3,maxLength:300,description:'Specific work, amount, timing and condition, even if nothing is due yet.'},
   by:{type:['string','null'],format:'date',description:'An agreed calendar date (YYYY-MM-DD), or null. Put relative deadlines in what.'}},required:['what','by'],additionalProperties:false},
}

export function validReminder(value:unknown):value is Reminder|null{
 if(value===null)return true
 if(!validateSchema(planInput.owed,value))return false
 const {what}=value as Reminder
 return what.trim().length>=3&&!/[\r\n\0]/.test(what)
}
export function requirePlan(args:Record<string,unknown>,finished:boolean){
 if(!args.then||finished&&args.then!=='unchanged'||!finished&&args.then==='unchanged'&&!args.legacy_revision)
  throw invalidArgument('then',finished?'only unchanged for this finished Freshdesk follow-up':'solved, pending or open for this answer')
 if(!validReminder(args.owed))throw invalidArgument('owed','one line describing the new promise and an optional date, or null',{what:'Call the carrier within two working days',by:null})
}
export const reminderLine=(owed:Reminder)=>owed.what+(owed.by?' · due '+owed.by:'')
/** An older approval must reproduce the exact summary it was given. */
export function planLines(args:Record<string,unknown>,vendor:Vendor){
 if(!args.then)return []
 const plan=args.then as Plan,owed=args.owed as Reminder|null
 return [args.finished?'Finished in Freshdesk · one follow-up only. No status change requested.':
  plan==='unchanged'?'No status change requested.':'Request '+statusWord(vendor,plan)+' in '+(vendor==='zendesk'?'Zendesk':'Freshdesk')+' with this reply.',
  owed?'New promise to check · '+reminderLine(owed):'No new reminder. Earlier promises still need checking.']
}

/** The reminder is a proposed date, not a send deadline or proof that a
 * condition has been met. An undated "today" can go stale overnight too. */
export function recheck(asked:string|null,by:string|null,now:number){
 const today=new Date(now).toISOString().slice(0,10)
 if(by&&by<today)return 'The proposed date is before today (UTC). Check the timing before sending.'
 if(!asked||!Number.isFinite(Date.parse(asked)))return 'Request time unavailable. Check dates and records before sending.'
 if(asked.slice(0,10)<today)return 'Earlier request. Check dates, conditions and current records before sending.'
 return null
}
