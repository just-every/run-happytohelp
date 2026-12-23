import {execFile} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'
import {cases,small} from './cases.mjs'
import {events,staff} from './story.mjs'
import {london,wall} from './times.mjs'

// `node switch-key/run.mjs` plays the histories through the built Worker and compares with truth.json (exit 1 on a difference).
// `node switch-key/run.mjs --write` writes truth.json from what it measured. Three Workers run side by side, each in its own
// process, because the moved clock belongs to a process.
const self=new URL(import.meta.url).pathname,place=new URL('./truth.json',import.meta.url),[option,output]=process.argv.slice(2)
// The runner drives the timed work of the Worker every 20 minutes in office hours where the real one runs every minute.
export const slack=30

const role=address=>Object.entries(staff).find(([,row])=>row[1]===address)?.[0]
function kind({subject,text},{reply}){
 if(reply)return 'answer'
 if(/ received$/.test(subject))return 'received'
 if(/ solved$/.test(subject))return 'solved'
 if(/We are waiting for your reply/.test(text))return 'nudge'
 if(/^Unread customer messages/.test(subject))return 'new message'
 if(/unassigned ticket is waiting/.test(text))return 'nobody assigned'
 const late=/(unattended|first response|next response|resolution) SLA (\w+)/.exec(text)
 return late?`late: ${late[1]} ${late[2]}`:'other: '+subject
}
function read(played){
 const {tables,results,shown,page,ids}=played,person=Object.fromEntries(Object.entries(ids).map(([who,id])=>[id,who]))
 const label=new Map(tables.conversations.map(({id},index)=>[id,'H'+(index+1)])),short=id=>id.replace(/^followup-/,'').slice(0,8).toUpperCase()
 const event=new Map(Object.entries(shown).map(([id,{message}])=>[message,id]))
 const mails=played.mails.map(mail=>{
  const conversation=tables.conversations.find(({id})=>mail.text.includes('/conversations/'+id)||mail.subject.includes(`[H2H:${id}]`)||mail.subject.includes('#'+short(id))),to=mail.to[0]
  return {at:wall(mail.at),to:role(to)??'customer '+to,what:kind(mail,{reply:/\[H2H:/.test(mail.subject)}),ticket:label.get(conversation?.id)??null}
 }).sort((a,b)=>a.at.localeCompare(b.at)||a.to.localeCompare(b.to)||a.what.localeCompare(b.what))
 const clean=value=>JSON.parse(JSON.stringify(value,(key,entry)=>key==='ticket'?label.get(entry)??entry:entry))
 const tickets=Object.fromEntries(tables.conversations.map(row=>[label.get(row.id),{subject:row.subject.replace(/\s*\[H2H:.*\]/,''),at_the_end:row.status_category,priority:row.priority,with:person[row.assigned_to]??null,
  first_with:person[tables.decisions.find(({conversation_id})=>conversation_id===row.id)?.winner_id]??null,...(tables.followups.some(({conversation_id})=>conversation_id===row.id)?{follows:label.get(tables.followups.find(({conversation_id})=>conversation_id===row.id).original_id)}:{}),
  in_the_chat:tables.messages.filter(({conversation_id,actor_role})=>conversation_id===row.id&&actor_role==='system').map(({content})=>content)}]))
 for(const row of Object.values(tickets))if(!row.in_the_chat.length)delete row.in_the_chat
 // Late warnings the product says it has dealt with. One without a mail beside it reached nobody.
 const late=new Map()
 for(const row of tables.alerts)if(row.notification_attempts>0){const key=[row.conversation_id,row.metric,row.kind].join();if(!late.has(key))late.set(key,{ticket:label.get(row.conversation_id),line:`${wall(row.created_at)} ${row.metric.replace('_',' ')} ${row.kind}: ${row.notification_state}`})}
 return {late:[...late.values()],events:Object.fromEntries(Object.entries(results).map(([id,value])=>[id,clean(value)])),mails,tickets,page:Object.fromEntries(page.map(({message_id,actual})=>[event.get(message_id),actual.state]).sort())}
}
async function review(name){
 const {openQuillmoor}=await import('./setup.mjs'),q=await openQuillmoor(london('2026-11-04 09:00')),folder=new URL(`./history/${name}/`,import.meta.url)
 try{
  const rows=async file=>(await readFile(new URL(file,folder),'utf8')).trim().split('\n').map(line=>JSON.parse(line))
  const base=name==='broken'?'':'zendesk/',{groups:[group]}=JSON.parse(await readFile(new URL('./history/main/zendesk/groups.json',import.meta.url),'utf8')),body=[...await rows(base+'users.ndjson'),{group},...await rows(base+'tickets.ndjson')]
  const path=`/api/move-in/projects/${q.project}/imports`,sent=await q.app.call(path+'?vendor=zendesk',{token:q.tokens.wren,body,headers:{'X-Import-Filename':'history.json','X-Import-Schema':'2.16'}})
  if(sent.status>299)return {taken:false,status:sent.status,says:sent.data?.diagnostic??sent.data?.error}
  let run
  for(let turn=0;turn<60;turn++){run=(await q.own(`${path}/${sent.data.data.id}`));if(!['uploaded','parsing','planning'].includes(run.state))break;await q.app.tick();await new Promise(done=>setTimeout(done,250))}
  return {taken:true,state:run.state,counts:run.plan?.counts,refused:run.plan?.decisions?.filter(({rejection})=>rejection).map(({kind,sourceId,rejection})=>({kind,id:sourceId,why:rejection.code??rejection.reason??rejection})),error:run.error??undefined}
 }finally{await q.app.close()}
}
const parts={
 async main(){const {play}=await import('./play.mjs');return read(await play(events))},
 async rest(){
  const {play}=await import('./play.mjs')
  const two=read(await play(events.filter(({id})=>['e05','e06'].includes(id)),{to:'2026-10-05'}))
  return {'nearly-empty':two}
 },
 async 'review-main'(){return review('main')},
 async 'review-broken'(){return review('broken')},
}
const minutes=ms=>Math.round(ms/60_000)
function truth({main,rest,reviews}){
 const said=new Map(events.map(event=>[event.id,event])),found=new Set()
 const rows=cases.map(item=>{
  const own=Object.fromEntries(item.events.map(id=>[id,main.events[id]])),tickets=[...new Set(Object.values(own).map(({ticket})=>ticket).filter(Boolean))]
  const macro=item.events.includes('e57')?own.e57:null
  if(macro)own.e57={done:'sent',by:'a draft in each ticket, sent one by one',mail_by_applying:macro.mail_by_applying}
  const mails=main.mails.filter(({ticket})=>tickets.includes(ticket))
  for(const mail of mails)found.add(mail)
  const asked=said.get(item.events.find(id=>said.get(id).kind==='ask')),answered=item.events.map(id=>said.get(id)).find(({kind})=>['answer','macro'].includes(kind))
  return {id:item.id,name:item.name,kind:item.kind,events:item.events,
   old:{did:item.old,tickets:item.tickets,first_public_answer_minutes:answered?minutes(london(answered.at)-london(asked.at)):null},
   new:{basis:'measured',tickets:Object.fromEntries(tickets.map(id=>[id,main.tickets[id]])),events:own,
    mail_to_customer:mails.filter(({to})=>to.startsWith('customer')).map(({at,what})=>`${at} ${what}`),mail_to_team:mails.filter(({to})=>!to.startsWith('customer')).map(({at,to,what})=>`${at} ${to}: ${what}`),
    late_warnings_recorded:main.late.filter(({ticket})=>tickets.includes(ticket)).map(({line})=>line),
    switch_on_page:Object.fromEntries(item.events.filter(id=>said.get(id).kind==='ask').map(id=>[id,main.page[id]??'not shown']))},
   better:item.better,why:item.why,judgement:{basis:'reading',would:item.would,accept:item.accept,wrong:item.wrong}}
 })
 // The product warns two people of one late answer in an order that hangs on random ids: write them as one line.
 for(const {new:made} of rows){
  const lines=new Map()
  for(const line of made.mail_to_team){const [,at,who,what]=/^(.{16}) (\w+): (.*)$/.exec(line),key=what.startsWith('late: ')?what:line;if(lines.has(key))lines.get(key).who.push(who);else lines.set(key,{at,who:[who],what})}
  made.mail_to_team=[...lines.values()].map(({at,who,what})=>`${at} ${who.sort().join(' and ')}: ${what}`)
 }
 const lost=main.mails.filter(mail=>!found.has(mail));if(lost.length)throw new Error('Mail that belongs to no case: '+JSON.stringify(lost))
 return {about:'What HappyToHelp did with each case, and which service served better. run.md says how to use it.',time_slack_minutes:slack,
  totals:{cases:rows.length,better:Object.fromEntries(['old','new','same','unknown'].map(name=>[name,rows.filter(({better})=>better===name).length])),mail_to_customers:main.mails.filter(({to})=>to.startsWith('customer')).length,mail_to_team:main.mails.filter(({to})=>!to.startsWith('customer')).length,tickets:Object.keys(main.tickets).length},
  cases:rows,
  small:{'nearly-empty':{...small['nearly-empty'],measured:{tickets:rest['nearly-empty'].tickets,mail:rest['nearly-empty'].mails.map(({at,to,what})=>`${at} ${to}: ${what}`)}},broken:small.broken},
  move_in_review:{note:'What the Move in page of the product says to users.ndjson and tickets.ndjson.',...reviews}}
}
/** Differences between two truths. A time may differ by the slack, everything else must be equal. */
export function differences(a,b,path=''){
 if(typeof a==='string'&&typeof b==='string'){
  const stamp=/^\d{4}-\d\d-\d\d \d\d:\d\d/,[x,y]=[stamp.exec(a)?.[0],stamp.exec(b)?.[0]]
  if(x&&y&&a.slice(16)===b.slice(16)&&Math.abs(london(x)-london(y))<=slack*60_000)return []
 }
 if(a&&b&&typeof a==='object'&&typeof b==='object')return [...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(key=>differences(a[key],b[key],path+'/'+key))
 return a===b?[]:[`${path}: ${JSON.stringify(a)} is now ${JSON.stringify(b)}`]
}
if(process.argv[1]===self){
 if(option==='--part'){
  const [,,,name,file]=process.argv
  await writeFile(file,JSON.stringify(await parts[name]()));process.exit(0)
 }
 const folder=await mkdtemp(join(tmpdir(),'switch-key-'))
 const part=async name=>{const file=join(folder,name+'-'+randomUUID());await promisify(execFile)(process.execPath,[self,'--part',name,file],{maxBuffer:1<<26});return JSON.parse(await readFile(file,'utf8'))}
 try{
  const [main,rest,whole,broken]=await Promise.all(['main','rest','review-main','review-broken'].map(part)),made=truth({main,rest,reviews:{main:whole,broken}})
  const text=JSON.stringify(made,null,1)+'\n'
  if(option==='--write'){await writeFile(place,text);console.log(`truth.json written: ${JSON.stringify(made.totals)}`)}
  else{
   if(output)await writeFile(output,text)
   const changed=differences(JSON.parse(await readFile(place,'utf8')),JSON.parse(text))
   console.log(changed.length?changed.join('\n'):`As in truth.json: ${JSON.stringify(made.totals)}`)
   process.exitCode=changed.length?1:0
  }
 }finally{await rm(folder,{recursive:true,force:true})}
}
