import type {Env} from '../../platform/env'
import {contactWritableSql} from '../../platform/contact-state'
import {memberAccess} from '../access/gate'
import {ticketScopeSql} from '../access/ticket-scope'
import {contactAvailableSql} from '../conversations/contact-privacy'
import {customerFacts,type FactView} from '../customers/facts/read'
import {memberReaders,visibleArticleSql} from '../knowledge/door'
import {renderKnowledgeFields} from '../knowledge/reference-store'
import {getTicket} from '../tickets/model'
import {compare,type Checked,type Source,type SourceRecord} from './compare'
import {calendarDay,normalNumber,readDetails,type Day,type NumberKind,type Reading,type Value} from './details'

export type Place='facts'|'messages'|'customer_details'|'articles'
/** Who reads the list. A place they may not open is not looked in, and `not_looked_in` says so. */
export interface Reader {projectId:string;userId:string;role:'owner'|'admin'|'operator'|'contact';sees:Record<Place,boolean>
 /** Only these articles, for a connected application that was given a few. */
 articles?:string[]}
/** The ticket a reply belongs to, or the people a first message goes to. `upTo` is the ticket as it stood at one message. */
export type Target={conversationId:string;upTo?:{revision:number;at:number}}|{contactIds:string[]}
export interface DraftSources {items:Checked[];more:number;not_looked_in:Place[]}

const maxFacts=200,maxMessages=200,maxArticles=10,maxArticleText=60000,maxNeedles=24,maxPeople=20
const iso=(time:number)=>new Date(time).toISOString()

/** For every date, amount, number and payment in a draft, where it is written down. Read when it is shown, so a
 * record that changed or was erased since shows as it is now. It changes nothing and decides nothing. */
export async function draftSources(env:Env,reader:Reader,target:Target,draft:string,at=Date.now()):Promise<DraftSources>{
 const settings=await env.DB.prepare("SELECT json_extract(settings_json,'$.timezone') zone FROM project_settings WHERE project_id=?").bind(reader.projectId).first<{zone:string|null}>()
 const zone=settings?.zone||'UTC',reading=readDetails(draft,at,zone)
 const not_looked_in=(Object.keys(reader.sees) as Place[]).filter(place=>!reader.sees[place])
 if(!reading.details.length)return {items:[],more:0,not_looked_in}
 const [person,articles]=await Promise.all(['contactIds' in target?peopleRecords(env,reader,target.contactIds.slice(0,maxPeople),zone):ticketRecords(env,reader,target,zone),
  reader.sees.articles?articleRecords(env,reader,reading):[]])
 return {...compare(reading,[...person,...articles]),not_looked_in}
}

async function ticketRecords(env:Env,reader:Reader,{conversationId,upTo}:Extract<Target,{conversationId:string}>,zone:string){
 // The reader's own ticket access, checked again here: it may have changed since the page was opened.
 const ticket=await getTicket(env,{id:reader.userId,projectId:reader.projectId,role:reader.role},conversationId)
 const [facts,messages,details]=await Promise.all([
  reader.sees.facts?factRecords(env,reader.projectId,ticket.contact_id,zone):[],
  reader.sees.messages?messageRecords(env,reader,conversationId,zone,upTo):{records:[],byCustomer:true},
  reader.sees.customer_details?detailRecords(env,reader.projectId,ticket.contact_id):[],
 ])
 const own:SourceRecord[]=[]
 if(reader.sees.messages){
  if(ticket.subject)own.push({...(messages.byCustomer?source('customer_message',conversationId,'The subject the customer wrote'):source('ticket',conversationId,'This ticket’s subject')),reading:readDetails(ticket.subject,null)})
  const names=new Map((await env.DB.prepare('SELECT id,name FROM ticket_fields WHERE project_id=?').bind(reader.projectId).all<{id:string;name:string}>()).results.map(field=>[field.id,field.name]))
  for(const [id,value] of Object.entries(ticket.fields as Record<string,unknown>))own.push(named(source('ticket',id,'Ticket field “'+(names.get(id)??id)+'”'),names.get(id)??'',value))
 }
 return [...facts,...details,...own,...messages.records]
}
async function peopleRecords(env:Env,reader:Reader,contactIds:string[],zone:string){
 const several=contactIds.length>1
 return (await Promise.all(contactIds.map(async id=>{
  const [facts,details]=await Promise.all([reader.sees.facts?factRecords(env,reader.projectId,id,zone):[],reader.sees.customer_details?detailRecords(env,reader.projectId,id):[]])
  // One text to many people: say whose record it is.
  const name=several?String((await env.DB.prepare('SELECT name FROM contacts WHERE project_id=? AND id=?').bind(reader.projectId,id).first<{name:string|null}>())?.name||id):''
  return [...facts,...details].map(record=>several?{...record,label:`${record.label}, about ${reader.sees.customer_details?name:id}`}:record)
 }))).flat()
}
const source=(from:Source['from'],id:string|null,label:string,at:string|null=null,link:string|null=null):Source=>({from,id,label,at,link})
/** A field with its own name, so "Order number: 10482" reads as an order number. */
function named(from:Source,name:string,value:unknown):SourceRecord{
 const text=(Array.isArray(value)?value:[value]).filter(item=>['string','number'].includes(typeof item)).join(', ')
 const number=/^[^\s]*\d{3}[^\s]*$/.test(text)&&!/^\d+[.,]\d{1,2}$|^\d{4}-\d{2}-\d{2}/.test(text)?[numberValue(text,/invoice|rechnung|factur/i.test(name)?'invoice':/order|bestell|command|pedido/i.test(name)?'order':/track/i.test(name)?'tracking':'other')]:[]
 return {...from,reading:readDetails(text,null),fields:number,line:text}
}
const numberValue=(text:string,of:NumberKind):Value=>({kind:'number',number:normalNumber(text),of})

