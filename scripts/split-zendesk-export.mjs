#!/usr/bin/env node
// Local files only: turns an unmodified Zendesk export of any size into complete
// batches the import door takes, and says what it left out. Never a network
// exporter or a native database writer. See docs/moving-in.md.
import {mkdir,readdir,readFile,rm,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {basename,join,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {pathToFileURL} from 'node:url'
import {cleanRecord,parseJson} from './pack-zendesk-offline.mjs'

const BYTES=256*1024,RECORDS=3500,RECORD=960*1024,FILE=48*1024
const plural={ticket:'tickets',user:'users',organization:'organizations',group:'groups',group_membership:'group_memberships',identity:'identities',
 ticket_field:'ticket_fields',ticket_form:'ticket_forms',macro:'macros',view:'views',trigger:'triggers',automation:'automations',schedule:'schedules',sla_policy:'sla_policies',
 category:'categories',section:'sections',article:'articles',translation:'translations',subscription:'subscriptions',satisfaction_rating:'satisfaction_ratings'}
const settings=['ticket_field','ticket_form','macro','view','trigger','automation','schedule','sla_policy'],help=['category','section','article','translation']
const canonical=value=>Array.isArray(value)?`[${value.map(canonical)}]`:value&&typeof value==='object'?`{${Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key]))}}`:JSON.stringify(value)
const same=(a,b)=>canonical(a)===canonical(b),object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const more=value=>value.meta?.has_more??(value.next_page!=null||value.links?.next!=null)
const byId=(a,b)=>Number(a.id)-Number(b.id)||String(a.id).localeCompare(String(b.id))

/** What a ticket's status became, for a ticket the earlier export brought in. Zendesk gives a status no id, so
 * this makes the one the importer makes: the same status at the same moment is the same record. */
const statusOf=({id,status,updated_at,requester_id,comments=[]})=>{
 const asked=comments.filter(comment=>comment.public!==false&&String(comment.author_id)===String(requester_id)).map(comment=>String(comment.created_at)).sort((a,b)=>Date.parse(a)-Date.parse(b)).at(-1)
 return {id:Number.parseInt(createHash('sha256').update(JSON.stringify([String(id),status,updated_at])).digest('hex').slice(0,13),16)+1,ticket_id:id,status,updated_at,...(asked?{customer_at:asked}:{})}
}

/** Every record in a folder, as exported: Admin Center NDJSON and API list pages. */
export async function readExport(folder){
 const records=Object.fromEntries(Object.keys(plural).map(kind=>[kind,new Map()])),comments=new Map(),unsupported=new Map(),withoutComments=new Set(),deletions=new Map(),lists=new Map(),conflicts=[]
 const add=(kind,raw,file)=>{
  if(!object(raw)||raw.id==null)throw Error(`${file}: a ${kind} without an id`)
  const record=cleanRecord(raw),id=String(record.id)
  if(kind==='ticket'){
   if(record.status==='deleted'){const prior=deletions.get(id);if(!prior||String(record.updated_at)>String(prior.updated_at))deletions.set(id,record);return}
   if(record.comments?.[0]?.error==='MaximumCommentsSizeExceeded'){withoutComments.add(id);return}
  }
  const prior=records[kind].get(id)
  if(!prior)records[kind].set(id,record)
  else if(!same(prior,record)){
   // The same record exported twice while it changed: the later copy is the record.
   if(prior.updated_at===record.updated_at)conflicts.push({kind,id});else if(String(record.updated_at)>String(prior.updated_at))records[kind].set(id,record)
  }
 }
 for(const path of (await readdir(folder,{recursive:true})).sort()){
  if(!/\.(?:json|jsonl|ndjson)$/i.test(path))continue
  const raw=await readFile(join(folder,path),'utf8');let values
  try{values=[parseJson(raw)]}catch{values=raw.split('\n').flatMap((line,index)=>{if(!line.trim())return [];try{return [parseJson(line)]}catch(error){throw Error(`${path} line ${index+1}: ${error.message}`)}})}
  for(const value of values){
   const kind=object(value)&&Object.keys(plural).find(kind=>object(value[kind])||Array.isArray(value[plural[kind]]))
   if(kind&&object(value[kind])&&Object.keys(value).length===1){add(kind,value[kind],path);continue}
   if(kind&&Array.isArray(value[plural[kind]])){
    const list=lists.get(kind)??{pages:0,unfinished:0};list.pages++;list.unfinished+=more(value)?1:0;lists.set(kind,list)
    for(const row of value[plural[kind]])add(kind,row?.[kind]??row,path)
    continue
   }
   const ticket=/(?:^|[^0-9])([0-9]+)[^/]*$/.exec(basename(path))?.[1]
   if(Array.isArray(value?.comments)&&/^comments-[0-9]+/.test(basename(path))){
    const held=comments.get(ticket)??{rows:[],pages:0,unfinished:0};held.pages++;held.unfinished+=more(value)?1:0;held.rows.push(...value.comments.map(cleanRecord));comments.set(ticket,held);continue
   }
   // Skipping a record that does not say what it is would lose it without a word.
   if(object(value)&&value.id!=null)throw Error(`${path} holds a record that does not say what it is. Write each one on a line of its own as {"ticket":{…}}, {"user":{…}} or another kind, or as an API list such as {"tickets":[…]}.`)
   const name=object(value)&&Object.keys(value).find(key=>Array.isArray(value[key])||object(value[key]))||basename(path)
   unsupported.set(name,(unsupported.get(name)??0)+(Array.isArray(value?.[name])?value[name].length:1))
  }
 }
 for(const [kind,list] of lists)if(list.unfinished!==list.pages-1)throw Error(`The ${plural[kind]} list is incomplete: ${list.pages} page(s), ${list.unfinished} of them say more follow. Fetch every page.`)
 // A deletion outlasts every copy of the ticket that is not newer than it, wherever that copy stands in the export.
 for(const [id,deletion] of deletions){
  if(String(records.ticket.get(id)?.updated_at??'')>String(deletion.updated_at)){deletions.delete(id);continue}
  records.ticket.delete(id);withoutComments.delete(id)
 }
 for(const [id,held] of comments){
  if(deletions.has(id))continue
  if(held.unfinished!==held.pages-1)throw Error(`The comments of ticket ${id} are incomplete. Fetch every page.`)
  const ticket=records.ticket.get(id);if(!ticket)throw Error(`Comments supplied for ticket ${id}, which the export does not hold.`)
  ticket.comments=[...new Map(held.rows.map(row=>[String(row.id),row])).values()].sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)))
 }
 for(const [id,ticket] of records.ticket)if(!Array.isArray(ticket.comments)||!ticket.comments.length)withoutComments.add(id);else withoutComments.delete(id)
 return {records,unsupported:Object.fromEntries(unsupported),withoutComments:[...withoutComments],deleted:[...deletions.keys()],deletions,conflicts}
}

