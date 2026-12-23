import {DeskError,type DeskMessage,type DeskTicket,type OutsideDesk} from './contract'
import {deskApi,time} from './desk-fetch'
import {plainText,sameWords} from './words'

const statuses:Record<number,DeskTicket['status']>={2:'open',3:'paused',4:'finished',5:'finished'}
const html=(text:string)=>text.replace(/[&<>]/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[character]!).split(/\n/).join('<br>')

/** Freshdesk's API v2 with an agent's API key, which can do all that agent can: Freshdesk has no narrower one.
 *
 * What it lacks for the contract: a write cannot be made to depend on the ticket's state and carries no mark of ours, so a lost
 * answer is found again by its words and never sent again; and its search does not look into words, so an earlier answer is
 * found by comparing the subjects of the tickets last finished. */
export function freshdeskDesk(account:string,key:string):OutsideDesk{
 const origin=`https://${account}.freshdesk.com`,api=deskApi(origin,'Basic '+btoa(key+':X'))
 const read=(path:string)=>api.read('/api/v2/'+path)
 const ticket=(row:any):DeskTicket=>({number:String(row.id),url:`${origin}/a/tickets/${row.id}`,subject:String(row.subject??''),
  // A status the company added itself is still open.
  status:row.deleted||row.spam?'finished':statuses[row.status]??'open',stamp:String(row.updated_at),opened_at:time(row.created_at)})
 const recent=async()=>(await read(`tickets?updated_since=${new Date(Date.now()-90*86400000).toISOString()}&order_by=updated_at&order_type=desc&per_page=100`)??[]) as any[]
 async function messages(number:string,row:any){
  // Oldest first in pages of thirty. The newest page is the one that counts, so a thread that has more than ten is left to people.
  const all:any[]=[]
  let more=true
  for(let page=1;more&&page<=10;page++){const next=(await read(`tickets/${number}/conversations?page=${page}&per_page=30`)??[]) as any[];all.push(...next);more=next.length===30}
  if(more)throw new DeskError('desk_too_long')
  const name=row.requester?.name??null
  return {cut:false,messages:[
   {id:'0',from:'customer' as const,author:name,public:true,text:String(row.description_text??''),at:time(row.created_at)},
   ...all.map((item):DeskMessage=>({id:String(item.id),from:item.incoming?'customer':'company',author:item.incoming?name:null,public:!item.private,text:String(item.body_text??''),at:time(item.created_at)})),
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
   return {tickets:[first,...rest].flatMap(found=>(found?.results??[]) as any[]).map(ticket).sort((a,b)=>b.stamp.localeCompare(a.stamp)).slice(0,100),total}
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
   const wanted=new Set(words.map(word=>word.toLowerCase())),score=(row:any)=>String(row.subject??'').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(word=>wanted.has(word)).length
   const near=(await recent()).filter(row=>ticket(row).status==='finished'&&String(row.id)!==except&&score(row)).sort((a,b)=>score(b)-score(a)).slice(0,limit)
   const answers=await Promise.all(near.map(async row=>{
    const whole=await single(String(row.id)),said=whole?(await messages(String(row.id),whole)).messages.filter(message=>message.public):[]
    const answer=said.findLast(message=>message.from==='company'),{number,url,subject}=ticket(row)
    return answer?{number,url,subject,question:said[0]!.text,answer:answer.text,answered_at:answer.at}:null
   }))
   return answers.filter(answer=>answer!==null)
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
