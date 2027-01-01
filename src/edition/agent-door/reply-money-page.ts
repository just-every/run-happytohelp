import type {Env} from '../../platform/env'
import type {Runtime} from '../../vendor/agent-base/modules/agent-door/types'
import {action,escape} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {MONEY_CHOICE,PRICE_CHOICE,RULE_CHOICE,priceLine,replySetting} from './reply-money-setting'

/** Separate forms so that editing ordinary sending, files or a price never opts into decisions. */
export async function replyMoneyPage(env:Env,rt:Runtime,owner:string|null){
 const current=await replySetting(env,rt)
 if(!current)return ''
 const {project,choice,revision,linked}=current,canSave=current.owner===owner
 const version=`<input name="revision" type="hidden" value="${escape(JSON.stringify(revision))}">`
 const value=(answer:string)=>version+`<input name="yes" type="hidden" value="${escape(answer)}">`
 const now=choice.allow?'Allow':'Ask first'
 const decision=canSave?action(MONEY_CHOICE,'Save reply choice','',version+`
  <label for="reply-choice">Your choice for future replies</label>
  <p><select name="yes" id="reply-choice"><option value="ask"${choice.allow?'':' selected'}>Ask first</option><option value="allow"${choice.allow?' selected':''}>Allow</option></select></p>`):''
 const rules=canSave?await env.DB.prepare("SELECT id,content FROM outside_rules WHERE project_id=? AND source='owner' ORDER BY created_at,id").bind(project).all<{id:string;content:string}>():null
 const available=rules?.results.filter(rule=>rule.content.length>=3&&rule.content.length<=300&&priceLine(rule.content))??[]
 const selected=choice.prices.length+available.filter(rule=>choice.rules.includes(rule.id)).length
 const prices=available.map(({id,content})=>{
  const enabled=choice.rules.includes(id)
  return `<div class="field"><p class="words">${escape(content)}</p>${action(RULE_CHOICE,enabled?'Stop quoting this rule':'Allow this exact quote','class="secondary"',value(id))}</div>`
 }).join('')
 const quotes=canSave?`<details id="reply-prices"><summary>Prices your agent may quote${selected?' · '+selected+' saved':''}</summary>
  <p>Even with Ask first, you can let your agent repeat a price like one in a published help article. Use public wording, one complete reply per line with a price in digits. Leave out promises and refusals. Your agents can read these lines and send them to customers here or in the other desk.</p>
  ${action(PRICE_CHOICE,'Save prices','class="secondary"',version+`<label for="price-lines">Exact replies</label><textarea id="price-lines" name="yes" rows="3" maxlength="2000" placeholder="The blue vase costs $36.">${escape(choice.prices.join('\n'))}</textarea><p class="meta">Remove a line and save to stop using it.</p>`)}
  ${prices?`<div class="field"><h3>Prices in your help desk rules</h3><p>Choose a rule you trust. An admin may have written it. Only an exact quote citing that rule in the connected desk qualifies. Removing the rule ends this permission.</p>${prices}</div>`:''}
 </details>`:''
 return `<div class="field" id="reply-money"><h3>Replies about money · ${now}</h3>
 <p>With <strong>Allow</strong>, your agents can quote a new price, promise a refund or refuse a discount without your review. This applies only to direct replies to the customer who wrote here, in Freshdesk or in Zendesk. Anyone with ticket access can read it.</p>
 <p class="meta">${linked?'Your Business still controls sending. Personal keys here still need approval.':'Sending outside the company needs its own permission.'} Limits, stricter rules and requests for your answer still apply. This covers no payments, first messages, extra recipients, files or scheduled sends.</p>
 <p class="meta">Save <strong>Ask first</strong> to turn this off. It cannot recall a reply. Separate price and small-sum rules still apply.</p>
 ${decision}${quotes}</div>`
}
