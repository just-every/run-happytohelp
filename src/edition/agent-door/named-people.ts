import type {Env} from '../../platform/env'
import {START_TOOL} from '../../platform/agent-message-tools'
import {wishAddresses} from '../../modules/customers/opt-outs/bring'
import {bringName} from './opt-outs'
import {FILE_TOOL} from './files-add'

/** The contact ids and addresses a call names outright, rather than through a ticket. */
function named(tool:string,args:Record<string,unknown>):unknown[]{
 if(tool===START_TOOL)return [...Array.isArray(args.people)?args.people:[],...[(args.new_person as {email?:unknown}|undefined)?.email].flatMap(email=>typeof email==='string'?[email.trim()]:[])]
 if(tool===FILE_TOOL)return typeof args.for==='string'?[args.for.trim()]:[]
 if(tool===bringName)return Array.isArray(args.wishes)?wishAddresses(args.wishes):[]
 if(tool==='happytohelp.facts.record')return Array.isArray(args.facts)?args.facts.flatMap(fact=>[fact?.customer??[],fact?.email??[]].flat()):[]
 return tool==='happytohelp.facts.update'&&typeof args.customer==='string'?[args.customer]:[]
}
/** A held message names the address it claims, which only its stored row holds. */
async function heldPeople(env:Env,id:string){
 const row=await env.DB.prepare('SELECT s.from_address FROM suspended_emails s JOIN h2h_business_project link ON link.project_id=s.project_id WHERE s.id=?').bind(id).first<{from_address:string}>()
 return row?.from_address?[row.from_address]:[]
}
/** Whether one of them is being erased right now. */
export async function namesPersonBeingErased(env:Env,tool:string,args:Record<string,unknown>){
 const people=tool.startsWith('happytohelp.held_mail.')&&typeof args.id==='string'?await heldPeople(env,args.id):named(tool,args)
 return people.length>0&&!!await env.DB.prepare(`SELECT 1 FROM h2h_business_project link JOIN json_each(?) person
  JOIN contacts contact ON contact.project_id=link.project_id AND (contact.id=person.value OR lower(contact.email)=lower(person.value))
  WHERE json_extract(contact.metadata_json,'$.is_erasing')=1`).bind(JSON.stringify(people)).first()
}
