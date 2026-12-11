// Controlled relay receipts and provider-boundary counts for a single assigned mailbox.
// Keep the transient classification here so the journey depends on outcomes, not relay internals.
const transient={state:'failed',phase:'before_provider_dispatch',failureCode:'claim_insert_failed',messageId:null}
const permanent={...transient,failureCode:'dispatch_refused'}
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
     permanent,policy:permanent,legacy,after:{...transient,phase:'after_provider_dispatch'},conflict:transient,unknown:uncertain,accepted:accepted(row.messageId),
     transient,lost:transient,'lost-unknown':transient,consumed:transient,
    })[row.mode]
    if(!original)throw Error('Unknown synthetic recovery scenario: '+row.mode)
    const retry=row.mode==='consumed'?{...uncertain,state:'failed'}:null
    // Older relays also offered the slot for a permanent refusal. Exercise that response deliberately.
    row.disposition={original,retry,retryAllowed:!retry&&original.state==='failed'}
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
   if(row.mode==='policy')return Response.json({code:'mail_route_inactive'},{status:403})
   return failedResponse()
  },
  scoped(path,method,body){
   const row=[...rows.values()].find(item=>path===item.path||path===item.path+'/retry')
   if(!row)return
   row.requests.push({method,path,body})
   if(method==='GET'&&path===row.path)return Response.json(row.disposition)
   if(method!=='POST'||path!==row.path+'/retry')return new Response(null,{status:405})
   if(row.mode==='conflict'||body!==row.requests[0].body)return Response.json({code:'message_key_payload_conflict'},{status:409})
   if(!row.disposition.retryAllowed)return Response.json(row.disposition)
   row.providerCalls++
   row.disposition={...row.disposition,retry:row.mode==='lost-unknown'?uncertain:accepted(row.messageId),retryAllowed:false}
   if(row.mode==='lost'||row.mode==='lost-unknown')throw Error('Synthetic retry response lost after provider acceptance')
   return Response.json(row.disposition)
  },
 }
}
