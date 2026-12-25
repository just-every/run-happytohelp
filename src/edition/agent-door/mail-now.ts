import type {Env} from '../../platform/env'
import {REPLY_TOOL,START_TOOL} from '../../platform/agent-message-tools'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {replyDraft,shownMail} from './mail-shown'
import {sendingMailbox,startDraft} from './start'
import {audienceOf} from './start-people'
import {agentFiles} from '../../modules/agent-files/store'

/** The mail a saved request would send now, and whether it differs from what its page says. Null when it sends none. A request
 * of a version before 0.4.133 says nothing of the mail around its words, so it differs. */
export async function mailNow(env:Env,saved:SavedApproval){
 const items=(saved.summary as {items?:string[]}).items,projectId=await env.DB.prepare('SELECT project_id FROM h2h_business_project WHERE singleton=1').first<string>('project_id')
 if(!items||!projectId)return null
 const actor={id:saved.principal.person.id,projectId,role:'operator' as const}
 const draft=saved.tool===REPLY_TOOL?await replyDraft(env,actor,saved.args as Parameters<typeof replyDraft>[2])
  :saved.tool===START_TOOL?startDraft(actor,saved.args,await sendingMailbox(env,actor),(await audienceOf(env,actor,saved.args)).recipients):null
 if(!draft?.recipients.length)return null
 // A file of a request that is over may be gone. Then nobody can say what the mail would be now.
 if(draft.fileIds?.length&&(await agentFiles(env,projectId,draft.fileIds)).length!==draft.fileIds.length)return null
 const shown=await shownMail(env,draft,[],false)
 return {mail:shown.made.mails[0]?.mail??null,changed:!shown.items.every(item=>items.includes(item))}
}
