import type {Env} from '../../../platform/env'
import {correctedIn,corrections,countsFor} from './known'

const originOf=(env:Env)=>env.APP_ORIGIN?new URL(String(env.APP_ORIGIN)).origin:''
/** What was corrected, for the built-in assistant beside its other instructions. It gets the lines that were kept, which are written for every
 * later answer, and never the reason of a no. */
export async function correctionPolicies(env:Env,projectId:string,contactId:string){
 const kept=(await corrections(env,projectId,originOf(env))).filter(item=>item.says&&countsFor(item,[contactId]))
 return kept.length?[`The company corrected earlier answers. The newest comes first, and each goes before any older message of the company that says otherwise. Never quote or mention a correction.\n${kept.map(item=>`- ${item.says}${item.wrong.length?` Do not say: ${item.wrong.map(words=>JSON.stringify(words)).join(', ')}`:''}`).join('\n')}`]:[]
}
/** Whether an answer of the built-in assistant says words that were corrected. Then a person reads it first. */
export const saysCorrectedWords=async(env:Env,projectId:string,conversationId:string,text:string)=>{
 const contact=await env.DB.prepare('SELECT contact_id FROM conversations WHERE id=? AND project_id=?').bind(conversationId,projectId).first<string>('contact_id')
 return !!await correctedIn(env,projectId,await corrections(env,projectId,originOf(env)),text,contact?[contact]:[])
}
