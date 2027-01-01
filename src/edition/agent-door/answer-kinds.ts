import type {Env} from '../../platform/env'
import {REPLY_TOOL} from '../../platform/agent-message-tools'
import {laterAnswer} from '../../modules/outside-desk/outcome'
import {ticketUrl} from '../../modules/api-integrations/ticket-link'
import type {JsonSchema,ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {dayOf} from '../../vendor/agent-base/modules/agent-door/standing-end'
import {isKind} from './answer-kind-names'

/** What became of the answers an agent named as one kind, counted from what HappyToHelp holds itself. The agent's own word is only
 * which kind an answer is. */

type Named=Record<string,unknown>
const given=(args:Named)=>typeof args.kind_id==='string'?{id:args.kind_id,name:String(args.kind)}:null
const keepName=(env:Env,projectId:string,{id,name}:{id:string;name:string},guard:{sql:string;params:unknown[]})=>
 env.DB.prepare(`INSERT OR IGNORE INTO answer_kinds(id,project_id,name,created_at) SELECT ?,?,?,? WHERE ${guard.sql}`).bind(id,projectId,name,Date.now(),...guard.params)
/** The mark on one answer, written in the commit that stores the answer, so that neither is there without the other. `item`: a message here, or
 * a note or answer in the other desk. */
export function markKind(env:Env,projectId:string,args:Named,ctx:Pick<ToolContext,'approvers'>&{standing?:{standing:string}|null},item:{message:string}|{write:string}):D1PreparedStatement[]{
 const kind=given(args)
 if(!kind)return []
 const [id,table,column]='message' in item?[item.message,'messages','message_id']:[item.write,'outside_writes','write_id'],guard={sql:`EXISTS(SELECT 1 FROM ${table} WHERE id=?)`,params:[id]}
 return [keepName(env,projectId,kind,guard),
  env.DB.prepare(`INSERT OR IGNORE INTO answer_kind_marks(id,kind_id,${column},approved,standing_id,created_at) SELECT ?,?,?,?,?,? WHERE ${guard.sql}`)
   .bind(id,kind.id,id,Number(ctx.approvers.length>0),ctx.standing?.standing??null,Date.now(),...guard.params)]
}
/** The mark on a request that waits for the owner, from the request as it was saved. A repeated call finds it there. */
export async function markAsked(env:Env,approvalId:string){
 const kind="json_extract(a.saved,'$.args.kind_id')",from=`FROM agent_door_approvals a WHERE a.id=? AND ${kind} IS NOT NULL`
 await env.DB.batch([
  env.DB.prepare(`INSERT OR IGNORE INTO answer_kinds(id,project_id,name,created_at) SELECT ${kind},(SELECT project_id FROM h2h_business_project),json_extract(a.saved,'$.args.kind'),? ${from}`).bind(Date.now(),approvalId),
  env.DB.prepare(`INSERT OR IGNORE INTO answer_kind_marks(id,kind_id,for_kind,created_at) SELECT a.id,${kind},json_extract(a.saved,'$.standing.surface') IS ${kind},? ${from}`).bind(Date.now(),approvalId)])
}
export const markDeclined=(env:Env,approvalId:string)=>env.DB.prepare("UPDATE answer_kind_marks SET declined=1 WHERE id=? AND EXISTS(SELECT 1 FROM agent_door_approvals WHERE id=answer_kind_marks.id AND state='rejected')").bind(approvalId).run()

// A person's yes to the exact words, or a later reply that matched a draft. HappyToHelp can send its own draft in the other desk as an
// answer: that answer counts, and the draft beside it does not count a second time.
const sent="(m.message_id IS NOT NULL OR w.kind='answer' AND w.state='done')"
const draft=`(w.kind='note' AND ${laterAnswer('w.rests_on')} AND NOT EXISTS(SELECT 1 FROM outside_writes own WHERE own.project_id=w.project_id AND own.ticket_id=w.ticket_id AND own.base_id=w.base_id AND own.kind='answer' AND own.state='done'))`
const fate=`CASE WHEN m.declined=1 OR ${draft} AND w.outcome='thrown_away' THEN 'thrown_away' WHEN ${draft} AND w.outcome='sent_changed' THEN 'changed'
 WHEN ${sent} AND m.approved=1 OR ${draft} AND w.outcome='sent_as_written' THEN 'sent_as_written' WHEN ${sent} THEN 'sent_without_asking' END`
const joined='answer_kind_marks m LEFT JOIN outside_writes w ON w.id=m.write_id'
const until="(SELECT json_extract(yes.approvals,'$[#-1].until') FROM agent_door_approvals yes WHERE yes.id=s.granted_by_approval)"
export interface KindRecord {sent_as_written:number;changed:number;thrown_away:number;sent_without_asking:number}
interface Row extends KindRecord {name:string;stood:string|null;asked:string|null}
/** Each kind of one tool with its record, the one used last first. A draft in the other desk counts for the answers there. */
export const kindsStatement=(env:Env,tool:string,projectId:string|null)=>env.DB.prepare(`SELECT k.name,
  count(*) FILTER(WHERE f.fate='sent_as_written') sent_as_written,count(*) FILTER(WHERE f.fate='changed') changed,count(*) FILTER(WHERE f.fate='thrown_away') thrown_away,count(*) FILTER(WHERE f.fate='sent_without_asking') sent_without_asking,
  (SELECT json_object('approval',s.granted_by_approval,'at',s.granted_at,'back',s.revoked_at,'by',s.revoked_by,'until',${until}) FROM agent_door_standing_approvals s WHERE s.surface=k.id ORDER BY s.granted_at DESC LIMIT 1) stood,
  (SELECT json_object('id',q.id,'at',q.created_at,'declined',q.declined,'state',a.state,'expires',json_extract(a.saved,'$.expires_at')) FROM answer_kind_marks q LEFT JOIN agent_door_approvals a ON a.id=q.id WHERE q.kind_id=k.id AND q.for_kind=1 ORDER BY q.created_at DESC,q.rowid DESC LIMIT 1) asked
 FROM answer_kinds k JOIN (SELECT m.kind_id,m.created_at,${fate} fate FROM ${joined}) f ON f.kind_id=k.id
 WHERE k.project_id=coalesce(?,(SELECT project_id FROM h2h_business_project)) AND k.id LIKE ? GROUP BY k.id ORDER BY max(f.created_at) DESC,k.id LIMIT 50`).bind(projectId,tool+'.kind.%')

/** What the owner has said to a lasting yes for the kind, his last word first. */
function yesToKind({stood,asked}:Row,now:number){
 const yes=stood&&JSON.parse(stood) as {approval:string;at:string;back:string|null;by:string|null;until:string|null},ask=asked&&JSON.parse(asked) as {id:string;at:number;declined:number;state:string|null;expires:string|null}
 const ended=yes&&(yes.by==='system:ended'||!!yes.until&&yes.until<dayOf(now))
 if(yes&&(!yes.back&&!ended||!ask||ask.id===yes.approval||ask.at<Date.parse(yes.at)))
  return yes.back&&!ended?{yes_to_kind:'taken_back'}:ended?{yes_to_kind:'ended'}:{yes_to_kind:'stands',...(yes.until?{until:yes.until}:{})}
 if(!ask)return {yes_to_kind:'not_asked'}
 if(ask.declined||ask.state==='rejected')return {yes_to_kind:'no'}
 if(ask.state==='executed')return {yes_to_kind:'only_that_one'}
 return {yes_to_kind:['pending','executing'].includes(ask.state??'')&&now<Date.parse(ask.expires??'')?'waiting':'no_answer'}
}
export const kindsShown=(rows:readonly unknown[],now=Date.now())=>(rows as Row[]).map(row=>({kind:row.name,...yesToKind(row,now),
 sent_as_written:row.sent_as_written,changed:row.changed,thrown_away:row.thrown_away,sent_without_asking:row.sent_without_asking}))
export const kindsHere=async(env:Env)=>kindsShown((await kindsStatement(env,REPLY_TOOL,null).all()).results)
const approvals='yes_to_kind is what the owner said to a lasting yes for the kind: stands, with until as its last day; not_asked; waiting; no; only_that_one, which is a no to later ones; taken_back; ended; or no_answer. Only a Business supports a lasting yes to one kind. With a Business, when a kind that is not_asked was sent as written several times and hardly ever changed, offer it once with ask_for_kind on the next answer of that kind. After no, only_that_one or taken_back do not offer it again, unless he asks for it.'
export const kindsSchema:JsonSchema={type:'array',description:'The kinds of answer you have named here, the one used last first, with what HappyToHelp counted: sent_as_written by the owner or his team, changed before it was sent, thrown_away or declined, and sent_without_asking under a yes or the company’s policy. '+approvals,
 items:{type:'object',properties:{kind:{type:'string'},yes_to_kind:{enum:['not_asked','waiting','stands','no','only_that_one','taken_back','ended','no_answer']},until:{type:'string'},
  sent_as_written:{type:'integer'},changed:{type:'integer'},thrown_away:{type:'integer'},sent_without_asking:{type:'integer'}},required:['kind','yes_to_kind','sent_as_written','changed','thrown_away','sent_without_asking'],additionalProperties:false}}

export const deskKindsSchema:JsonSchema={...kindsSchema,description:'Answer kinds, most recent first. For drafts, sent_as_written, changed and thrown_away compare wording with a clearly later reply. A match cannot establish who used a draft or grant permission. A declined request also counts as thrown_away. sent_without_asking counts answers sent under policy or standing approval. '+approvals}

export interface KindItem {what:'sent_as_written'|'changed'|'thrown_away'|'sent_without_asking';ticket:string;url:string|null;at:string}
/** The last answers of a kind, or those that went out under one standing yes, each with the ticket to look at. */
export async function kindItemsOf(env:Env,origin:string,by:{kind:string}|{standing:string}):Promise<KindItem[]>{
 const [where,value]='kind' in by?['m.kind_id=?',by.kind]:['m.standing_id=?',by.standing]
 const {results}=await env.DB.prepare(`SELECT ${fate} what,m.created_at,w.number,t.url,c.id conversation,c.project_id,c.subject,a.id request,json_extract(a.saved,'$.summary.target.name') asked
  FROM ${joined} LEFT JOIN outside_tickets t ON t.id=w.ticket_id LEFT JOIN messages said ON said.id=m.message_id LEFT JOIN conversations c ON c.id=said.conversation_id
  LEFT JOIN agent_door_approvals a ON a.id=m.id WHERE ${where} AND ${fate} IS NOT NULL ORDER BY m.created_at DESC,m.rowid DESC LIMIT 10`).bind(value).all<Record<string,string|null>&{created_at:number;what:KindItem['what']}>()
 return results.map(row=>({what:row.what,at:new Date(row.created_at).toISOString(),
  ...(row.number?{ticket:'#'+row.number,url:row.url??null}:row.conversation?{ticket:row.subject||'Support ticket',url:ticketUrl(env,origin,row.project_id!,row.conversation)}
   :{ticket:row.asked??'Request',url:`${origin}/agents/approvals/${encodeURIComponent(row.request??'')}`})}))
}
export async function kindRecord(env:Env,kind:string):Promise<KindRecord>{
 const {results}=await env.DB.prepare(`SELECT fate,count(*) total FROM (SELECT ${fate} fate FROM ${joined} WHERE m.kind_id=?) WHERE fate IS NOT NULL GROUP BY fate`).bind(kind).all<{fate:keyof KindRecord;total:number}>()
 return {sent_as_written:0,changed:0,thrown_away:0,sent_without_asking:0,...Object.fromEntries(results.map(row=>[row.fate,row.total]))}
}
export interface StandingKindRow {id:string;surface:string;name:string|null;sent:number}
/** The standing approvals among `ids` that are for one kind, by name and with how many answers went out under each. */
export async function standingKinds(env:Env,ids:readonly string[]){
 const {results}=await env.DB.prepare(`SELECT s.id,s.surface,(SELECT name FROM answer_kinds WHERE id=s.surface) name,(SELECT count(*) FROM ${joined} WHERE m.standing_id=s.id AND ${sent}) sent
  FROM agent_door_standing_approvals s WHERE s.id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)).all<StandingKindRow>()
 return results.filter(row=>isKind(row.surface))
}
