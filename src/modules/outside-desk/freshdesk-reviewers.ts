import {isDenied,type DeskReviewer} from './contract'

// A single plain mailbox from a contact record. No display names, comments or lists.
const mailbox=(value:unknown):value is string=>typeof value==='string'&&value.length<=254&&
 /^[A-Za-z0-9_+'-]+(?:\.[A-Za-z0-9_+'-]+)*@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(value)
const address=(value:unknown)=>typeof value==='string'?value.trim().toLowerCase():''
/** The contact and ticket IDs must already match. An optional From field can veto a reply,
 * never supply its address. Accept one mailbox, with or without a simple display name. */
export function directSender(requester:unknown,from:unknown){
 if(!mailbox(requester))return false
 if(from===undefined)return true
 if(typeof from!=='string'||/[\r\n]/.test(from))return false
 const raw=from.trim(),one=raw.match(/^(?:"[^"<>@]*"\s*|[^"<>@,;:]*)<([^<>]+)>$/)?.[1]??raw
 return mailbox(one)&&address(one)===address(requester)
}

const validId=(id:unknown):id is number=>Number.isSafeInteger(id)&&Number(id)>0

/** Freshdesk's contact.active means verified. The availability list, not 'available' (accepting
 * assignments), tells us about deactivation. Keep only unambiguous matches on both first pages. */
export async function freshdeskReviewers(read:(path:string)=>Promise<any>):Promise<DeskReviewer[]|null>{
 const [self,agents,status]=await Promise.all([read('agents/me'),read('agents?per_page=100'),read('agents?page=1&per_page=100&only=availability')])
  .catch(error=>{if(isDenied(error))return [];throw error})
 if(!validId(self?.id)||!mailbox(self.contact?.email)||!Array.isArray(agents)||!Array.isArray(status))return null
 return agents.flatMap(agent=>{
  const id=agent?.id,{name,email,active}=agent?.contact??{}
  if(!validId(id)||id===self.id||agent.type!=='support_agent'||agent.occasional!==false||agent.ticket_scope!==1||
   agent.deactivated!==undefined&&agent.deactivated!==false||
   active!==true||!mailbox(email)||address(self.contact?.email)===address(email)||typeof name!=='string'||!name.trim())return []
  const matches=(row:any)=>row?.id===id||address(row?.contact?.email)===address(email)||
   row?.user_data?.user?.id===id||address(row?.user_data?.user?.email)===address(email)
  const present=status.filter(matches),entry=present[0]
  if(agents.filter(matches).length!==1||present.length!==1||entry.id!==id||entry.contact?.email!==email||
   entry.contact.name!==name||entry.deactivated!==false||entry.contact.active!==undefined&&entry.contact.active!==true||
   entry.ticket_scope!==undefined&&entry.ticket_scope!==1||entry.type!==undefined&&entry.type!=='support_agent'||
   entry.occasional!==undefined&&entry.occasional!==false)return []
  const user=entry.user_data?.user
  if(entry.user_data!==undefined&&(!user||user.id!==id||user.name!==undefined&&user.name!==name||
   address(user.email)!==address(email)||user.active!==true||user.deleted!==false||user.helpdesk_agent!==true))return []
  return [{id:String(id),name,email}]
 })
}

/** Only a veto. Neither the requester nor the ticket's list of addresses supplies a destination. */
export function separateFromCustomer(row:any,messages:any[],person:DeskReviewer){
 const requester=row.requester
 if(!validId(row.requester_id)||requester?.id!==row.requester_id||String(row.requester_id)===person.id||!mailbox(requester.email))return false
 const different=(value:unknown)=>mailbox(value)&&address(value)!==address(person.email)
 const separate=(item:any)=>[item.cc_emails,item.bcc_emails,item.reply_cc_emails,item.fwd_emails,item.to_emails,item.ticket_cc_emails,item.ticket_bcc_emails]
  .every(list=>list==null||Array.isArray(list)&&list.every(different))
 return different(requester.email)&&separate(row)&&messages.every(item=>item.private===true||
  separate(item)&&(!item.incoming||item.from_email==null||different(item.from_email)))
}
