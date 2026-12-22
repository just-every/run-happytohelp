import {messageIds} from './email-threading'
import {mailJson} from './rer-mail-contract'
import {authorityUnavailable,businessStoppedMail,rerMailCredentialRefused,rerMailHeld} from './rer-mail-hold'

export class RerMailFailure extends Error {
 constructor(readonly state:'failed'|'uncertain'|'held',message:string){super(message)}
}

interface ReplyScope {mailboxId:string;generation:number;messageKey:string}
interface WireSend {
 authorizeRetry?:()=>Promise<void>
 service:URL
 authorization:string
 body:string
 send:typeof fetch
}
function validMessageId(value:unknown):value is string{
 const ids=messageIds(value)
 return ids.length===1&&ids[0]===value
}

interface Attempt {
 state?:unknown
 phase?:unknown
 failureCode?:unknown
 messageId?:unknown
}
interface Disposition {original?:Attempt;retry?:Attempt|null;retryAllowed?:unknown}

// A status or a missing body may prompt a read. Only the scoped original's
// machine classification and unused slot can authorize another provider attempt.
function classifiedOriginal(receipt:Disposition|null){
 const original=receipt?.original
 return original?.state==='failed'&&original.phase==='before_provider_dispatch'&&original.failureCode==='claim_insert_d1_overloaded'
}
async function disposition(wire:WireSend,url:URL,retry=false):Promise<Disposition|null>{
 try{
  const response=await wire.send(url,{
   method:retry?'POST':'GET',redirect:'manual',signal:AbortSignal.timeout(15000),
   headers:{Authorization:wire.authorization,...(retry?{'Content-Type':'application/json'}:{})},
   ...(retry?{body:wire.body}:{}),
  })
  if(response.status===200)return await mailJson(response)
  if(retry&&response.status===409&&(await mailJson(response))?.code==='message_key_payload_conflict'){
   throw new RerMailFailure('failed','This send conflicts with a retained mail command')
  }
 }catch(error){
  if(error instanceof RerMailFailure)throw error
 }
 return null
}

function retryOutcome(receipt:Disposition|null){
 if(!classifiedOriginal(receipt)||receipt?.retryAllowed!==false)return null
 const retry=receipt.retry
 if(retry?.state==='accepted'&&retry.phase===null&&validMessageId(retry.messageId))return retry.messageId
 if(retry?.state==='failed'&&(retry.phase==='before_provider_dispatch'||retry.phase==='after_provider_dispatch')){
  throw new RerMailFailure('failed','Managed email was refused before acceptance')
 }
 return null
}

// Only this invocation owns the complete original envelope. The scoped route fences
// dispatch by the original digest, mailbox generation and one atomic retry claim.
async function retryRefusedReply(wire:WireSend,scope:ReplyScope):Promise<string|null>{
 if(wire.service.pathname!=='/api/managed-mail/happytohelp/v1/send')return null
 const url=new URL(`mailboxes/${encodeURIComponent(scope.mailboxId)}/generations/${scope.generation}/send/${encodeURIComponent(scope.messageKey)}`,wire.service)
 const before=await disposition(wire,url)
 if(!classifiedOriginal(before))return null
 if(before?.retryAllowed!==true||before.retry!==null){
  if(before?.retryAllowed!==false||!before.retry)return null
  const settled=retryOutcome(before)
  if(settled)return settled
 }else{
  await wire.authorizeRetry?.()
  const sent=retryOutcome(await disposition(wire,new URL(url.href+'/retry'),true))
  if(sent)return sent
  const settled=retryOutcome(await disposition(wire,url))
  if(settled)return settled
 }
 throw new RerMailFailure('uncertain','Managed email acceptance is unknown')
}

export async function sendManagedMessage(wire:WireSend,holdable:boolean,reply:ReplyScope|null):Promise<string>{
 const signal=AbortSignal.timeout(20000)
 const response=await wire.send(wire.service,{method:'POST',redirect:'manual',headers:{Authorization:wire.authorization,'Content-Type':'application/json'},body:wire.body,signal})
 if(!response.ok){
  if(response.status===403&&(await mailJson(response).catch(()=>null))?.code==='business_paused')throw new RerMailFailure('failed',businessStoppedMail)
  if(holdable&&response.status===401&&rerMailCredentialRefused.includes((await mailJson(response).catch(()=>null))?.code))throw new RerMailFailure('held',rerMailHeld)
  if(reply&&response.status>=500&&response.status!==504){
   const result=await mailJson(response).catch(error=>{
    if(signal.aborted||error?.name==='TimeoutError'||error?.name==='AbortError')throw error
    return null
   })
   if(!signal.aborted&&(result?.code===undefined||result.code==='mail_transport_unavailable')){
    const id=await retryRefusedReply(wire,reply)
    if(id)return id
   }
  }
  throw new RerMailFailure(response.status>=500||response.status>=300&&response.status<400?'uncertain':'failed',response.status>=500?'The mail service did not return a confirmed acceptance':response.status===401||response.status===403?authorityUnavailable:response.status===409?'This send conflicts with a retained mail command':'The mail service refused this message before acceptance')
 }
 const receipt=await mailJson(response)
 if(response.status===202&&receipt.state==='accepted'&&receipt.accepted===true&&validMessageId(receipt.messageId))return receipt.messageId
 throw new RerMailFailure(receipt.state==='failed'?'failed':'uncertain',receipt.state==='failed'?'Managed email was refused before acceptance':'Managed email acceptance is unknown')
}
