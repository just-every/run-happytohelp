import type {Env} from '../../platform/env'
import {moneyIn} from '../conversations/money/ticket'
import {ApiError} from './errors'

const ways='Send it from the inbox, or let the company\'s agent send it, which asks the owner.'
/** A token is nobody's own yes, so it cannot give, promise, refuse or change money. The retry of a reply that is already on the ticket
 * is answered as before. */
export async function requireNoMoney(env:Env,projectId:string,conversationId:string,body:{localId:string;content:string;money?:unknown}){
 const {reading,asks}=await moneyIn(env,projectId,conversationId,body.content)
 const decides=reading.gives?reading.why:body.money==='decides'?'the call says that it gives, promises, refuses or changes money':null
 if(!decides&&(!asks||body.money==='none'))return
 if(await env.DB.prepare('SELECT 1 FROM messages WHERE project_id=? AND conversation_id=? AND local_id=?').bind(projectId,conversationId,body.localId).first())return
 if(decides)throw new ApiError(409,'owner_yes_required',`Nothing was sent, because ${decides}. A reply about money needs a person's yes. ${ways}`)
 throw new ApiError(409,'money_unstated',`Nothing was sent, because the customer asked about money on this ticket. If these words give, promise, refuse and change no money, send them again with "money":"none". Otherwise a person has to say yes. ${ways}`)
}
