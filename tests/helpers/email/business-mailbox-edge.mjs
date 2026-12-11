import {canonical} from './rer-edge.mjs'

// The platform at the network edge, as a Business's mail.mailbox answer is served: one assigned mailbox for one
// HappyToHelp Worker, authenticated by its own key. The Business's owner-only relay (mail.sender) stays separate.
// A bound mailbox reports routeActive false until the release operator qualifies the return route; until then every
// send is refused with mail_route_inactive, with or without replyTo. The control and send endpoints can fail independently.
// Every other request is recorded.
export function businessMailboxEdge({host='platform.example.test',owner}){
 const prefix=`https://${host}/api/managed-mail`,v1=prefix+'/happytohelp/v1'
 const assigned={
  settings:{MAIL_MODE:'rer',MAIL_PROVIDER:'rer',MAIL_RECIPIENTS:'any',H2H_RER_MAIL_VERSION:'1',RER_MAILBOX_ID:'synthetic-business-mailbox',
   MAIL_FROM:'hth-0123456789abcdef01234567@mail.example.test',RER_MAIL_ADDRESS:'hth-0123456789abcdef01234567@mail.example.test',
   MAIL_RELAY_URL:v1+'/send',RER_MAIL_CONTROL_URL:v1+'/mailboxes'},
  secret:{MAIL_API_KEY:'synthetic-business-mailbox-authority',RER_MAIL_INGRESS_KEY:'synthetic-business-ingress-authority'},
 }
 const sender={MAIL_PROVIDER:'rer',MAIL_RECIPIENTS:'owner',MAIL_FROM:'noreply@relay.example.test',MAIL_RELAY_URL:prefix+'/send',MAIL_API_KEY:'synthetic-business-sender-authority'}
 const mailbox={mailboxId:assigned.settings.RER_MAILBOX_ID,address:assigned.settings.RER_MAIL_ADDRESS,workspaceId:null,generation:1,state:'reserved',configured:true,observed:false,lastInboundAt:null}
 const ledger=new Map(),sendUrl=v1+'/send',sendPath=new URL(sendUrl).pathname
 const edge={assigned,sender,mailbox,routeActive:false,controlDown:false,sendDown:false,loseResponseFor:null,relayed:[],controls:[],sends:[],receipts:[],lookups:[],
  status:()=>({...mailbox,routeActive:mailbox.state==='active'&&edge.routeActive}),
  async outbound(request,{url,body}){
   const target=new URL(url),bearer=request.headers.get('authorization')?.replace(/^Bearer /,'')
   if(target.origin!==`https://${host}`)return new Response('Unreachable test network',{status:503})
   const payload=body?JSON.parse(body):null
   if(url===prefix+'/send'){
    if(bearer!==sender.MAIL_API_KEY)return Response.json({code:'mail_credential_revoked'},{status:401})
    edge.relayed.push(payload)
    if(payload.to!==owner)return Response.json({code:'business_mail_recipient_forbidden'},{status:403})
    return Response.json({accepted:true,messageId:`<synthetic-relay-${edge.relayed.length}@relay.example.test>`},{status:202})
   }
   if(bearer!==assigned.secret.MAIL_API_KEY)return Response.json({code:'mail_credential_revoked'},{status:401})
   if(target.pathname.startsWith(new URL(v1+'/mailboxes').pathname)){
    if(edge.controlDown)return new Response('Temporary control outage',{status:503})
    edge.controls.push({method:request.method,payload})
    if(request.method==='GET')return target.pathname.endsWith('/'+mailbox.mailboxId)?Response.json(edge.status()):Response.json({code:'mailbox_unavailable'},{status:404})
    if(payload.action==='reserve')return payload.allocationKey==='default'?Response.json(edge.status()):Response.json({code:'mailbox_allocation_conflict'},{status:409})
    if(payload.mailboxId!==mailbox.mailboxId)return Response.json({code:'mailbox_unavailable'},{status:404})
    if(payload.action!=='bind'||mailbox.workspaceId&&mailbox.workspaceId!==payload.workspaceId)return Response.json({code:'mailbox_binding_conflict'},{status:409})
    mailbox.workspaceId=payload.workspaceId;mailbox.state='active'
    return Response.json(edge.status())
   }
   if(request.method==='GET'&&target.pathname.startsWith(sendPath+'/')){
    const key=target.pathname.slice(sendPath.length+1),receipt=ledger.get(key)?.receipt
    edge.lookups.push(key)
    return receipt?Response.json(receipt,{status:receipt.accepted?202:200}):Response.json({code:'message_unknown'},{status:404})
   }
   if(url!==sendUrl||request.method!=='POST')return Response.json({code:'route_unknown'},{status:404})
   edge.sends.push(payload)
   if(payload.mailboxId!==mailbox.mailboxId)return Response.json({code:'mailbox_unavailable'},{status:404})
   if(mailbox.state!=='active'||!mailbox.workspaceId)return Response.json({code:'mailbox_binding_required'},{status:409})
   if(!edge.routeActive)return Response.json({code:'mail_route_inactive'},{status:403})
   const [local,domain]=mailbox.address.split('@')
   if(payload.replyTo&&!new RegExp(`^${local}\\+r\\.[a-f0-9]{32}@${domain.replaceAll('.','\\.')}$`).test(payload.replyTo))return Response.json({code:'reply_to_forbidden'},{status:403})
   if(edge.sendDown)return new Response('Temporary send outage',{status:503})
   const prior=ledger.get(payload.messageKey),digest=canonical(payload)
   if(prior&&prior.digest!==digest)return Response.json({code:'message_conflict'},{status:409})
   const receipt=prior?.receipt??(edge.loseResponseFor==='before_provider_dispatch'
    ?{accepted:false,state:'failed',messageId:null,failure:{phase:'before_provider_dispatch',code:'dispatch_refused',category:'execution',message:'Mail was refused before provider dispatch'}}
    :{accepted:true,state:'accepted',messageId:`<synthetic-${ledger.size+1}@mail.example.test>`,failure:null})
   ledger.set(payload.messageKey,{digest,receipt})
   if(receipt.accepted)edge.receipts.push(receipt)
   if(edge.loseResponseFor)return new Response('Synthetic response lost after the outcome was retained',{status:503})
   return Response.json(receipt,{status:202})
  },
 }
 return edge
}
