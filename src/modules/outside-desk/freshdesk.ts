import {DeskError,isDenied,openPages,peopleOf,readable,searchSize,searchUntil,statusPage,type DeskMessage,type DeskReviewer,type DeskTicket,type OutsideDesk} from './contract'
import {freshdeskHistory} from './freshdesk-history'
import {deskApi,time} from './desk-fetch'
import {directSender,freshdeskReviewers,separateFromCustomer} from './freshdesk-reviewers'
import {earlierAnswers,type Other} from './earlier'
import {plainText,sameWords} from './words'

const many=10
const statuses:Record<number,DeskTicket['status']>={2:'open',3:'paused',4:'finished',5:'finished'}
const html=(text:string)=>text.replace(/[&<>]/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[character]!).split(/\n/).join('<br>')

/** Freshdesk's API v2 with an agent's API key, which can do all that agent can: Freshdesk has no narrower one. No administrator is
 * needed for ordinary work. The optional reviewer check needs the administrator-only staff and availability lists.
 *
 * What it lacks for the contract: a write cannot be made to depend on the ticket's state and carries no mark of ours, so a lost
 * answer is found again by its words and never sent again; and its search does not look into words, so an earlier answer is
 * found by comparing the subject and first message of the tickets that changed last, and among the same customer's last ones. */
