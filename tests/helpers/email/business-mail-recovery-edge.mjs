// Controlled relay receipts and provider-boundary counts for a single assigned mailbox.
const transient={state:'failed',phase:'before_provider_dispatch',failureCode:'claim_insert_d1_overloaded',messageId:null}
const permanent={...transient,failureCode:'dispatch_refused'}
const policy={...transient,failureCode:'mail_route_inactive'}
const legacy={state:'failed',phase:'before_provider_dispatch',messageId:null}
const uncertain={state:'uncertain',phase:'after_provider_dispatch',messageId:null}
const accepted=messageId=>({state:'accepted',phase:null,messageId})
const failedResponse=()=>Response.json({code:'mail_transport_unavailable'},{status:503})

export function businessMailRecoveryEdge(mailbox){
 const rows=new Map()
 let next
 return {
  expect(mode,to){
   next={mode,to,key:null,requests:[],providerCalls:0}
   return next
  },
  original(payload,body){
   let row=rows.get(payload.messageKey)
   if(!row){
    if(!next||!payload.to.includes(next.to))return
    row=next;next=null
    row.key=payload.messageKey
    row.messageId='<synthetic-'+row.key+'@mail.example.test>'
    row.path='/api/managed-mail/happytohelp/v1/mailboxes/'+encodeURIComponent(mailbox.mailboxId)+'/generations/'+mailbox.generation+'/send/'+row.key
    const original=({
     permanent,policy,'lost-policy':policy,allowance:{...transient,failureCode:'mail_allowance_exceeded'},insert:{...transient,failureCode:'claim_insert_failed'},legacy,after:{...transient,phase:'after_provider_dispatch'},conflict:transient,unknown:uncertain,accepted:accepted(row.messageId),
     transient,lost:transient,'lost-unknown':transient,consumed:transient,timeout:transient,'gateway-timeout':transient,denied:transient,
    })[row.mode]
    if(!original)throw Error('Unknown synthetic recovery scenario: '+row.mode)
    const retry=row.mode==='consumed'?{...uncertain,state:'failed'}:null
    // Older relays also offered the slot for a permanent refusal. Exercise that response deliberately.
    row.disposition={original,retry,retryAllowed:!retry&&row.mode!=='denied'&&original.state==='failed'}
    rows.set(row.key,row)
   }
   row.requests.push({method:'POST',path:'/api/managed-mail/happytohelp/v1/send',body})
   if(row.mode==='unknown'){
    row.providerCalls++
    throw Error('Synthetic original response lost after dispatch')
   }
   if(row.mode==='accepted'){
    row.providerCalls++
    return Response.json({accepted:true,state:'accepted',messageId:row.messageId,failure:null},{status:202})
   }
   // Delay the network response so the caller's own signal expires. The test
   // runtime turns an exception thrown at this edge into an HTTP response.
   if(row.mode==='timeout')return new Promise(resolve=>setTimeout(()=>resolve(failedResponse()),22000))
   if(row.mode==='gateway-timeout')return new Response(null,{status:504})
   if(row.mode==='lost-policy'||row.mode==='lost')return new Response(null,{status:502})
   if(row.mode==='policy')return Response.json({code:'mail_route_inactive'},{status:403})
   if(row.mode==='allowance')return Response.json({code:'mail_allowance_exceeded'},{status:429})
   return failedResponse()
  },
  scoped(path,method,body){
   const row=[...rows.values()].find(item=>path===item.path||path===item.path+'/retry')
   if(!row)return
   row.requests.push({method,path,body})
   if(method==='GET'&&path===row.path)return Response.json(row.disposition)
   if(method!=='POST'||path!==row.path+'/retry')return new Response(null,{status:405})
   if(row.mode==='conflict'||body!==row.requests[0].body)return Response.json({code:'message_key_payload_conflict'},{status:409})
   if(!row.disposition.retryAllowed){
    if(row.disposition.retry)return Response.json(row.disposition)
    return Response.json({code:'retry_not_authorized'},{status:409})
   }
   row.providerCalls++
   row.disposition={...row.disposition,retry:row.mode==='lost-unknown'?uncertain:accepted(row.messageId),retryAllowed:false}
   if(row.mode==='lost'||row.mode==='lost-unknown')throw Error('Synthetic retry response lost after provider acceptance')
   return Response.json(row.disposition)
  },
 }
}