/** Batches of complete tickets, each with the people, companies, groups and fields it
 * needs. With `previous`, a ticket that export already held contributes only the
 * comments added since, and every other change is listed for somebody to carry over. */
export function splitExport(current,previous,files=new Map()){
 const {records}=current,before=previous?.records,batches=[],changes=[],missingFiles=[],tooLarge=[]
 const lookup=(kind,id)=>before?.[kind].get(String(id))??records[kind].get(String(id))
 const line=(kind,record)=>JSON.stringify({[kind]:record})
 const union=kind=>[...new Map([...records[kind],...before?.[kind]??[]]).values()].sort(byId)
 const staff=new Set(union('user').filter(user=>user.role!=='end-user').map(user=>String(user.id)))
 // Group visibility and staff evidence decide who may see a ticket, so every batch carries them.
 const shared=[...union('group').map(row=>line('group',row)),...[...staff].map(id=>line('user',lookup('user',id))),
  ...union('group_membership').filter(row=>staff.has(String(row.user_id))).map(row=>line('group_membership',row)),...union('identity').filter(row=>staff.has(String(row.user_id))).map(row=>line('identity',row))]
 const batch=(name,rows)=>{
  let held=new Set(shared),bytes=0,main=0;const flush=()=>{if(main)batches.push({name,lines:[...held]});held=new Set(shared);bytes=[...held].reduce((sum,text)=>sum+Buffer.byteLength(text)+1,0);main=0};flush()
  for(const own of rows){
   let fresh=own.filter(text=>!held.has(text)),cost=fresh.reduce((sum,text)=>sum+Buffer.byteLength(text)+1,0)
   if(main&&(bytes+cost>BYTES||held.size+fresh.length>RECORDS)){flush();fresh=own.filter(text=>!held.has(text));cost=fresh.reduce((sum,text)=>sum+Buffer.byteLength(text)+1,0)}
   for(const text of fresh)held.add(text)
   bytes+=cost;main++
  }
  flush()
 }
 const isNew=(kind,row)=>!before?.[kind].has(String(row.id))
 const person=id=>{const user=lookup('user',id);if(!user)return [];const company=user.organization_id==null?null:lookup('organization',user.organization_id);return [...company?[line('organization',company)]:[],line('user',user)]}
 const changed=(kind,row)=>{const old=before?.[kind].get(String(row.id));if(!old)return;for(const field of new Set([...Object.keys(old),...Object.keys(row)]))if(!['updated_at','comments','last_login_at','generated_timestamp','url','fields','custom_status_id','raw_subject'].includes(field)&&!same(old[field]??null,row[field]??null))changes.push({kind,id:String(row.id),field,from:old[field]??null,to:row[field]??null})}
 const configuration=settings.flatMap(kind=>[...records[kind].values()].filter(row=>isNew(kind,row)).sort(byId).map(row=>[line(kind,row)]))
 batch('settings',configuration)
 batch('help',help.flatMap(kind=>[...records[kind].values()]).some(row=>row)?[help.flatMap(kind=>[...records[kind].values()].filter(row=>help.some(k=>[...records[k].values()].some(r=>isNew(k,r)))).sort(byId).map(row=>line(kind,row)))].filter(rows=>rows.length):[])
 const withheld=new Set(current.withoutComments),ratings=Map.groupBy(records.satisfaction_rating.values(),row=>String(row.ticket_id)),used=new Set(),tickets=[],replies=[],statuses=[]
 const fieldsOf=ticket=>(ticket.custom_fields??[]).filter(field=>field.value!=null&&field.value!==''&&lookup('ticket_field',field.id)).map(field=>line('ticket_field',lookup('ticket_field',field.id)))
 const attach=ticket=>{
  const bindings=[]
  for(const comment of ticket.comments)for(const attachment of comment.attachments??[]){
   const bytes=files.get(String(attachment.id))
   if(!bytes||bytes.length!==attachment.size||bytes.length>FILE){missingFiles.push({ticket:String(ticket.id),comment:String(comment.id),attachment:String(attachment.id),name:attachment.file_name,private:comment.public===false,why:!bytes?'not in the export':bytes.length!==attachment.size?'size differs from Zendesk':'larger than 48 KiB'});continue}
   bindings.push({attachment_id:attachment.id,comment_id:comment.id,path:`files/${attachment.id}`,sha256:createHash('sha256').update(bytes).digest('hex'),base64:bytes.toString('base64')})
  }
  return bindings.length?{...ticket,_offline:{format:'happytohelp-zendesk-offline-v1',attachments:bindings,history:{metrics:'missing',audits:'missing'},metric_events:[],audits:[],provenance:[]}}:ticket
 }
 for(const ticket of [...records.ticket.values()].sort(byId)){
  const id=String(ticket.id);if(withheld.has(id))continue
  const old=before?.ticket.get(id),people=(comments,...others)=>[...new Set([...others,...comments.map(comment=>comment.author_id)].filter(id=>id!=null).map(String))].filter(id=>!staff.has(id)).flatMap(id=>{used.add(id);return person(id)})
  if(old&&!previous.withoutComments.includes(id))changed('ticket',ticket)
  // A ticket another system numbers may be the importer's own conversation, copied there. The importer knows, so it gets the whole ticket whenever it changed.
  if(old&&!previous.withoutComments.includes(id)&&!(ticket.external_id!=null&&(old.status!==ticket.status||ticket.comments.length!==old.comments.length))){
   const held=new Map(old.comments.map(comment=>[String(comment.id),comment]))
   const wrote=ticket.comments.some(comment=>comment.public!==false&&!held.has(String(comment.id)))
   if((wrote||old.status!==ticket.status)&&ticket.updated_at)statuses.push([line('ticket_status',statusOf(ticket))])
   for(const comment of ticket.comments){
    const prior=held.get(String(comment.id))
    if(prior){if(!same(prior.body,comment.body)||prior.public!==comment.public)changes.push({kind:'comment',id:String(comment.id),ticket:id,field:prior.public!==comment.public?'public':'body'});continue}
    replies.push([...people([comment]),line('ticket_comment',{...comment,ticket_id:ticket.id})])
    for(const attachment of comment.attachments??[])missingFiles.push({ticket:id,comment:String(comment.id),attachment:String(attachment.id),name:attachment.file_name,private:comment.public===false,why:'on a comment added since the first export'})
   }
   continue
  }
  const own=line('ticket',attach(ticket))
  if(Buffer.byteLength(own)>RECORD){tooLarge.push(id);continue}
  tickets.push([...fieldsOf(ticket),...people(ticket.comments,ticket.requester_id),...(ratings.get(id)??[]).map(row=>line('satisfaction_rating',row)),own])
 }
 // A deleted ticket the earlier export held: whoever waited in it waits no longer.
 for(const [id,deletion] of current.deletions)if(before?.ticket.has(id)&&deletion.updated_at)statuses.push([line('ticket_status',statusOf(deletion))])
 batch('tickets',tickets);batch('replies',replies);batch('statuses',statuses)
 for(const user of records.user.values())changed('user',user)
 for(const kind of [...settings,...help])for(const row of records[kind].values())changed(kind,row)
 batch('people',[...records.user.values()].filter(user=>!staff.has(String(user.id))&&!used.has(String(user.id))&&isNew('user',user)).sort(byId).map(user=>person(user.id)))
 const mentioned=new Set(batches.flatMap(entry=>entry.lines))
 batch('companies',[...records.organization.values()].filter(row=>isNew('organization',row)&&!mentioned.has(line('organization',row))).sort(byId).map(row=>[line('organization',row)]))
 return {batches,changes,missingFiles,tooLarge}
}

