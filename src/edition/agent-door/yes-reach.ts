import type {Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {policyAnswer} from '../../vendor/agent-base/modules/agent-door/page-words'
import {policyState} from '../../vendor/agent-base/modules/agent-door/policy-store'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {isAddress} from './address-yes'
import {isKind} from './answer-kind-names'
import {REPLY} from './customer-kinds'
import {filesFollowMail} from './file-policy'
import {isPage} from './kind-pages'

/** Who gets the mails a lasting yes lets go, and whether files go with them as the owner's choice stands now. The words of the yes itself
 * are the same for everybody, and only point at both. */
const toWhom='Who gets these replies: the customer, and everybody else who takes part in the same ticket because they wrote there or your team added them. That can be more people than today, and you are not asked when somebody joins.'
const alone=' A file goes only when the customer alone gets the reply.'
async function filesNow(env:Env,options:AgentDoorOptions,address:boolean){
 if(!await filesFollowMail(env))return 'Files are not included at present: you are still asked about each mail with a file, such as a bill.'
 const {document}=await policyState({options:options as Runtime['options'],tools:options.tools,now:options.now??Date.now}),sensitive=document?policyAnswer(document,'sensitive'):'',where=address?'':alone
 if(sensitive==='Ask first')return 'Files are not included at present: they count as sensitive information, and your policy asks you first about that.'
 if(sensitive==='Block')return 'Files cannot go at present: they count as sensitive information, and your policy blocks that.'
 return (['Allow','Allow, then review'].includes(sensitive)?'Files are included at present: your manager can send a bill or another file this way without asking you.'
  :'Files are included at present, except where your policy for sensitive information asks or blocks.')+where+' HappyToHelp does not read what is in a file.'
}
const reaches=(surface:unknown)=>surface===REPLY||isKind(surface,REPLY_TOOL)?'replies':isAddress(surface)?'address':null

export async function withReach(env:Env,options:AgentDoorOptions,surface:unknown,response:Response){
 const reach=response.ok?reaches(surface):null
 if(!reach)return response
 if(!isPage(response)){
  const body=await response.json() as {approval?:{state?:string;yes?:string};standing?:{revoked_at?:string|null;ended?:boolean}}
  const lasting=body.approval?.state==='pending'&&body.approval.yes==='standing'?body.approval:body.standing&&!body.standing.revoked_at&&!body.standing.ended?body.standing:null
  if(lasting)Object.assign(lasting,{reach:{...(reach==='replies'?{people:toWhom}:{}),files:await filesNow(env,options,reach==='address')}})
  return Response.json(body,response)
 }
 const page=await response.text(),place=page.includes('name="yes" value="standing"')?/<p data-approval-standing>[^<]*<\/p>/:page.includes('data-standing-action="take-back"')?/(?=<div class="actions">)/:null
 if(!place)return new Response(page,response)
 const words=`${reach==='replies'?`<p data-yes-people>${toWhom}</p>`:''}<p data-yes-files>${await filesNow(env,options,reach==='address')} <a href="/agents#mail-files">Change this under Agents</a></p>`
 return new Response(page.replace(place,found=>found+words),response)
}
