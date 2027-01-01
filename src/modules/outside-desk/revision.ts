import {createHash} from 'node:crypto'
import type {Env} from '../../platform/env'
import type {DeskMessage,DeskThread} from './contract'
import {ownColumns,type OwnWrite} from './own-notes'
import type {RuleRow,TicketRow} from './store'
import {sameWords} from './words'

/** What an agent was shown before it wrote, in one value: the ticket with its private notes, and the owner's rules. The last public
 * message alone does not say that a teammate left a note since, or that a rule is new or gone. */
export interface Evidence {revision:string;rules:RuleRow[];
 /** Everything HappyToHelp wrote on this ticket, oldest first. */
 own:OwnWrite[]}
const newestSeen=50
const short=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,24)
const rulesPart=(rules:readonly RuleRow[])=>short(rules.map(({id,content})=>[id,content]))
/** A note HappyToHelp wrote tells the agent nothing new. In a desk where a note can be edited, one that a person changed does. The
 * desk may show a note before its number is stored here, so an unnumbered one is known by its words. */
const isOwn=(message:DeskMessage,own:readonly OwnWrite[],editable:boolean)=>!message.public&&message.from==='company'&&own.some(({kind,remote_id,body})=>kind==='note'&&(
 remote_id===message.id?!editable||body===null||sameWords(body,message.text):remote_id===null&&body!==null&&sameWords(body,message.text)))

/** Read after the thread, so that a note HappyToHelp put there meanwhile is known as its own. */
export async function evidence(env:Env,ticket:TicketRow,thread:DeskThread,editable:boolean):Promise<Evidence>{
 const [rules,own]=await env.DB.batch([env.DB.prepare('SELECT id,content,source FROM outside_rules WHERE project_id=? ORDER BY created_at,id').bind(ticket.project_id),
  env.DB.prepare(`SELECT ${ownColumns} FROM outside_writes WHERE project_id=? AND ticket_id=? ORDER BY created_at,id`).bind(ticket.project_id,ticket.id)]) as unknown as [{results:RuleRow[]},{results:OwnWrite[]}]
 const others=thread.messages.filter(message=>!isOwn(message,own.results,editable)).slice(-newestSeen)
 const messages=short(others.map(({id,public:shown,text})=>[id,shown,text]))
 const recipient=short([thread.directRequester,thread.customer.email]),status=short([thread.ticket.status,thread.ticket.status_code])
 return {revision:`${messages}.${rulesPart(rules.results)}.${recipient}.${status}`,rules:rules.results,own:own.results}
}
/** Whether these are still the rules a revision was made with. */
export const sameRules=(revision:unknown,rules:readonly RuleRow[])=>String(revision).split('.')[1]===rulesPart(rules)
/** The same, asserted by the statement that stores a write. A rule is added or removed and never edited, so its id is enough. */
export const rulesGuard=(projectId:string,rules:readonly RuleRow[])=>({sql:`(SELECT json_group_array(id) FROM (SELECT id FROM outside_rules WHERE project_id=? ORDER BY created_at,id))=?`,params:[projectId,JSON.stringify(rules.map(({id})=>id))]})