async function main(){
 const {values,positionals}=parseArgs({allowPositionals:true,options:{previous:{type:'string'},files:{type:'string'}}})
 if(positionals.length!==2)throw Error('usage: node scripts/split-zendesk-export.mjs [--previous EARLIER_EXPORT_FOLDER] [--files SAVED_FILES_FOLDER] EXPORT_FOLDER OUTPUT_FOLDER')
 const [from,to]=positionals.map(path=>resolve(path)),current=await readExport(from),previous=values.previous?await readExport(resolve(values.previous)):undefined
 const files=new Map();if(values.files)for(const name of await readdir(values.files)){const id=/^[0-9]+/.exec(name)?.[0];if(id)files.set(id,await readFile(join(values.files,name)))}
 const result=splitExport(current,previous,files);await mkdir(to,{recursive:true})
 for(const name of await readdir(to))if(/^\d{2,}-[a-z]+\.ndjson$/.test(name))await rm(join(to,name))
 const listed=[]
 for(const [index,{name,lines}] of result.batches.entries()){
  const file=`${String(index+1).padStart(2,'0')}-${name}.ndjson`,count={};await writeFile(join(to,file),lines.join('\n')+'\n')
  for(const text of lines){const kind=/^\{"([a-z_]+)"/.exec(text)[1];count[kind]=(count[kind]??0)+1}
  listed.push({file,records:count})
 }
 const tickets=[...current.records.ticket.values()],comments=tickets.flatMap(ticket=>ticket.comments??[])
 const report={export:{tickets:tickets.length,public_comments:comments.filter(comment=>comment.public===true).length,private_comments:comments.filter(comment=>comment.public===false).length,people:current.records.user.size,not_solved:tickets.filter(ticket=>!['solved','closed'].includes(ticket.status)).map(ticket=>String(ticket.id)).sort((a,b)=>a-b)},
  // The import keeps no due date, so whoever takes over wakes these by hand.
  due:tickets.filter(ticket=>ticket.due_at&&!['solved','closed'].includes(ticket.status)).map(ticket=>({id:String(ticket.id),status:ticket.status,due_at:ticket.due_at,subject:ticket.subject})).sort((a,b)=>a.due_at.localeCompare(b.due_at)),
  batches:listed,changed_since_previous:result.changes,
  left_out:{tickets_without_comments:current.withoutComments,tickets_over_960_kib:result.tooLarge,deleted_tickets:current.deleted,same_time_conflicts:current.conflicts,unsupported_lists:current.unsupported,files:result.missingFiles}}
 await writeFile(join(to,'report.json'),JSON.stringify(report,null,1)+'\n')
 console.log(JSON.stringify({...report,export:{...report.export,not_solved:report.export.not_solved.length},due:report.due.length,left_out:{...report.left_out,files:result.missingFiles.length}},null,1))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(error=>{console.error(`Zendesk split refused: ${error.message}`);process.exitCode=1})