// A shipment is often filed under its order, so its reference alone does not say which number it is.
const numberOf:Record<string,NumberKind>={order:'order',invoice:'invoice',booking:'booking'}
const open=/\b(?:due|overdue|open|pending|outstanding|expected|fail(?:ed|s)?|declined|unpaid|fällig|offen|überfällig|dû|impayée?|pendiente|vencid[oa]|scadut[oa]|openstaand)\b/i
async function factRecords(env:Env,projectId:string,contactId:string,zone:string){
 return (await customerFacts(env,projectId,contactId,maxFacts)).facts.map(fact=>factRecord(fact,zone))
}
export function factRecord(fact:FactView,zone:string):SourceRecord{
 const reading=readDetails(fact.text,Date.parse(fact.happened_at),zone),fields:Value[]=[]
 if(fact.amount!==null)fields.push({kind:'amount',amount:Number(fact.amount),currency:fact.currency})
 for(const moment of [fact.happened_at,fact.due])if(moment)fields.push({kind:'date',days:daysOf(moment,zone)})
 // One tool may name two things about an order 1001 and 1001/payment.
 for(const part of new Set([fact.reference,...fact.reference.split(/[\s/:,]+/)]))if((part.match(/\d/g)?.length??0)>=3)fields.push(numberValue(part,numberOf[fact.kind]??'other'))
 if((fact.kind==='payment'||fact.kind==='refund')&&!reading.details.some(detail=>detail.value.kind===fact.kind))fields.push({kind:fact.kind,not:open.test(fact.text)})
 return {...source('fact',fact.fact_id,`${fact.source}: ${fact.kind.replaceAll('_',' ')} ${fact.reference}`,fact.as_of,fact.link),kind:fact.kind,reading,fields,
  line:[fact.text,...fact.amount===null?[]:[`${fact.amount} ${fact.currency}`],fact.happened_at.slice(0,10),...fact.due?[`due ${fact.due.slice(0,10)}`]:[]].join(' · ')}
}
/** A moment late in the evening is already the next day for a team further east. Either date is right. */
function daysOf(moment:string,zone:string):Day[]{
 if(moment.length===10){const [y,m,d]=moment.split('-').map(Number);return [{y,m,d}]}
 return [calendarDay(Date.parse(moment)),calendarDay(Date.parse(moment),zone)]
}

async function messageRecords(env:Env,reader:Reader,conversationId:string,zone:string,upTo?:{revision:number;at:number}){
 const {results}=await env.DB.prepare(`SELECT m.id,m.actor_role,m.content,m.created_at,EXISTS(SELECT 1 FROM message_authorship a WHERE a.message_id=m.id AND a.project_id=m.project_id AND a.source_kind='business-agent') agent,
   (SELECT first.actor_role FROM messages first WHERE first.conversation_id=m.conversation_id AND first.actor_role<>'system' ORDER BY first.revision LIMIT 1) opened_by
  FROM messages m JOIN conversations c ON c.id=m.conversation_id AND c.project_id=m.project_id WHERE m.project_id=? AND m.conversation_id=? AND m.erased_at IS NULL AND m.actor_role<>'system' AND m.revision<=? AND m.created_at<=?
   AND ${ticketScopeSql('?')} AND ${contactAvailableSql()} ORDER BY m.revision DESC LIMIT ?`).bind(reader.projectId,conversationId,upTo?.revision??Number.MAX_SAFE_INTEGER,upTo?.at??Number.MAX_SAFE_INTEGER,reader.userId,maxMessages)
  .all<{id:string;actor_role:string;content:string;created_at:number;agent:number;opened_by:string|null}>()
 const texts=await renderKnowledgeFields(env,reader.projectId,results.map(row=>row.content),memberReaders(reader.userId))
 return {byCustomer:results[0]?.opened_by==='contact',records:results.map((row,index):SourceRecord=>({
  ...row.actor_role==='contact'?source('customer_message',row.id,'The customer’s message',iso(row.created_at))
   :row.agent?source('agent_message',row.id,'An agent’s earlier message here',iso(row.created_at))
   :row.actor_role==='ai'?source('assistant_message',row.id,'The AI assistant’s earlier message here',iso(row.created_at))
   :source('team_message',row.id,'Your team’s earlier message here',iso(row.created_at)),
  reading:readDetails(texts[index],row.created_at,zone),sent:[calendarDay(row.created_at),calendarDay(row.created_at,zone)]}))}
}