export function freshdeskDesk(account:string,key:string):OutsideDesk{
 const origin=`https://${account}.freshdesk.com`,api=deskApi(origin,'Basic '+btoa(key+':X'))
 const read=(path:string)=>api.read('/api/v2/'+path)
 const ticket=(row:any):DeskTicket=>({number:String(row.id),url:`${origin}/a/tickets/${row.id}`,subject:String(row.subject??''),
  // A status the company added itself is still open.
  status:row.deleted||row.spam?'finished':statuses[row.status]??'open',status_code:!row.deleted&&!row.spam&&Number.isSafeInteger(row.status)?String(row.status):null,stamp:String(row.updated_at),opened_at:time(row.created_at)})
 const search:OutsideDesk['search']=async(status,n)=>{
  if(status==='hold')throw new DeskError('desk_refused')
  const query=encodeURIComponent(status==='open'?'"status:2"':'"status:3"')
  return statusPage(await read(`search/tickets?query=${query}&page=${n}`),searchSize.freshdesk,ticket)
 }
 /** The tickets that changed last, newest first, a hundred at most, and how far that reaches. This list is not Freshdesk's search,
  * which by its own reference shows a change only after a few minutes. `more` costs two requests of the allowance for each word in it. */
 async function recent(from:number,only='',more=''){
  const rows=await read(`tickets?${only}updated_since=${new Date(from).toISOString().replace(/\.\d+/,'')}&order_by=updated_at&order_type=desc&per_page=100${more&&'&include='+more}`)
  if(!Array.isArray(rows))throw new DeskError('desk_unreachable')
  return {rows,since:rows.length<100?from:time(rows.at(-1).updated_at)}
 }
 /** Freshdesk's own number for who asked. Never a name or an address, and two tickets without one have nobody in common. */
 const requester=(row:any):number|null=>Number.isSafeInteger(row?.requester_id)&&row.requester_id>0?row.requester_id:null
 async function conversations(number:string,openOnly=false){
  // Oldest first in pages of thirty. The newest page is the one that counts, so a thread that has more than ten is left to people.
  const all:any[]=[]
  let more=true
  for(let page=1;more&&page<=10;page++){
   if(openOnly&&api.left()<=.5)throw new DeskError('desk_busy')
   const next=await read(`tickets/${number}/conversations?page=${page}&per_page=30`)
   if(!Array.isArray(next)||next.some(item=>typeof item?.private!=='boolean'||item.id==null))throw new DeskError('desk_refused')
   all.push(...next);more=next.length===30
  }
  if(more)throw new DeskError('desk_too_long')
  return all
 }
 async function messages(number:string,row:any,openOnly=false){
  const all=await conversations(number,openOnly)
  const name=row.requester?.name??null
  const sender=requester(row),last=all.findLast(item=>!item.private)
  const direct=sender!==null&&row.requester?.id===sender&&String(row.id)===number&&
   [1,2,9].includes(row.source)&&!row.spam&&directSender(row.requester.email,last?.from_email)&&
   Array.isArray(row.cc_emails)&&Array.isArray(row.reply_cc_emails)&&
   [row,...(last?[last]:[])].every(item=>['cc_emails','reply_cc_emails','ticket_cc_emails','ticket_bcc_emails','bcc_emails','fwd_emails'].every(key=>item[key]==null||Array.isArray(item[key])&&!item[key].length))&&
   (last?last.incoming===true&&last.source===0&&last.user_id===sender&&last.ticket_id===row.id&&
    !last.automation_id&&last.body_text?.trim():row.description_text?.trim())
  return {cut:false,...(direct?{directRequester:String(sender)}:{}),separateFromCustomer:(person:DeskReviewer)=>String(row.id)===number&&separateFromCustomer(row,all,person),messages:[
   {id:'0',from:'customer' as const,author:name,author_id:row.requester_id?String(row.requester_id):null,public:true,text:String(row.description_text??''),at:time(row.created_at)},
   ...all.map((item):DeskMessage=>({id:String(item.id),from:item.incoming?'customer':'company',author:item.incoming&&item.user_id&&item.user_id===row.requester_id?name:null,author_id:item.user_id?String(item.user_id):null,public:!item.private,text:String(item.body_text??''),at:time(item.created_at),edited:Boolean(item.last_edited_at),
    uncertain:typeof item.incoming!=='boolean',
    staffNote:item.incoming===false&&item.private===true&&Number.isSafeInteger(item.user_id)&&item.user_id>0&&item.user_id!==row.requester_id})),
  ]}
 }
 const single=async(number:string)=>read(`tickets/${number}?include=requester`)
 const person=(row:any)=>({id:String(row.id),name:String(row.contact?.name??row.contact?.email??row.id)}),self=async()=>person(await read('agents/me'))

 return {
  conditional:false,
  customerHistory:freshdeskHistory({origin,read,conversations,spent:api.spent,left:api.left}),
  many,
  dear:11,
  spent:api.spent,
  left:api.left,
  search,
  waiting(until){
   // Freshdesk promises no order. A check on a missing or named ticket costs one request per number.
   return openPages(searchSize.freshdesk,search,()=>api.spent()+many<until&&api.left()>.5)
  },
  async changed(from){const {rows,since}=await recent(from);return {tickets:rows.map(ticket),since}},
  async now(numbers){
   const tickets=new Map<string,DeskTicket>(),hidden=new Set<string>()
   await Promise.all(numbers.map(async number=>{
    try{const row=await read(`tickets/${number}`);if(row)tickets.set(String(row.id),ticket(row))}
    catch(error){if(!isDenied(error))throw error;hidden.add(number)}
   }))
   return {tickets,hidden}
  },
  async read(number,options){
   const row=await single(number)
   if(!row)return null
   const current=ticket(row),skip=options?.openOnly&&(current.status!=='open'||current.status_code!=='2')
   return {ticket:current,customer:{name:row.requester?.name??null,email:row.requester?.email??null},
    ...skip?{messages:[],cut:true}:await messages(number,row,options?.openOnly)}
  },
  async earlier({words,current,never,corrected}){
   // Three lists and four threads of at most ten pages each stay below the fifty of one run. More are opened while ten pages each still fit.
   const from=Date.now()-90*86400000,with_=(only='')=>recent(from,only,'stats,description')
   const [latest,asking]=await Promise.all([with_(),read(`tickets/${current}`)]),customer=requester(asking),asked=customer===null?null:await readable(()=>with_(`requester_id=${customer}&`))
   const rows=new Map<string,any>([...latest.rows,...asked?.rows??[]].map(row=>[String(row.id),row]))
   const others=[...rows.values()].map((row):Other=>({ticket:ticket(row),asked:String(row.description_text??''),changed:time(row.updated_at),
    // The number on the row decides who it is, not that Freshdesk was asked for it. Nobody has answered where it names no first answer.
    own:customer!==null&&requester(row)===customer,answered:row.stats?row.stats.first_responded_at!=null:null,found:false}))
   const {answers,notes,...looked}=await earlierAnswers(others,{words,current:asking?`${asking.subject??''} ${asking.description_text??''}`:'',not:[current,...never],corrected,room:()=>api.left()>.5?Math.floor((searchUntil-api.spent())/10):0},number=>messages(number,rows.get(number)))
   const same=<T extends {own:boolean}>({own,...row}:T)=>({...row,same_customer:customer===null?null:own})
   return {answers:answers.map(same),notes:notes.map(same),coverage:{words_in:'first_messages',words:[...words],since:latest.since,
    customer:customer===null?'unknown':asked?'searched':'refused',customer_since:asked?.since??null,...looked,...(asked?{}:{customer_tickets:null})}}
  },
  async write(number,{text,public:open,author,notify}){
   const person=author?{user_id:Number(author)}:{}
   try{
    const note=open?{}:{private:true,...(notify?{notify_emails:[notify]}:{})}
    const {status,data}=await api.ask(`/api/v2/tickets/${number}/${open?'reply':'notes'}`,{method:'POST',body:{body:html(text),...person,...note}})
    if(status>=500||status===408||open&&status>=300&&status<400||status<300&&(!data?.id||open&&data.private===true))return {state:'lost'}
    return status<300?{state:'done',id:String(data.id)}:{state:'refused',status}
   }catch(error){
    if(error instanceof DeskError&&error.code==='desk_unreachable')return {state:'lost'}
    throw error
   }
  },
  async setStatus({number},then){
   const {status}=await api.ask('/api/v2/tickets/'+number,{method:'PUT',body:{status:{open:2,pending:3,solved:4}[then]}})
   return status>=500||status===408||status>=300&&status<400?'unknown':status>=200&&status<300?'accepted':'refused'
  },
  async remove(id){
   try{
    const {status}=await api.ask('/api/v2/conversations/'+encodeURIComponent(id),{method:'DELETE'})
    return status<300||status===404?'gone':status>=500?'lost':'refused'
   }catch(error){
    if(error instanceof DeskError&&error.code==='desk_unreachable')return 'lost'
    throw error
   }
  },
  async find(number,{text,public:open,author},after){
   const row=await single(number)
   if(!row)return null
   const thread=(await messages(number,row)).messages,base=thread.findIndex(m=>m.id===after)
   if(base<0)return null
   const found=thread.slice(base+1).filter(m=>m.from==='company'&&m.public===open&&
    (open?!m.uncertain&&plainText(m.text)===plainText(text):sameWords(m.text,text)))
   if(found.length!==1)return null
   const match=found[0]!
   // A teammate may have used identical words. Only the expected author,
   // on this public turn, can resolve a missing acknowledgement.
   if(open&&(match.author_id!==(author??(await self()).id)||thread.slice(base+1).some(m=>m.public&&m.id!==match.id&&m.from==='company')))return null
   return match.id
  },
  self,
  reviewers:()=>freshdeskReviewers(read),
  people:()=>peopleOf(self,async()=>((await read('agents?per_page=100')??[]) as any[]).map(person)),
  async firstAnswers(from,to){
   const rows=(await read(`tickets?updated_since=${new Date(from).toISOString()}&include=stats&order_by=created_at&order_type=desc&per_page=100`)??[]) as any[]
   return rows.filter(row=>time(row.created_at)>=from&&time(row.created_at)<to&&row.stats?.first_responded_at).map(row=>Math.round((time(row.stats.first_responded_at)-time(row.created_at))/60000))
  },
 }
}
