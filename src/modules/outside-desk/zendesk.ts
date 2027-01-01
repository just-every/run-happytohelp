import {DeskError,openPages,peopleOf,readable,searchSize,searchUntil,statusPage,type DeskMessage,type DeskTicket,type OutsideDesk} from './contract'
import {deskApi,time} from './desk-fetch'
import {earlierAnswers,type Other} from './earlier'

export const zendeskOrigin=(account:string)=>`https://${account}.zendesk.com`
const statuses:Record<string,DeskTicket['status']>={new:'open',open:'open',pending:'paused',hold:'paused'}
const query=(values:Record<string,string>)=>'?'+new URLSearchParams(values)

/** Zendesk's Ticketing API. Its reads need the scope `read`, because search takes no narrower one, and its writes `tickets:write`. */
export function zendeskDesk(account:string,token:string):OutsideDesk{
 const origin=zendeskOrigin(account),api=deskApi(origin,'Bearer '+token)
 const read=(path:string,values:Record<string,string>={})=>api.read('/api/v2/'+path+query(values))
 const ticket=(row:any):DeskTicket=>({number:String(row.id),url:`${origin}/agent/tickets/${row.id}`,subject:String(row.subject||row.raw_subject||''),
  status:statuses[row.status]??'finished',status_code:typeof row.status==='string'?row.status:null,stamp:String(row.updated_at),opened_at:time(row.created_at)})
 const byStatus:OutsideDesk['search']=async(status,n)=>statusPage(await read('search.json',{
  query:'type:ticket '+(status==='open'?'status<pending':'status:'+status),per_page:String(searchSize.zendesk),sort_by:'created_at',sort_order:'asc',page:String(n),
 }),searchSize.zendesk,ticket)
 /** The newest hundred comments, oldest first. Who is no end user there, such as a colleague or Zendesk itself, writes for the company. */
 async function comments(number:string,requester:unknown):Promise<{messages:DeskMessage[];cut:boolean}|null>{
  const page=await read(`tickets/${number}/comments.json`,{include:'users',sort:'-created_at','page[size]':'100'})
  if(!page)return null
  if(!Array.isArray(page.comments)||page.comments.some((row:any)=>typeof row?.public!=='boolean'||row.id==null))throw new DeskError('desk_refused')
  const people=new Map<unknown,any>((page.users??[]).map((user:any)=>[user.id,user]))
  const messages=(page.comments as any[]).map((row):DeskMessage=>{
   const author=people.get(row.author_id),customer=row.author_id!=null&&row.author_id===requester||author?.role==='end-user'
   return {id:String(row.id),from:customer?'customer':'company',author:author?.name??null,author_id:row.author_id==null?null:String(row.author_id),public:row.public===true,text:String(row.plain_body??row.body??''),at:time(row.created_at),
    uncertain:!customer&&!['agent','admin'].includes(author?.role)}
  }).sort((a,b)=>a.at-b.at||Number(a.id)-Number(b.id))
  return {messages,cut:page.meta?.has_more===true}
 }
 const person=(user:any)=>({id:String(user.id),name:String(user.name)}),self=async()=>person((await read('users/me.json')).user)
 const search=async(words:string,size:number,order:Record<string,string>={})=>(await read('search.json',{query:'type:ticket '+words,per_page:String(size),...order}))??{results:[],count:0}

 return {
  conditional:true,
  many:100,
  dear:5,
  spent:api.spent,
  left:api.left,
  search:byStatus,
  waiting(until){
   // No wait starts before the ticket was opened. Later changes, including private notes, do not move it to another page.
   return openPages(searchSize.zendesk,byStatus,()=>api.spent()+1<until&&api.left()>.5)
  },
  async changed(from){
   // Fifty at a time until one is older. A desk where more than 150 tickets change between two looks is searched instead.
   const tickets:DeskTicket[]=[];let after:string|undefined
   for(let page=0;page<3;page++){
    const found=await read('tickets.json',{sort:'-updated_at','page[size]':'50',...(after?{'page[after]':after}:{})})
    if(!Array.isArray(found?.tickets))throw new DeskError('desk_unreachable')
    const rows=(found.tickets as any[]).map(ticket),fresh=rows.filter(row=>time(row.stamp)>=from)
    tickets.push(...fresh)
    if(found&&(!found.meta?.has_more||fresh.length<rows.length))return {tickets,since:from}
    after=String(found?.meta?.after_cursor??'')
    if(!after)break
   }
   return {tickets,since:tickets.length?time(tickets.at(-1)!.stamp):Date.now()}
  },
  async now(numbers){
   if(!numbers.length)return {tickets:new Map(),hidden:new Set()}
   const page=await read('tickets/show_many.json',{ids:numbers.join(',')})
   return {tickets:new Map((page?.tickets??[]).map((row:any)=>[String(row.id),ticket(row)])),hidden:new Set()}
  },
  async read(number,options){
   // The ticket first: a message that arrives between the two reads makes its stamp old, never the other way round.
   const found=await read(`tickets/${number}.json`,{include:'users'})
   if(!found)return null
   const current=ticket(found.ticket),skip=options?.openOnly&&current.status!=='open'
   if(options?.openOnly&&!skip&&api.left()<=.5)throw new DeskError('desk_busy')
   const thread=skip?{messages:[],cut:true}:await comments(number,found.ticket.requester_id)
   if(!thread)return null
   const customer=(found.users??[]).find((user:any)=>user.id===found.ticket.requester_id)
   const last=thread.messages.findLast(message=>message.public),row=found.ticket
   const direct=Number.isSafeInteger(row.requester_id)&&customer?.role==='end-user'&&customer.email&&last?.author_id===String(row.requester_id)&&last.text.trim()&&
    Array.isArray(row.collaborator_ids)&&!row.collaborator_ids.length&&Array.isArray(row.email_cc_ids)&&!row.email_cc_ids.length&&
    (!row.follower_ids||Array.isArray(row.follower_ids)&&!row.follower_ids.length)
   return {ticket:current,...(direct?{directRequester:String(row.requester_id)}:{}),customer:{name:customer?.name??null,email:customer?.email??null},...thread}
  },
  async earlier({words,current,never,corrected}){
   // The search looks through whole tickets but learns of a change some minutes late, so the ones that changed last are compared here too.
   const order={sort_by:'updated_at',sort_order:'desc'},find=async(status:string)=>{
    let used=words,page=await search(status+used.join(' '),50,order)
    if(!page.results.length&&words.length>1){used=words.slice(0,2);page=await search(status+used.join(' '),50,order)}
    return {used,rows:page.results as any[],count:Number(page.count)||0}
   }
   const [done,live,latest,asking]=await Promise.all([find('status>hold '),find('status<solved '),read('tickets.json',{sort:'-updated_at','page[size]':'100',include:'metric_sets'}),read(`tickets/${current}.json`)])
   const customer=asking?.ticket.requester_id??null,theirs=customer===null?null:await readable(()=>search(`requester:${customer}`,100,order)),mine=(theirs?.results??[]) as any[]
   const replies=new Map<string,number>((latest?.metric_sets??[]).map((row:any)=>[String(row.ticket_id),row.replies])),rows=new Map<string,any>([...mine,...done.rows,...live.rows,...latest?.tickets??[]].map(row=>[String(row.id),row]))
   const found=new Set([...done.rows,...live.rows].map(row=>String(row.id)))
   const others=[...rows].map(([number,row]):Other=>({ticket:ticket(row),asked:String(row.description??''),changed:time(row.updated_at),own:customer!==null&&row.requester_id===customer,answered:replies.has(number)?replies.get(number)!>0:null,found:found.has(number)}))
   // One request opens a ticket.
   const {answers,notes,...looked}=await earlierAnswers(others,{words,current:asking?`${asking.ticket.subject??''} ${asking.ticket.description??''}`:'',not:[current,...never],corrected,room:()=>api.left()>.5?searchUntil-api.spent():0},async number=>await comments(number,rows.get(number).requester_id))
   const same=<T extends {own:boolean}>({own,...row}:T)=>({...row,same_customer:customer===null?null:own})
   return {answers:answers.map(same),notes:notes.map(same),coverage:{words_in:'whole_tickets',words:[...done.rows.length?done.used:live.used],since:null,customer:customer===null?'unknown':theirs?'searched':'refused',
    customer_since:theirs&&theirs.count>mine.length?time(mine.at(-1).updated_at):null,...looked,compared:null,matched:Math.max(looked.matched,done.count+live.count),...(theirs?{}:{customer_tickets:null})}}
  },
  async write(number,{text,public:open,author,stamp,marker,then}){
   let reply
   try{
    reply=await api.ask(`/api/v2/tickets/${number}.json`,{method:'PUT',body:{ticket:{
     comment:{body:text,public:open,...(author?{author_id:Number(author)}:{})},...(open&&then?{status:then}:{}),metadata:{happytohelp:marker},safe_update:true,updated_stamp:stamp}}})
   }catch(error){
    if(error instanceof DeskError&&error.code==='desk_unreachable')return {state:'lost'}
    throw error
   }
   const {status,data}=reply
   if(status===409)return {state:'changed'}
   if(status>=500||status===408||open&&status>=300&&status<400)return {state:'lost'}
   if(status<200||status>299)return {state:'refused',status}
   const id=(data?.audit?.events??[]).find((event:any)=>event.type==='Comment'&&(!open||event.public!==false))?.id
   return id?{state:'done',id:String(id)}:{state:'lost'}
  },
  async setStatus({number,stamp},next){
   const {status}=await api.ask(`/api/v2/tickets/${number}.json`,{method:'PUT',body:{ticket:{status:next,safe_update:true,updated_stamp:stamp}}})
   return status>=500||status===408||status>=300&&status<400?'unknown':status>=200&&status<300?'accepted':'refused'
  },
  // Zendesk's API can black out words of a comment for good, and neither change nor delete one.
  remove:null,
  async find(number,{marker,public:shown}){
   let after:string|undefined
   for(let page=0;page<3;page++){
    const found=await read(`tickets/${number}/audits.json`,{sort:'-created_at','page[size]':'100',...(after?{'page[after]':after}:{})})
    for(const audit of found?.audits??[])if(audit.metadata?.custom?.happytohelp===marker){
     const id=(audit.events??[]).find((event:any)=>event.type==='Comment'&&(!shown||event.public!==false))?.id
     if(id)return String(id)
    }
    if(!found?.meta?.has_more)return null
    after=String(found.meta.after_cursor)
   }
   return null
  },
  self,
  people:()=>peopleOf(self,async()=>((await api.read('/api/v2/users.json?role[]=agent&role[]=admin&page[size]=100'))?.users??[]).map(person)),
  async firstAnswers(from,to){
   const page=await read('ticket_metrics.json',{'page[size]':'100'})
   return (page?.ticket_metrics??[]).filter((row:any)=>time(row.created_at)>=from&&time(row.created_at)<to)
    .map((row:any)=>row.reply_time_in_minutes?.calendar).filter((minutes:unknown):minutes is number=>typeof minutes==='number')
  },
 }
}
