import type {Env} from '../../platform/env'
import {REPLY_TOOL,START_TOOL} from '../../platform/agent-message-tools'
import {workflowNow} from '../../modules/workflows/clock'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {EffectGuard} from '../../vendor/agent-base/modules/agent-door/effect-types'
import type {ToolDefinition} from '../../vendor/agent-base/modules/agent-door/types'
import {endChoices} from '../../vendor/agent-base/modules/agent-door/standing-end'
import {digest} from '../../vendor/agent-base/modules/agent-door/execution'
import {recheck} from './reply-plan'
import {wordsOf} from './owner-today'
import {reviewedTicket,type TicketState} from './owner-answers'
import {ANSWER_TOOL} from './outside-desk-names'
import {isAddress} from './address-yes'
import {fileIdsOf} from './files-with-mail'
import {kindId,isKind} from './answer-kind-names'
import {kindRecord} from './answer-kinds'
import {judged,stillAsks,recordWords} from './kind-pages'
import type {PressContent} from './native-press-wire'

interface Display {
 content:PressContent
 until?:string
 ticket?:TicketState
 guard?:EffectGuard
}
const mediaSql=`SELECT json_group_array(json_array(id,filename,content_type,size,object_key,uploaded_by)) files
 FROM (SELECT * FROM media WHERE id IN (SELECT value FROM json_each(?)) AND conversation_id=? AND project_id=? AND message_id IS NULL ORDER BY id)`

/** Start from the same words the tool plans and compares, before the old card's length limits.
 * Keep every warning outside the editable article or customer message.
 * `given`: his yes to the kind came with another request, so this one is for its own words, a named kind too.
 * `again`: this waiting request was marked before. A version before 0.4.128 could give it back without saying so. */