async function detailRecords(env:Env,projectId:string,contactId:string):Promise<SourceRecord[]>{
 const row=await env.DB.prepare(`SELECT ct.id,ct.external_id,json_extract(ct.metadata_json,'$.custom_fields') fields FROM contacts ct WHERE ct.project_id=? AND ct.id=? AND ${contactWritableSql('ct')}`).bind(projectId,contactId).first<{id:string;external_id:string|null;fields:string|null}>()
 if(!row)return []
 const custom=row.fields?JSON.parse(row.fields) as unknown:null
 return [...row.external_id?[named(source('customer_details',row.id,'The customer’s details, their id in your own system'),'',row.external_id)]:[],
  ...custom&&typeof custom==='object'&&!Array.isArray(custom)?Object.entries(custom).map(([name,value])=>named(source('customer_details',`${row.id}:${name}`,`The customer’s details, “${name.replaceAll('_',' ')}”`),name,value)):[]]
}

/** Published articles that could carry a detail: those with one of its values or several of its words. */
async function articleRecords(env:Env,reader:Reader,draft:Reading):Promise<SourceRecord[]>{
 const access=await memberAccess(env.DB,reader.projectId,reader.userId)
 if(!access)return []
 const needles=needlesOf(draft)
 if(!needles.length)return []
 const {results}=await env.DB.prepare(`WITH text AS MATERIALIZED (
   SELECT a.id,a.title,a.content||char(10)||a.summary content FROM knowledge_articles a WHERE a.project_id=?1 AND a.status='published'
   UNION ALL SELECT a.id,coalesce(json_extract(t.published_json,'$.title'),a.title),coalesce(json_extract(t.published_json,'$.content'),'')||char(10)||coalesce(json_extract(t.published_json,'$.summary'),'')
    FROM knowledge_translations t JOIN knowledge_articles a ON a.id=t.article_id WHERE a.project_id=?1 AND a.status='published' AND t.published_json IS NOT NULL AND t.published_source_version=a.publication_version),
  scored AS MATERIALIZED (SELECT text.*,(SELECT sum(json_extract(needle.value,'$[1]')) FROM json_each(?2) needle WHERE instr(lower(text.title||' '||text.content),json_extract(needle.value,'$[0]'))>0) score FROM text
   WHERE (?3 IS NULL OR text.id IN (SELECT value FROM json_each(?3))) AND (?4 IS NULL OR text.id IN (SELECT value FROM json_each(?4))))
  SELECT scored.id,scored.title,substr(scored.content,1,${maxArticleText}) content FROM scored JOIN knowledge_articles a ON a.id=scored.id WHERE scored.score>=2 AND ${visibleArticleSql('a',memberReaders(reader.userId))} ORDER BY scored.score DESC,scored.id LIMIT ${maxArticles}`)
  .bind(reader.projectId,JSON.stringify(needles),access.knowledgeArticleIds&&JSON.stringify(access.knowledgeArticleIds),reader.articles?JSON.stringify(reader.articles):null).all<{id:string;title:string;content:string}>()
 return results.map(row=>({...source('article',row.id,`Published article “${row.title}”`),reading:readDetails(articleWords(row.content),null)}))
}
function needlesOf(draft:Reading){
 const out=new Map<string,number>()
 for(const {value,text} of draft.details){
  if(value.kind==='number')out.set(text.toLowerCase(),5)
  if(value.kind==='amount'){const [whole,cents]=value.amount.toFixed(2).split('.');for(const form of cents==='00'?[whole]:[`${whole}.${cents}`,`${whole},${cents}`])out.set(form,3)}
  if(value.kind==='date')for(const {m,d} of value.days.slice(0,2))for(const form of [`${d}. `,`${d} `,`-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`])out.set(form,1)
 }
 for(const sentence of draft.sentences){
  if(!draft.details.some(detail=>detail.start>=sentence.start&&detail.end<=sentence.end))continue
  // SQLite lowers only plain letters, so a word is looked for up to its first other letter.
  for(const word of sentence.text.toLowerCase().match(/[a-z]{5,}/g)??[])if(out.size<maxNeedles)out.set(word.slice(0,7),1)
 }
 return [...out]
}
const entities:Record<string,string>={amp:'&',nbsp:' ',euro:'€',pound:'£',lt:'<',gt:'>',quot:'"','#39':"'"}
export const articleWords=(html:string)=>html.replace(/<\/(?:p|li|h\d|tr|div)>|<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&(#39|[a-z]+);/gi,(whole,name)=>entities[name.toLowerCase()]??whole)
