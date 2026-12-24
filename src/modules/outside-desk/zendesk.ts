import {DeskError,LISTED,type DeskMessage,type DeskTicket,type OutsideDesk} from './contract'
import {deskApi,time} from './desk-fetch'
import {answersOn} from './thread'

export const zendeskOrigin=(account:string)=>`https://${account}.zendesk.com`
const statuses:Record<string,DeskTicket['status']>={new:'open',open:'open',pending:'paused',hold:'paused'}
const query=(values:Record<string,string>)=>'?'+new URLSearchParams(values)

/** Zendesk's Ticketing API. Its reads need the scope `read`, because search takes no narrower one, and its writes `tickets:write`. */
export function zendeskDesk(account:string,token:string):OutsideDesk{
 const origin=zendeskOrigin(account),api=deskApi(origin,'Bearer '+token)
 const read=(path:string,values:Record<string,string>={})=>api.read('/api/v2/'+path+query(values))
 const ticket=(row:any):DeskTicket=>({number:String(row.id),url:`${origin}/agent/tickets/${row.id}`,subject:String(row.subject||row.raw_subject||''),
  status:statuses[row.status]??'finished',stamp:String(row.updated_at),opened_at:time(row.created_at)})
 /** The newest hundred comments, oldest first. Who is no end user there, such as a colleague or Zendesk itself, writes for the company. */
 async function comments(number:string,requester:unknown):Promise<{messages:DeskMessage[];cut:boolean}|null>{
  const page=await read(`tickets/${number}/comments.json`,{include:'users',sort:'-created_at','page[size]':'100'})
  if(!page)return null
  const people=new Map<unknown,any>((page.users??[]).map((user:any)=>[user.id,user]))
  const messages=(page.comments as any[]).map((row):DeskMessage=>{
   const author=people.get(row.author_id),customer=row.author_id===requester||author?.role==='end-user'
   return {id:String(row.id),from:customer?'customer':'company',author:author?.name??null,author_id:String(row.author_id),public:row.public===true,text:String(row.plain_body??row.body??''),at:time(row.created_at)}
  }).sort((a,b)=>a.at-b.at||Number(a.id)-Number(b.id))
  return {messages,cut:page.meta?.has_more===true}
 }
 const search=async(words:string,size:number,order:Record<string,string>={})=>(await read('search.json',{query:'type:ticket '+words,per_page:String(size),...order}))??{results:[],count:0}

 return {
  conditional:true,
  many:100,
  dear:5,
  spent:api.spent,
  async waiting(){
   const page=await search('status<pending',LISTED,{sort_by:'updated_at',sort_order:'desc'})
   return {tickets:(page.results as any[]).map(ticket),total:Number(page.count)||0}
  },
  async now(numbers){
   if(!numbers.length)return new Map()
   const page=await read('tickets/show_many.json',{ids:numbers.join(',')})
   return new Map((page?.tickets??[]).map((row:any)=>[String(row.id),ticket(row)]))
  },
  async read(number){
   // The ticket first: a message that arrives between the two reads makes its stamp old, never the other way round.
   const found=await read(`tickets/${number}.json`,{include:'users'})
   const thread=found&&await comments(number,found.ticket.requester_id)
   if(!thread)return null
   const customer=(found.users??[]).find((user:any)=>user.id===found.ticket.requester_id)
   return {ticket:ticket(found.ticket),customer:{name:customer?.name??null,email:customer?.email??null},...thread}
  },
  async earlier(words,except,limit){
   const quiet='status>hold ',order={sort_by:'updated_at',sort_order:'desc'}
   let used=words,{results,count}=await search(quiet+used.join(' '),limit+1,order)
   if(!results.length&&words.length>1){used=words.slice(0,2);({results,count}=await search(quiet+used.join(' '),limit+1,order))}
   const opened=await Promise.all((results as any[]).filter(row=>String(row.id)!==except).slice(0,limit).map(async row=>answersOn(ticket(row),await comments(String(row.id),row.requester_id))))
   const answers=opened.flatMap(answer=>answer?[{...answer,same_customer:null}]:[])
   return {answers,coverage:{words_in:'whole_tickets',words:[...used],compared:null,since:null,matched:Number(count)||0,customer:'not_searched',customer_since:null,customer_finished:null,customer_not_shown:[],left_out:opened.length-answers.length}}
  },
  async write(number,{text,public:open,author,stamp,marker}){
   let reply
   try{
    reply=await api.ask(`/api/v2/tickets/${number}.json`,{method:'PUT',body:{ticket:{
     comment:{body:text,public:open,...(author?{author_id:Number(author)}:{})},metadata:{happytohelp:marker},safe_update:true,updated_stamp:stamp}}})
   }catch(error){
    if(error instanceof DeskError&&error.code==='desk_unreachable')return {state:'lost'}
    throw error
   }
   const {status,data}=reply
   if(status===409)return {state:'changed'}
   if(status>=500)return {state:'lost'}
   if(status<200||status>299)return {state:'refused',status}
   const id=(data?.audit?.events??[]).find((event:any)=>event.type==='Comment')?.id
   return id?{state:'done',id:String(id)}:{state:'lost'}
  },
  async find(number,{marker}){
   let after:string|undefined
   for(let page=0;page<3;page++){
    const found=await read(`tickets/${number}/audits.json`,{sort:'-created_at','page[size]':'100',...(after?{'page[after]':after}:{})})
    for(const audit of found?.audits??[])if(audit.metadata?.custom?.happytohelp===marker)
     return String((audit.events??[]).find((event:any)=>event.type==='Comment')?.id??audit.id)
    if(!found?.meta?.has_more)return null
    after=String(found.meta.after_cursor)
   }
   return null
  },
  async people(){
   const [me,staff]=await Promise.all([read('users/me.json'),api.read('/api/v2/users.json?role[]=agent&role[]=admin&page[size]=100')])
   const own={id:String(me.user.id),name:String(me.user.name)}
   return [own,...(staff?.users??[]).map((user:any)=>({id:String(user.id),name:String(user.name)})).filter((user:{id:string})=>user.id!==own.id)]
  },
  async firstAnswers(from,to){
   const page=await read('ticket_metrics.json',{'page[size]':'100'})
   return (page?.ticket_metrics??[]).filter((row:any)=>time(row.created_at)>=from&&time(row.created_at)<to)
    .map((row:any)=>row.reply_time_in_minutes?.calendar).filter((minutes:unknown):minutes is number=>typeof minutes==='number')
  },
 }
}
