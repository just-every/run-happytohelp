import type {Env} from '../../platform/env'
import {inZone,instant} from './scheduled-reply'
import {invalidArgument} from './refusals'

/** When the owner's yes comes too late for the customer, as the agent says it. It lives in the arguments of the held call. The clock alone
 * refuses and withdraws nothing: it changes what the agent and the owner read. */
export const runsOutInput={runs_out_at:{type:'string' as const,maxLength:40,examples:['2026-03-09T22:00:00+01:00'],
 description:'When the owner\'s yes comes too late for the customer, for example because a term of theirs ends tonight: a date and a time with its UTC offset. Give it with ask_owner whenever there is such an hour, and leave it out when there is none. The owner reads it with your words. HappyToHelp sends no reminder itself. Filing this deadline with a Business can email the owner even with no_mail, immediately within 24 hours. Leave the action held if mail is forbidden. It ends nothing: afterwards the approval page tells the owner that the time has passed, and you are asked to write the answer again as things stand then.'}}
/** The instant, or null where the call names none. */
export function runsOutAt(args:Record<string,unknown>):number|null{
 const text=args.runs_out_at
 if(typeof text!=='string'||!instant.test(text))return null
 const at=Date.parse(text),[year,month,day]=text.slice(0,10).split('-').map(Number)
 // A day that the month does not have would become another one.
 return Number.isFinite(at)&&new Date(Date.UTC(year!,month!-1,day)).getUTCDate()===day?at:null
}
export function requireRunsOut(args:Record<string,unknown>){
 if(args.runs_out_at!==undefined&&runsOutAt(args)===null)throw invalidArgument('runs_out_at','a date and time with its UTC offset. Leave it out when no hour makes the yes too late',runsOutInput.runs_out_at.examples[0])
}
export const hasRunOut=(args:Record<string,unknown>,now:number)=>{const at=runsOutAt(args);return at!==null&&now>=at}
/** What the owner reads about the time. It says nothing of the present, because the same words are compared when he answers. */
export async function runsOutItems(env:Env,projectId:string,args:Record<string,unknown>){
 const at=runsOutAt(args)
 return at===null?[]:[`Your manager says that your yes comes too late for the customer after ${await inZone(env,projectId,at)}.`]
}
/** What he reads before he answers, once it has passed. */
export const outOfDate='These words were written before it and may be out of date. Your yes still sends them exactly as they are.',passed='The time your manager gave for this has passed. '+outOfDate
/** For the agent, beside a request that still waits. */
export const runOutNext=(returned:boolean,withdraw:string)=>`The time you gave in runs_out_at has passed, and ${returned?'he said yes but nothing was sent':'he has not answered'}. His yes would still send these words, and his page tells him that they may be out of date. Do not leave them there: take them back with ${withdraw} and the approval_id, read the ticket as it is now, and if an answer is still needed, write it again as things stand now, with a new idempotency_key. Name a new runs_out_at only if there is one.`
