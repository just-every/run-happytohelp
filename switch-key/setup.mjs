import {randomBytes,randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {startBuiltApp} from '../tests/helpers/support-week/built-app.mjs'
import {articles,company,macro,staff} from './story.mjs'

// Starts the built Worker on empty local stores and gives it the setting in setup.json, through the owner's own routes.
export const setup=JSON.parse(await readFile(new URL('./setup.json',import.meta.url),'utf8'))
const origin='https://quillmoor.example.com',gateway='made-up-gateway'
const edge=request=>request.url==='https://api.resend.com/emails'?Response.json({id:'made-up-'+randomUUID()})
 :Response.json({Status:0,Answer:[{type:15,data:'10 mx.example.'}]})

export async function openQuillmoor(startsAt){
 const setupToken=randomUUID(),email=staff.wren[1],passwords={wren:randomUUID()},ids={},tokens={}
 const app=await startBuiltApp({origin,outbound:edge,cf:{country:'GB'},bindings:{APP_ORIGIN:origin,H2H_SETUP_TOKEN:setupToken,H2H_SETUP_OWNER_EMAIL:email,
  INTEGRATION_ENCRYPTION_KEY:randomBytes(32).toString('base64'),EMAIL_PROVIDER:'resend',EMAIL_API_KEY:'made-up',EMAIL_FROM:setup.mailbox.from_address,INBOUND_EMAIL_TOKEN:gateway}})
 try{
  app.setClock(startsAt)
  const owner=await app.ok('/api/identity/bootstrap',{body:{setupToken,email,password:passwords.wren,allowedOrigin:origin,ownerName:staff.wren[0]}})
  const project=owner.projectId,manage=`/api/management/projects/${project}`,desk=`/api/dashboard/projects/${project}`
  tokens.wren=owner.token
  const own=async(path,body,method=body===undefined?'GET':'POST')=>{const result=await app.ok(path,{token:tokens.wren,body,method});return result?.data??result}
  await own(manage+'/settings',{name:company.name,timezone:setup.timezone},'PUT')
  await own(manage+'/email-settings',setup.mailbox,'PUT')
  await own(manage+'/availability',{is_presence_away_enabled:setup.presence_away},'PUT')
  for(const [who,role] of Object.entries(setup.people).filter(([who])=>who!=='wren')){
   const invited=await own(manage+'/agents',{email:staff[who][1],role}),link=new URL(invited.invitationUrl,origin)
   const token=link.searchParams.get('token')??new URLSearchParams(link.hash.slice(1)).get('token')??link.pathname.split('/').at(-1)
   passwords[who]=randomUUID()
   await app.ok('/api/identity/accept-token',{body:{token,name:staff[who][0],password:passwords[who]}})
  }
  const signIn=async()=>{for(const who of Object.keys(passwords))tokens[who]=(await app.ok('/api/identity/login',{body:{email:staff[who][1],password:passwords[who]}})).token}
  await signIn()
  for(const who of Object.keys(passwords))ids[who]=(await app.first('SELECT id FROM users WHERE lower(email)=?',staff[who][1])).id
  const groups={}
  for(const [name,members] of Object.entries(setup.groups))groups[name]=(await own(desk+'/ticket-groups',{name,members:members.map(who=>ids[who])})).id
  const {name,days,start,end}=setup.calendar
  const calendar=await own(desk+'/workflow-calendars',{name,timezone:company.timezone,weekly:days.map(day=>({day,start,end})),holidays:'none',closures:[]})
  const {backup,...sla}=setup.sla
  await own(desk+'/sla-policies',{...sla,calendar_id:calendar.id,conditions:{},backup_user_ids:backup.map(who=>ids[who])})
  for(const {routing,time,...rule} of setup.rules){
   const made=await own(desk+'/workflow-rules',{...rule,
    ...(routing?{routing:{strategy:routing.strategy,skills:routing.skills,...(routing.user?{user_id:ids[routing.user]}:{group_id:groups[routing.group]})}}:{}),
    ...(time?{time:{field:time.field,hours:time.hours,...(time.calendar?{calendar_id:calendar.id}:{})}}:{})})
   await own(`${desk}/workflow-rules/${made.rule.id}/publish`,{})
  }
  const articleIds={}
  for(const {changed,...article} of articles)articleIds[article.slug]=(await own(`/api/knowledge/${project}/articles`,{...article,status:'published'})).id
  const saved=await own(desk+'/macros',{title:macro.title,content:macro.text,scope:{visibility:'shared'}})
  const rota=async day=>own(desk+'/routing-operators',{operators:Object.keys(ids).map(who=>({user_id:ids[who],available:setup.rota[day].includes(who),capacity:50,skills:[]}))},'PUT')
  return {app,origin,gateway,project,manage,desk,own,ids,tokens,signIn,rota,articleIds,macro:saved,passwords}
 }catch(error){await app.close();throw error}
}
