// The verifier's Zendesk: only what the outside desk asks for, answered from the phase's own invented tickets. It keeps nothing.
const json=(body,status=200)=>Response.json(body,{status})
const id=1001,staff={id,name:'Synthetic colleague',role:'agent'}

export default {async fetch(request,{fixture}){
 const {pathname,searchParams}=new URL(request.url),tickets=fixture?.tickets??[],path=pathname.replace(/^\/api\/v2\//,'')
 if(pathname==='/oauth/tokens')return json({access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_in:172800,refresh_token_expires_in:7776000,scope:'read tickets:write'})
 if(request.headers.get('authorization')!=='Bearer synthetic-access')return json({error:'invalid_token'},401)
 if(path==='users/me.json')return json({user:staff})
 if(path==='users.json')return json({users:[staff]})
 if(path==='ticket_metrics.json')return json({ticket_metrics:[]})
 if(path==='search.json'){
  // The phase puts its waiting tickets in the store itself, so the regular look finds no others.
  const results=searchParams.get('query').includes('status>hold')?tickets.filter(({record})=>record.status==='closed').map(({record})=>record):[]
  return json({results,count:results.length})
 }
 if(path==='tickets/show_many.json')return json({tickets:tickets.filter(({record})=>searchParams.get('ids').split(',').includes(String(record.id))).map(({record})=>record)})
 const [,number,part]=path.match(/^tickets\/(\d+)(\/comments)?\.json$/)??[],ticket=tickets.find(({record})=>String(record.id)===number)
 if(!ticket)return json({error:'RecordNotFound'},404)
 if(request.method==='PUT')return json({ticket:ticket.record,audit:{id:2,events:[{type:'Comment',id:ticket.record.id*10+9}]}})
 const users=[staff,ticket.requester]
 return json(part?{comments:ticket.comments,users,meta:{has_more:false}}:{ticket:ticket.record,users})
}}
