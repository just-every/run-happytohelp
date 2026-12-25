import type {Env} from '../../../platform/env'
import {ToolRefusal,type ToolContext} from '../../../vendor/agent-base/modules/agent-door/index'
import {ANSWER_TOOL,DRAFT,LEARN as DESK_LEARN} from '../outside-desk-names'
import {asksOwner} from '../ask-owner'
import {correctedIn,corrections} from './known'
import {LEARN_TOOL} from './names'
import {readableFor} from './shown'
import {day,sentenceWith} from './words'

/** Words that were corrected do not go out again, and are not left as a draft, without a person's yes to them: no lasting yes covers them.
 * The agent hears it at once and writes what was wanted, so nobody has to correct the same thing twice. Only the exact words are
 * compared. One that it marks for the owner goes to him, with the correction beside it. */
export async function requireUncorrected(env:Env,ctx:ToolContext,tool:string,args:Record<string,unknown>,projectId:string,words:string|null,people:readonly string[]){
 if(!words||asksOwner(tool,args))return
 const found=await correctedIn(env,projectId,await corrections(env,projectId,ctx.origin),words,people)
 if(!found)return
 const {item}=found,desk=tool===ANSWER_TOOL||tool===DRAFT,[readable]=await readableFor(env,ctx,projectId,[item],desk)
 const says=item.says??undefined,who=item.by==='owner'?'The owner':'A teammate'
 throw new ToolRefusal('corrected_words',undefined,{reason:`Nothing was sent or saved. ${who} corrected these words on ${day(item.at)}: “${sentenceWith(words,found.words)}”`,correction:item.id,
  ...(readable?{...(says?{rule:says}:{}),...(item.note?{owner_note:item.note}:{}),...(item.sent?{sent_instead:item.sent}:{})}:{}),
  next:`Write it as the correction wants it and in other words than these, with a new idempotency_key.${item.how==='learned'?'':` If this sentence is not what was wrong, first settle the correction with ${desk?DESK_LEARN:LEARN_TOOL}, quoting only the wrong words in instead_of.`}${tool.endsWith('.draft')||tool.startsWith('happytohelp.articles')?'':' If these very words are right for this customer, ask the owner: repeat the call with ask_owner and why.'}`})
}
