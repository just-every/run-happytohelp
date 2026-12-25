import type {Env} from '../../platform/env'
import type {AgentDoorOptions} from '../../vendor/agent-base/modules/agent-door/index'
import {error,json} from '../../vendor/agent-base/modules/agent-door/errors'
import {action} from '../../vendor/agent-base/modules/agent-door/page-frame'
import {auditStatement} from '../../modules/audit/record'
import {saveSettings} from '../../modules/management/settings-save'
import {provesPerson} from './people'

export const FILE_POLICY='/agents/api/mail-files'
type Choice='policy'|'ask'
interface Rule {project_id:string;owner_user_id:string;choice:Choice|null;previous:number}

/** A missing choice beside existing rules means they predate files. Look before a save, including a Business renewal or
 * removal. A bare Pause can replace the signed document, and switching to local rules can move it to Business limits.
 * Neither a new revision nor a later edit to some other rule is permission to start sending files. */
export const fileRule=(env:Env)=>env.DB.prepare(`SELECT b.project_id,b.owner_user_id,json_extract(p.settings_json,'$.agent_mail_files') choice,
 (s.local_document IS NOT NULL OR coalesce(s.local_revision,0)>0 OR s.envelope IS NOT NULL
  OR EXISTS(SELECT 1 FROM agent_door_business_asks WHERE document IS NOT NULL)
  OR EXISTS(SELECT 1 FROM agent_door_effect_head) OR EXISTS(SELECT 1 FROM agent_door_standing_approvals)) previous
 FROM h2h_business_project b LEFT JOIN project_settings p ON p.project_id=b.project_id LEFT JOIN agent_door_state s ON s.id=1
 WHERE b.singleton=1`).first<Rule>()

/** Remember the default once, only after the policy was accepted. An explicit choice always wins. */
export async function rememberFileRule(env:Env,before:Rule){
 if(before.choice!==null)return
 await env.DB.prepare(`INSERT INTO project_settings(project_id,settings_json,updated_at) VALUES(?,json_object('agent_mail_files',?),?)
  ON CONFLICT(project_id) DO UPDATE SET settings_json=json_patch(settings_json,excluded.settings_json),updated_at=excluded.updated_at
  WHERE json_type(settings_json,'$.agent_mail_files') IS NULL`).bind(before.project_id,before.previous?'ask':'policy',Date.now()).run()
}

export const filesFollowMail=async(env:Env)=>(await fileRule(env))?.choice==='policy'

/** One choice beside the rules, whether they are saved here or sent by the Business. It can only add an owner hold. */
export async function fileChoice(env:Env,canChoose:boolean){
 const rule=await fileRule(env)
 if(!rule)return ''
 const follows=rule.choice==='policy'||rule.choice===null&&!rule.previous
 const words=follows?'When you allow a kind of reply or first email, your agent can send files with it. Files still count as sensitive information.'
  :'Every reply or first email with a file waits for your approval. Older policies keep asking even if you edit other rules.'
 const button=action(FILE_POLICY,follows?'Ask me about every file':'Include files in my mail rules','class="secondary"',`<input type="hidden" name="yes" value="${follows?'ask':'policy'}">`)
 return `<div id="mail-files"><h3>Files in agent emails</h3><p>${words} HappyToHelp does not read the contents of files.</p>${canChoose?button:''}</div>`
}

export async function chooseFiles(env:Env,options:AgentDoorOptions,request:Request){
 if(request.method!=='POST')return error('method_not_allowed',405)
 if(request.headers.get('Origin')!==options.origin)return error('origin_refused',403)
 const person=await options.people.session(request)
 if(!person?.active||person.role!=='owner')return error('forbidden',403)
 if(!await provesPerson(env,request))return error('person_proof_required',403)
 const body=await request.json().catch(()=>null) as {yes?:unknown}|null,choice=body?.yes
 if(choice!=='policy'&&choice!=='ask')return error('invalid_arguments')
 const rule=await fileRule(env)
 if(!rule)return error('not_found',404)
 const projectId=rule.project_id
 await saveSettings(env,projectId,{agent_mail_files:choice},(_old,_value,guard)=>[
  auditStatement(env.DB,{projectId,category:'approval',action:'agent.mail_files_changed',actor:{type:'user',id:person.id},source:'dashboard',detail:{choice}},Date.now(),guard)],
  {sql:"EXISTS(SELECT 1 FROM h2h_business_project b JOIN memberships m ON m.project_id=b.project_id WHERE b.project_id=? AND m.user_id=? AND m.role='owner')",params:[projectId,person.id]})
 return json({mail_files:choice})
}
