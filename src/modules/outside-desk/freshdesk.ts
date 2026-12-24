import {DeskError,LISTED,readable,type DeskMessage,type DeskTicket,type OutsideDesk} from './contract'
import {deskApi,time} from './desk-fetch'
import {answersOn} from './thread'
import {lineOf,plainText,sameWords} from './words'

const statuses:Record<number,DeskTicket['status']>={2:'open',3:'paused',4:'finished',5:'finished'}
const html=(text:string)=>text.replace(/[&<>]/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[character]!).split(/\n/).join('<br>')

/** Freshdesk's API v2 with an agent's API key, which can do all that agent can: Freshdesk has no narrower one.
 *
 * What it lacks for the contract: a write cannot be made to depend on the ticket's state and carries no mark of ours, so a lost
 * answer is found again by its words and never sent again; and its search does not look into words, so an earlier answer is
 * found by comparing the subjects of the tickets last finished, and among the same customer's last ones whatever their subject. */
export function freshdeskDesk(account:string,key:string):OutsideDesk{
 const origin=`https://${account}.freshdesk.com`,api=deskApi(origin,'Basic '+btoa(key+':X'))
 const read=(path:string)=>api.read('/api/v2/'+path)
 const ticket=(row:any):DeskTicket=>({number:String(row.id),url:`${origin}/a/tickets/${row.id}`,subject:String(row.subject??''),
  // A status the company added itself is still open.
  status:row.deleted||row.spam?'finished':statuses[row.status]??'open',stamp:String(row.updated_at),opened_at:time(row.created_at)})
 /** The tickets that changed last, newest first, a hundred at most and ninety days back, and how far that reaches. */
 async function recent(only=''){
  const from=Date.now()-90*86400000,rows=(await read(`tickets?${only}updated_since=${new Date(from).toISOString()}&order_by=updated_at&order_type=desc&per_page=100`)??[]) as any[]
  return {rows,since:rows.length<100?from:time(rows.at(-1).updated_at)}
 }
 /** Freshdesk's own number for who asked. Never a name or an address, and two tickets without one have nobody in common. */
 const requester=(row:any):number|null=>Number.isSafeInteger(row?.requester_id)&&row.requester_id>0?row.requester_id:null
 async function messages(number:string,row:any){
  // Oldest first in pages of thirty. The newest page is the one that counts, so a thread that has more than ten is left to people.
  const all:any[]=[]
  let more=true
  for(let page=1;more&&page<=10;page++){const next=(await read(`tickets/${number}/conversations?page=${page}&per_page=30`)??[]) as any[];all.push(...next);more=next.length===30}
  if(more)throw new DeskError('desk_too_long')
  const name=row.requester?.name??null
  return {cut:false,messages:[
   {id:'0',from:'customer' as const,author:name,author_id:row.requester_id?String(row.requester_id):null,public:true,text:String(row.description_text??''),at:time(row.created_at)},
   ...all.map((item):DeskMessage=>({id:String(item.id),from:item.incoming?'customer':'company',author:item.incoming?name:null,author_id:item.user_id?String(item.user_id):null,public:!item.private,text:String(item.body_text??''),at:time(item.created_at)})),
  ]}
 }
 const single=async(number:string)=>read(`tickets/${number}?include=requester`)

 return {
  conditional:false,
  many:10,
  dear:11,
  spent:api.spent,
  async waiting(){
   // Thirty on a page, in no order that Freshdesk promises.
   const page=(number:number)=>read(`search/tickets?query=${encodeURIComponent('"status:2"')}&page=${number}`),first=await page(1),total=Number(first?.total)||0
   const rest=await Promise.all([2,3,4].filter(number=>total>(number-1)*30).map(page))
   return {tickets:[first,...rest].flatMap(found=>(found?.results??[]) as any[]).map(ticket).sort((a,b)=>b.stamp.localeCompare(a.stamp)).slice(0,LISTED),total}
  },
  async now(numbers){
   const rows=await Promise.all(numbers.map(number=>read(`tickets/${number}`)))
   return new Map(rows.filter(Boolean).map((row:any)=>[String(row.id),ticket(row)]))
  },
  async read(number){
   const row=await single(number)
   return row&&{ticket:ticket(row),customer:{name:row.requester?.name??null,email:row.requester?.email??null},...await messages(number,row)}
  },
  async earlier(words,except,limit){
   // Three lists and four tickets of at most eleven requests each stay below the fifty of one run.
   const [latest,current]=await Promise.all([recent(),read(`tickets/${except}`)]),customer=requester(current)
   const asked=customer===null?null:await readable(()=>recent(`requester_id=${customer}&include=stats&`))
   const all=[...new Map([...latest.rows,...asked?.rows??[]].filter(row=>ticket(row).status==='finished'&&String(row.id)!==except).map(row=>[String(row.id),row])).values()]
   // The number on the row decides, not that Freshdesk was asked for it.
   const own=(row:any)=>customer!==null&&requester(row)===customer,unanswered=(row:any)=>Number(row.stats?.first_responded_at===null)
   // Those that Freshdesk says nobody answered come last, so that they do not take the place of one with an answer.
   const mine=all.filter(own).sort((a,b)=>unanswered(a)-unanswered(b)||time(b.updated_at)-time(a.updated_at))
   const wanted=new Set(words.map(word=>word.toLowerCase())),score=(row:any)=>String(row.subject??'').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(word=>wanted.has(word)).length+(own(row)&&wanted.has(String(row.id))?wanted.size:0)
   const near=all.filter(score).sort((a,b)=>score(b)-score(a)||Number(own(b))-Number(own(a))),chosen=near.slice(0,limit)
   chosen.push(...mine.filter(row=>!chosen.includes(row)).slice(0,limit+1-chosen.length))
   const opened=await Promise.all(chosen.map(async row=>{
    const thread=await readable(async()=>{const whole=await single(String(row.id));return whole&&messages(String(row.id),whole)})
    return {row,thread,answer:answersOn(ticket(row),thread??null)}
   }))
   const answers=opened.flatMap(({row,answer})=>answer?[{...answer,same_customer:customer===null?null:own(row)}]:[]),shown=new Set(answers.map(answer=>answer.number))
   return {answers,coverage:{words_in:'subjects',words:[...words],compared:all.length,since:latest.since,matched:near.length,
    customer:customer===null?'unknown':asked?'searched':'refused',customer_since:asked?.since??null,customer_finished:asked?mine.length:null,
    customer_not_shown:mine.filter(row=>!shown.has(String(row.id))).slice(0,10).map(row=>{const tried=opened.find(item=>item.row===row);return {number:String(row.id),subject:lineOf(String(row.subject??'')),why:!tried?'not_opened':tried.thread===undefined?'not_readable':'no_public_answer'}}),
    left_out:chosen.length-answers.length}}
  },
  async write(number,{text,public:open,author}){
   const person=author?{user_id:Number(author)}:{}
   try{
    const {status,data}=await api.ask(`/api/v2/tickets/${number}/${open?'reply':'notes'}`,{method:'POST',body:{body:html(text),...person,...(open?{}:{private:true})}})
    if(status>=500||status<300&&!data?.id)return {state:'lost'}
    return status<300?{state:'done',id:String(data.id)}:{state:'refused',status}
   }catch(error){
    if(error instanceof DeskError&&error.code==='desk_unreachable')return {state:'lost'}
    throw error
   }
  },
  async find(number,{text,public:open},after){
   const row=await single(number)
   return row?(await messages(number,row)).messages.find(message=>message.from==='company'&&message.public===open&&Number(message.id)>Number(after)&&sameWords(message.text,plainText(text)))?.id??null:null
  },
  async people(){
   const [me,staff]=await Promise.all([read('agents/me'),read('agents?per_page=100')])
   const person=(row:any)=>({id:String(row.id),name:String(row.contact?.name??row.contact?.email??row.id)}),own=person(me)
   return [own,...(staff as any[]).map(person).filter(row=>row.id!==own.id)]
  },
  async firstAnswers(from,to){
   const rows=(await read(`tickets?updated_since=${new Date(from).toISOString()}&include=stats&order_by=created_at&order_type=desc&per_page=100`)??[]) as any[]
   return rows.filter(row=>time(row.created_at)>=from&&time(row.created_at)<to&&row.stats?.first_responded_at).map(row=>Math.round((time(row.stats.first_responded_at)-time(row.created_at))/60000))
  },
 }
}
