import {HTTPException} from 'hono/http-exception'

/** A workspace's AI reply mode, `project_settings.settings_json.ai_reply_mode`.
 * `auto`: AI replies reach customers (absent means auto). `draft`: AI writes only
 * drafts for the team; no AI-authored message reaches a customer. `off`: no AI generation. */
export const AI_REPLY_MODES=['auto','draft','off'] as const
export type AiReplyMode=typeof AI_REPLY_MODES[number]

/** The three exact lowercase values; anything else is refused before anything is written. */
export function parseReplyMode(value:unknown):AiReplyMode{
 if(typeof value==='string'&&(AI_REPLY_MODES as readonly string[]).includes(value))return value as AiReplyMode
 throw new HTTPException(400,{message:'AI replies must be auto, draft or off'})
}

/** What the linked Business's policy says of messages to customers, kept beside the mode as `ai_reply_rule:{rule,held}`
 * by edition/agent-door/ai-rule: it asks first, or allows none. `held`: the rule, and nobody here, made the mode draft. */
export type BusinessRule='approval'|'blocked'

/** The effective mode of a workspace settings object. */
export const replyMode=(settings:any):AiReplyMode=>settings?.ai_reply_mode??'auto'

/** Who holds the assistant while agents are stopped or paused: the signed pause of the Business, the owner's Pause on the
 * Agents page, both, a Stop of a Business that may only ask, or a Stop that detached this installation for good. */
export type StoppedBy='business'|'here'|'both'|'business-here'|'detached'
/** While agents are stopped or paused, edition/agent-door/ai-stop sets the mode to off, which every automatic path reads
 * already, and keeps here what stood before. A mode somebody chose since, also under an older version, ends it. */
export const stopped=(settings:any):{by:StoppedBy;at:number;mode?:AiReplyMode;since?:number}|null=>settings?.ai_reply_stopped?.by&&settings.ai_reply_mode==='off'?settings.ai_reply_stopped:null
/** Why work of the assistant ended that a Stop or Pause cut short: Resume finds it by these words (ai-support/take-up). */
export const stoppedWork='Agents were stopped or paused'
/** The mode somebody or a rule chose, and when: what comes back by itself after a pause. Nothing does after a detaching Stop. */
export function chosenMode(settings:any):{mode:AiReplyMode;since?:number}{
 const held=stopped(settings)
 return held&&held.by!=='detached'?{mode:held.mode??'auto',since:held.since}:{mode:replyMode(settings),since:settings?.ai_reply_mode_since}
}
const holds:Record<StoppedBy,[why:string,until:string]>={
 business:['agents are stopped in your Business','you resume them there'],
 here:['agents are paused on the Agents page','you resume them there'],
 both:['agents are stopped in your Business and paused on the Agents page','you resume them in both places'],
 'business-here':['your Business stopped the agents','you resume them on the Agents page'],
 detached:['your Business stopped this HappyToHelp',''],
}

/** The mode in force and why, in one sentence: the same words for an agent, the AI page and Setup. */
export function replyModeBecause(settings:any):string{
 const held=stopped(settings)
 if(held){
  const [why,until]=holds[held.by],{mode}=chosenMode(settings)
  if(held.by==='detached')return `Off, because ${why}. Choose a mode on the AI page to start AI again.`
  if(mode==='off')return `Off, because that was chosen here. Also, ${why}.`
  return `Off for now, because ${why}. ${mode==='auto'?'Automatic':'Draft'} comes back by itself when ${until}. AI then ${mode==='auto'?'answers':'drafts for'} customers who still wait.`
 }
 const mode=replyMode(settings),rule=settings?.ai_reply_rule as {rule:BusinessRule;held:boolean}|undefined
 const asks=rule?.rule==='blocked'?'your Business does not allow customer messages':'your Business asks before customer messages'
 if(mode==='auto')return rule?`Automatic, because that was chosen here, although ${asks}.`:'Automatic, because no rule asks before customer messages.'
 // A quiet start writes the mode without the time of a choice.
 const started=mode==='draft'&&settings.automatic_messages?.start==='off'&&!settings.ai_reply_mode_since
 return `${mode==='draft'?'Draft':'Off'}, because ${rule?.held?asks:started?'this workspace started that way':'that was chosen here'}.`
}

/** The effective mode of the project named by the SQL expression, read inside the guarded statement. */
export const replyModeSql=(projectIdExpr:string)=>`COALESCE((SELECT json_extract(settings_json,'$.ai_reply_mode') FROM project_settings WHERE project_id=${projectIdExpr}),'auto')`
/** AI may write to a customer (replies, proactive help, AI-authored mail). */
export const customerAiSql=(projectIdExpr:string)=>`${replyModeSql(projectIdExpr)}='auto'`
/** An automatic reply may answer the visitor turn named by the SQL expression (its created_at): only one
 * written since the workspace's latest mode change, so a turn from a draft or off period is never answered later. */
export const answerableTurnSql=(projectIdExpr:string,createdAtExpr:string)=>`${createdAtExpr}>=COALESCE((SELECT json_extract(settings_json,'$.ai_reply_mode_since') FROM project_settings WHERE project_id=${projectIdExpr}),0)`
/** AI may generate at all (drafts for the team included). */
export const aiGenerationSql=(projectIdExpr:string)=>`${replyModeSql(projectIdExpr)}<>'off'`
/** A generation of the kind named by the SQL expression may run: a reply only in auto, anything else unless off. */
export const generationKindSql=(projectIdExpr:string,kindExpr:string)=>`(${kindExpr}<>'reply' OR ${customerAiSql(projectIdExpr)}) AND ${aiGenerationSql(projectIdExpr)}`

/** The current mode of one workspace. */
export async function workspaceReplyMode(db:D1Database,projectId:string):Promise<AiReplyMode>{
 const row=await db.prepare(`SELECT ${replyModeSql('?')} mode`).bind(projectId).first<{mode:AiReplyMode}>()
 return row?.mode??'auto'
}

/** Why the assistant is held in this workspace, or null while no Stop or Pause holds it. */
export async function stoppedBecause(db:D1Database,projectId:string):Promise<string|null>{
 const settings=JSON.parse(await db.prepare('SELECT settings_json FROM project_settings WHERE project_id=?').bind(projectId).first<string>('settings_json')??'{}')
 return stopped(settings)?replyModeBecause(settings):null
}

/** Whether a mode allows a generation kind: a customer reply only in auto, a draft unless off. */
export const allowsGeneration=(mode:AiReplyMode,kind:string)=>mode!=='off'&&(kind!=='reply'||mode==='auto')

/** An explicit AI request the workspace's mode refuses. */
export class AiReplyModeRefused extends Error{
 readonly status=409
 readonly code:'AI_REPLY_MODE_DRAFT'|'AI_REPLY_MODE_OFF'
 constructor(mode:AiReplyMode,held:string|null=null){
  const code=mode==='off'?'AI_REPLY_MODE_OFF':'AI_REPLY_MODE_DRAFT'
  super(held?`${code}: Pause and Stop hold AI drafts too, also the ones you ask for yourself. ${held}`:mode==='off'?`${code}: AI is off for this workspace`:`${code}: AI writes drafts only in this workspace; send the reply yourself`)
  this.code=code
 }
}
/** That refusal in the words that fit: a Stop or Pause says so, and says what ends it. */
export const replyModeRefusal=async(db:D1Database,projectId:string,mode:AiReplyMode)=>new AiReplyModeRefused(mode,mode==='off'?await stoppedBecause(db,projectId):null)
