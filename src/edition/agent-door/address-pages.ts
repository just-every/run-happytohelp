import type {Env} from '../../platform/env'
import {escape} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {addressYeses} from './address-yes'
import type {AskedAddress} from './address-door'
import {isPage,twoYeses} from './kind-pages'

/** What the owner's pages say of a lasting yes to one address, beside what the shared pages say of any. */
export const addressStillAsks='What still asks you: every mail to another address, each one that somebody else gets too, each one about giving or changing money, each sum you have not published and each one your manager marks for you. Files follow your choice under Agent policy.'
const nameOf=(address:string|null)=>address?`Mails to ${address}`:'Mails to an address that was erased. Nothing goes out under this'

export async function withAddress({surface,address}:AskedAddress,response:Response){
 if(!response.ok)return response
 if(!isPage(response)){
  const body=await response.json() as {approval?:{state?:string}}
  if(body.approval?.state==='pending')Object.assign(body.approval,{address:{address,still_asks:addressStillAsks,yes_to_this_one_only:'Answer with yes "once" instead.'}})
  return Response.json(body,response)
 }
 const page=await response.text()
 if(!page.includes('<p data-approval-standing>'))return new Response(page,response)
 const lasting=page.includes('name="yes" value="standing"')
 const shown=page.replace(/<p data-approval-standing>[^<]*<\/p>/,words=>`${words}<div class="field" data-mail-address="${escape(surface)}"><h2>${escape(address)}</h2><p>HappyToHelp checks each time that this address alone gets the mail.${lasting?` ${addressStillAsks}`:''}</p></div>`)
 return new Response(lasting?twoYeses(shown,'Yes, to this address from now on'):shown,response)
}

/** The owner's lasting yeses, with the address of each. */
export async function withStandingAddresses(env:Env,request:Request,response:Response){
 if(!response.ok)return response
 const one=/^\/agents\/standing\/([^/]+)\/?$/.exec(new URL(request.url).pathname)?.[1]
 if(!isPage(response)){
  const body=await response.json() as {standing:{id:string}|{id:string}[]},entries=[body.standing].flat()
  for(const row of await addressYeses(env,entries.map(entry=>entry.id)))Object.assign(entries.find(entry=>entry.id===row.id)!,{address:row.address})
  return Response.json(body,response)
 }
 const page=await response.text(),ids=one?[one]:[...page.matchAll(/data-standing-id="([^"]+)"/g)].map(match=>match[1]!),rows=ids.length?await addressYeses(env,ids):[]
 if(!one)return new Response(rows.reduce((page,row)=>page.replace(new RegExp(`(data-standing-id="${row.id}">)[^<]*`),(_,open)=>open+escape(nameOf(row.address))),page),response)
 const [row]=rows
 if(!row)return new Response(page,response)
 const sent=await env.DB.prepare(`SELECT count(*) n FROM agent_door_audit WHERE json_extract(evidence,'$.standing')=? AND json_extract(row,'$.outcome')='done'`).bind(one).first<number>('n')
 return new Response(page.replace(/<h1>[^<]*<\/h1>/,()=>`<h1>${escape(nameOf(row.address))}</h1>`).replace(/<div class="actions">|<\/section>/,found=>`<p>${addressStillAsks}</p><p data-address-sent="${sent}">${sent} ${sent===1?'mail':'mails'} went out under it.</p>${found}`),response)
}
