import type {Env} from '../../platform/env'
import {errorReason} from '../../platform/error-reason'
import type {SavedApproval} from '../../vendor/agent-base/modules/agent-door/approvals'
import {escape} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {mailNow} from './mail-now'

const changed=`<div class="notice" data-mail-changed><p><strong>This email would now leave differently from what is written here.</strong></p>
 <p>The name, the line about AI, the signature or the sender has changed since this was asked, or it was asked before HappyToHelp showed whole emails here. A yes sends nothing. Your agent has to ask you again, and then you see the email as it is now.</p></div>`
/** Beside the words of a request, the mail as its reader sees it, made now by the functions that send it. The words are what a
 * yes covers. When the mail would leave otherwise by now, the page says that the yes is refused. */
export async function withMailView(env:Env,approvalId:string|undefined,page:Response):Promise<Response>{
 if(!approvalId||page.status!==200)return page
 const row=await env.DB.prepare("SELECT saved FROM agent_door_approvals WHERE id=? AND state='pending'").bind(approvalId).first<{saved:string}>()
 if(!row)return page
 const html=await page.text(),start=html.indexOf('<div data-approval-summary>'),end=start<0?-1:html.indexOf('</div>',start)
 if(end<0||!html.includes('data-approval-state="pending"'))return new Response(html,page)
 let added=''
 try{
  const now=await mailNow(env,JSON.parse(row.saved) as SavedApproval)
  if(now?.changed)added=changed
  else if(now?.mail)added=`<div data-mail-view><h2>The email as your customer sees it</h2><iframe sandbox="" title="The email as your customer sees it" srcdoc="${escape(`<!doctype html><meta name="viewport" content="width=device-width">${now.mail.html}`)}" style="width:100%;height:18rem;border:1px solid #bbb;border-radius:6px;background:#fff"></iframe></div>`
 }catch(error){
  console.error('Mail view unavailable',errorReason(error))
  added='<p class="meta">The formatted email could not be shown now. The words above are the ones your customer gets.</p>'
 }
 const at=end+'</div>'.length,headers=new Headers(page.headers),policy=headers.get('content-security-policy')
 // The frame runs nothing and can open nothing. It needs the colours and pictures of the signature.
 if(added.includes('<iframe')&&policy)headers.set('content-security-policy',policy.replace("img-src 'self'","img-src 'self' https:")+"; style-src-attr 'unsafe-inline'")
 return new Response(html.slice(0,at)+added+html.slice(at),{status:page.status,headers})
}