export async function pressContent(env:Env,origin:string,project:string,saved:SavedApproval,tool:ToolDefinition,standing:boolean,now:number,given=false,again=false):Promise<Display|null>{
 const {args}=saved,words=wordsOf(saved),lines=words.lines??[]
 const surface=saved.standing?.surface
 let allows=standing&&surface?tool.standing?.words[surface]:undefined
 if(standing&&!allows)return null
 const until=standing?endChoices(tool,now)?.[0]:undefined
 // An earlier yes that did nothing: he reads why the same words wait for him again.
 const back=again||!!saved.returned
 const returned=back?[`You already said yes to this, and nothing was done. ${saved.returned?saved.returned.message+' ':''}It waits for you again, with the same words.`]:[]
 const scope=until?[`This permission lasts through ${until} (UTC).`]:[]
 // The native page names the address and offers to send just this one.
 if(!given&&(isAddress(surface)||args.ask_for_address===true&&standing))return null
 // The native page also offers a different choice, to send just this one. Never infer a
 // broader permission from the words. A local policy exception stays on the native page.
 if(!given&&(isKind(surface)||standing&&args.ask_for_kind===true)){
  if(!standing||!until||!isKind(surface,saved.tool)||args.ask_for_kind!==true||args.kind_id!==surface||
     typeof args.kind!=='string'||await kindId(saved.tool,project,args.kind)!==surface)return null
  allows=`Your yes sends this answer and lets your manager send later answers of the kind “${args.kind}” without asking. You can take this back under Agents in HappyToHelp.`
  if(saved.tool===REPLY_TOOL)allows+=' Files follow your choice under Agent policy in HappyToHelp.'
  scope.push(judged,stillAsks,recordWords(await kindRecord(env,surface)))
 }
 const display=(action:string,preview:PressContent['preview'],notes:string[]):Display=>{
  const notices=[...returned,...notes,...scope].filter(item=>item.trim())
  return {content:{action,preview,...allows?{allows}:{},...notices.length?{notices}:{},...back?{returned:true as const}:{}},until}
 }
 if(saved.tool==='happytohelp.articles.publish'){
  const article=await env.DB.prepare(`SELECT title,summary,content,slug,publication_version FROM knowledge_articles
   WHERE project_id=? AND id=? AND status='draft' AND source_revision=?`).bind(project,args.id,args.source_revision)
   .first<{title:string;summary:string;content:string;slug:string;publication_version:string}>()
  if(!article||!article.content.trim()||article.title!==words.subject)return null
  const {title,summary,content:markdown,slug,publication_version}=article
  if(args.words_sha256&&await digest([slug,title,summary,markdown])!==args.words_sha256)return null
  const at=lines.indexOf(`Public help article at /help/${project}/${slug}`)
  if(at<0||!args.words_sha256&&words.text!==markdown)return null
  const notices=lines.slice(0,at)
  if(lines.length>at+1+Number(!!summary.trim()))notices.push('This draft contains HTML. The help center displays HTML tags as text.')
  return {...display('Publish',{kind:'article',title,summary,markdown},notices),
   guard:{sql:`EXISTS(SELECT 1 FROM knowledge_articles WHERE project_id=? AND id=? AND status='draft' AND source_revision=? AND publication_version=?
    AND title=? AND summary=? AND content=? AND slug=?)`,values:[project,String(args.id),Number(args.source_revision),publication_version,title,summary,markdown,slug]}}
 }
 if([REPLY_TOOL,START_TOOL,ANSWER_TOOL].includes(saved.tool)){
  const {to,text}=words
  if(!to?.length||(!text?.trim()&&!(args.media_ids as string[]|undefined)?.length))return null
  // He opens the very file before he says yes, and only the request's own page has it.
  if(fileIdsOf(args).length)return null
  const subject=words.subject??(saved.tool===START_TOOL?String(args.subject).trim():'')
  const preview:PressContent['preview']=text?.trim()?{kind:'reply',to,subject,text}:
    {kind:'other',title:subject,lines:[...to.map(recipient=>'To '+recipient),'Attachments only']}
  const send=!given&&isKind(surface)?'Send and approve this kind':'Send'
  if(saved.tool===ANSWER_TOOL){
   const predicate=`FROM outside_desks d JOIN outside_tickets t ON t.project_id=d.project_id
    WHERE d.project_id=? AND d.state='connected' AND t.id=? AND t.state<>'erased'`
   const snapshot=`SELECT json_array(d.vendor,d.account,d.connected_at,d.author_id,d.author_name,
    t.number,t.opened_at,t.subject,t.customer_hash,t.last_public_id,t.state) AS target ${predicate}`
   const params=[project,String(args.id)]
   const ticket=await env.DB.prepare(`SELECT target,(SELECT at FROM agent_door_audit WHERE id=?) asked FROM (${snapshot})`)
    .bind(saved.decision_id,...params).first<{target:string;asked:string|null}>()
   if(!ticket)return null
   const {target,asked}=ticket,notice=recheck(asked,(args.owed as {by:string|null}|null)?.by??null,now)
   const dates=[...asked?['Proposed '+asked]:[],...notice?[notice]:[]]
   return {...display(send,preview,[...dates,...lines]),guard:{sql:'('+snapshot+')=?',values:[...params,target]}}
  }
  if(to.some(recipient=>recipient.includes('@')&&!recipient.includes(': ')))lines.push('HappyToHelp also shows this email as your customer sees it.')
  if(saved.tool!==REPLY_TOOL)return display(send,preview,lines)
  const seen=await reviewedTicket(env,origin,saved)
  if(!seen||seen.ticket.project_id!==project)return null
  const t=seen.ticket
  const guard:EffectGuard={sql:`EXISTS(SELECT 1 FROM conversations WHERE id=? AND project_id=? AND revision=? AND last_message_id IS ?
   AND ticket_version=? AND status_category=? AND mailbox_id IS ? AND subject IS ? AND channel=? AND contact_id=?)`,
   values:[t.id,project,t.revision,t.last_message_id,t.ticket_version,t.status_category,t.mailbox_id,t.subject,t.channel,t.contact_id]}
  const notes=[...lines,...seen.notices]
  if(Array.isArray(args.media_ids)&&args.media_ids.length){
   const params=[JSON.stringify(args.media_ids),t.id,project]
   const media=await env.DB.prepare(mediaSql).bind(...params).first<string>('files')
   if(!media||JSON.parse(media).length!==args.media_ids.length)return null
   guard.sql+=' AND ('+mediaSql+')=?';guard.values.push(...params,media)
   for(const [,name,type,size] of JSON.parse(media))notes.push(`${name} · ${type}, ${size} bytes`)
  }
  const at=Date.parse(String(args.send_at)),later=at>workflowNow(env)
  if(Number.isFinite(at)){
   if(!later)notes.push('That time has passed. Your yes sends this reply now.')
   if(later){guard.sql+=" AND julianday('now')<julianday(?)";guard.values.push(new Date(at).toISOString())}
  }
  return {...display(later?'Schedule':send,preview,notes),ticket:t,guard}
 }
 const other=[...words.to??[],...lines,...words.text?[words.text]:[]].filter(item=>item.trim())
 return other.length?display('Approve',{kind:'other',title:words.subject||tool.title,lines:other},[]):null
}
