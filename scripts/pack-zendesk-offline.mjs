#!/usr/bin/env node
// Local files only. Output is packing data for the mounted Move in reader,
// never a Zendesk network exporter or a native database writer.
import {readFile,lstat,realpath} from 'node:fs/promises'
import {resolve,dirname,relative,isAbsolute} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
// RECORD is the door's one record bound (RECORD_LIMITS.recordBytes), for uploads and pulls alike.
const LIMIT=2*1024*1024,RECORD=960*1024,FORMAT='happytohelp-zendesk-offline-v1'
const canonical=value=>JSON.stringify(value&&typeof value==='object'?Array.isArray(value)?value.map(v=>JSON.parse(canonical(v))):Object.fromEntries(Object.keys(value).sort().map(k=>[k,JSON.parse(canonical(value[k]))])):value)
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const id=value=>{if(!(typeof value==='number'&&Number.isSafeInteger(value)&&value>0||typeof value==='string'&&/^[1-9][0-9]*$/.test(value)))throw Error('positive Zendesk ID required');return String(value)}
export function parseJson(raw){
 const value=JSON.parse(raw),stack=[]
 // JSON.parse validates syntax; the lexical walk additionally refuses duplicate
 // member spellings (including escaped equivalents) before packing can hide them.
 for(const match of raw.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],:]/g)){
  const token=match[0],top=stack.at(-1)
  if(token==='{'||token==='['){if(stack.length>=128)throw Error('source nesting bound exceeded');stack.push({object:token==='{',key:token==='{',keys:new Set()})}
  else if(token==='}'||token===']')stack.pop()
  else if(token===','){if(top?.object)top.key=true}
  else if(token.startsWith('"')&&top?.object&&top.key){const key=JSON.parse(token);if(top.keys.has(key))throw Error('duplicate source JSON member');top.keys.add(key);top.key=false}
 }
 return value
}
/** A source record without download links or the access-bearing parts of any other link. */
export const cleanRecord=value=>{
 if(typeof value==='string'&&/^https?:\/\//i.test(value)){try{const url=new URL(value);if(url.username||url.password||url.search||url.hash){url.username='';url.password='';url.search='';url.hash='';return url.href}return value}catch{return value}}
 if(Array.isArray(value))return value.map(cleanRecord)
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).flatMap(([key,child])=>{if(/^(?:content_url|mapped_content_url|download_url|original_url)$/i.test(key)&&typeof child==='string'&&/^(?:https?:\/\/|\/)/i.test(child)){return []}return [[key,cleanRecord(child)]]}))
 return value
}
function hasNextPage(value){
 if(typeof value?.meta?.has_more==='boolean')return value.meta.has_more
 if(typeof value?.end_of_stream==='boolean')return !value.end_of_stream
 return value?.next_page!=null||value?.links?.next!=null
}
export async function packZendesk(manifestPath){
 const info=await lstat(manifestPath);if(!info.isFile()||info.isSymbolicLink()||info.size>LIMIT)throw Error('local manifest exceeds input bound or is not a regular file')
 const root=await realpath(dirname(resolve(manifestPath))),manifest=parseJson(await readFile(manifestPath,'utf8'))
 if(manifest.format!==FORMAT||!Array.isArray(manifest.files)||manifest.files.length>64)throw Error('offline manifest format or file count invalid')
 let readBytes=0
 const local=async path=>{
  if(typeof path!=='string'||isAbsolute(path)||path.includes('\\')||path.split('/').some(p=>!p||p==='.'||p==='..'))throw Error('local relative file path required')
  const file=resolve(root,path),stat=await lstat(file),actual=await realpath(file),rel=relative(root,actual)
  if(!stat.isFile()||stat.isSymbolicLink()||actual!==file||rel.startsWith('..')||isAbsolute(rel)||stat.size>LIMIT||readBytes+stat.size>LIMIT)throw Error('local file outside root or input bound')
  readBytes+=stat.size;return readFile(file)
 }
 const records=[],tickets=new Map(),otherRecords=new Map(),comments=new Map(),metrics=new Map(),audits=new Map()
 const plural={
  ticket:'tickets',user:'users',organization:'organizations',ticket_field:'ticket_fields',
  group:'groups',group_membership:'group_memberships',macro:'macros',category:'categories',
  subscription:'subscriptions',section:'sections',article:'articles',translation:'translations',satisfaction_rating:'satisfaction_ratings',
  comments:'comments',metrics:'ticket_metric_events',audits:'audits'
 }
 const components=new Map([['comments',comments],['metrics',metrics],['audits',audits]])
 // A repeat of a listed record is packed again; a side-loaded repeat (the same
 // group on every ticket page, say) is not. A changed repeat is refused.
 const addRecord=(kind,record,source,listed)=>{
  if(record._offline_provenance!==undefined)throw Error('source record must not contain packing provenance')
  const key=`${kind}/${id(record.id)}`,prior=otherRecords.get(key)
  if(prior){
   if(canonical(prior.original)!==canonical(record))throw Error('conflicting repeated source ID')
   prior.packed._offline_provenance.push(source)
   if(listed)records.push({[kind]:prior.packed})
   return
  }
  const packed={...record,_offline_provenance:[source]};otherRecords.set(key,{original:record,packed});records.push({[kind]:packed})
 }
 const pagedLists=new Map()
 for(const file of manifest.files){
  if(!Object.hasOwn(plural,file.kind))throw Error('unsupported source file kind')
  const bytes=await local(file.path),raw=bytes.toString('utf8'),sha256=digest(bytes);if(!bytes.equals(Buffer.from(raw)))throw Error('invalid UTF-8')
  const component=components.get(file.kind)
  if(component&&file.ticket_id!==undefined){const target=component;target.set(id(file.ticket_id),target.get(id(file.ticket_id))??[])}
  const pieces=/\.(?:jsonl|ndjson)$/i.test(file.path)?raw.split('\n').flatMap((line,index)=>line.trim()?[{value:parseJson(line),row:index+1}]:[]):[{value:parseJson(raw),row:1}]
  for(const {value,row} of pieces){
   const location=pointer=>({file:file.path,sha256,row,pointer})
   if(file.kind!=='comments'&&(file.page!==undefined||file.pages!==undefined||hasNextPage(value)||value?.previous_page!=null)){
    const {page,pages}=file
    if(pieces.length!==1||!Array.isArray(value?.[plural[file.kind]])||!Number.isSafeInteger(page)||!Number.isSafeInteger(pages)||page<1||page>pages||pages>manifest.files.length||hasNextPage(value)!==(page<pages)||value.previous_page!=null&&page===1)throw Error(`source collection is incomplete: ${file.path}`)
    const key=JSON.stringify([file.kind,file.collection??null,component&&file.ticket_id!=null?id(file.ticket_id):null])
    const list=pagedLists.get(key)??{total:pages,seen:new Set()}
    if(list.total!==pages||list.seen.has(page))throw Error(`source collection page conflict: ${file.path}`)
    list.seen.add(page);pagedLists.set(key,list)
   }
   const list=Array.isArray(value)?value:Array.isArray(value?.[plural[file.kind]])?value[plural[file.kind]]:[value?.[file.kind]??value]
   const page=file.page??1,pages=file.pages??1
   const commentPage={page,pages,complete:file.complete===true&&(value?.previous_page==null||page>1)&&hasNextPage(value)===(page<pages)}
   // Zendesk may finish a cursor walk with an empty page. It still proves
   // that the preceding nonempty page was the end of this ticket's thread.
   if(file.kind==='comments'&&!list.length){
    const tid=id(file.ticket_id)
    comments.get(tid).push({record:null,source:location('/comments'),...commentPage})
   }
   for(const [index,item] of list.entries()){
    const wrapped=item&&typeof item==='object'&&Object.keys(item).length===1&&Object.hasOwn(item,file.kind)
    const record=cleanRecord(wrapped?item[file.kind]:item)
    const pointer=Array.isArray(value)?`/${index}`:Array.isArray(value?.[plural[file.kind]])?`/${plural[file.kind]}/${index}`:''
    const source=location(wrapped?pointer+'/'+file.kind:pointer)
    if(!component){
     id(record.id)
     if(file.kind==='ticket'){
      if(record._offline!==undefined)throw Error('source ticket must not contain packing data')
      if(tickets.has(id(record.id))){const prior=tickets.get(id(record.id));if(canonical(prior.original)!==canonical(record))throw Error('conflicting repeated ticket ID');prior.packed._offline.provenance.push(source);records.push({ticket:prior.packed});continue}
      const packed={...record,_offline:{format:FORMAT,attachments:[],history:{metrics:'missing',audits:'missing'},metric_events:[],audits:[],provenance:[source]}}
      tickets.set(id(record.id),{packed,original:record});records.push({ticket:packed})
     }else addRecord(file.kind,record,source,true)
    }else{
     if(record.ticket_id!=null&&file.ticket_id!=null&&id(record.ticket_id)!==id(file.ticket_id))throw Error('source component ticket mismatch')
     const tid=id(record.ticket_id??file.ticket_id),target=component
     const entries=target.get(tid)??[];entries.push({record:{...record,ticket_id:tid},source,...(file.kind==='comments'?commentPage:{})});target.set(tid,entries)
    }
   }
   // Zendesk's ticket endpoints side-load the people, groups and organizations
   // of their tickets (include=users,groups,organizations). A grant that cannot
   // list groups or organizations reads them this way, as the pull does.
   if(file.kind==='ticket'&&(Array.isArray(value?.tickets)||value?.ticket&&typeof value.ticket==='object'))for(const [kind,key] of [['user','users'],['group','groups'],['organization','organizations']]){
    if(value[key]===undefined)continue
    if(!Array.isArray(value[key]))throw Error(`side-loaded ${key} must be a list`)
    for(const [index,item] of value[key].entries()){const record=cleanRecord(item);id(record?.id);addRecord(kind,record,location(`/${key}/${index}`),false)}
   }
  }
 }
 for(const list of pagedLists.values())if(list.seen.size!==list.total)throw Error('source collection page missing')
 for(const [tid,{packed}] of tickets){
  const pages=comments.get(tid)
  if(pages){
   if(!pages.some(part=>part.record))throw Error('empty supplied comment component')
   pages.sort((a,b)=>a.page-b.page)
   const group=new Map();for(const part of pages){
    if(group.has(part.page)&&group.get(part.page)!==part.source.file)throw Error('duplicate comment page')
    group.set(part.page,part.source.file)
   }
   const expected=pages[0].pages
   packed._offline.comments_complete=pages.every(p=>p.complete&&p.pages===expected)&&Number.isSafeInteger(expected)&&expected>0&&group.size===expected&&Array.from({length:expected},(_,i)=>i+1).every(i=>group.has(i))
   const originalComments=packed.comments??[]
   const supplied=new Map()
   for(const part of pages){
    packed._offline.provenance.push(part.source)
    if(!part.record)continue
    const {ticket_id,...comment}=part.record,cid=id(comment.id)
    if(supplied.has(cid))throw Error('duplicate supplied comment ID')
    supplied.set(cid,comment)
   }
   packed.comments=[...supplied.values()]
   for(const original of originalComments){
    const match=supplied.get(id(original.id))
    if(!match)throw Error('embedded comment missing from supplied pages')
    if(Object.keys(original).some(key=>!Object.hasOwn(match,key)||canonical(original[key])!==canonical(match[key])))throw Error('embedded comment conflicts with supplied pages')
   }
  }
  for(const [kind,map,key] of [['metrics',metrics,'metric_events'],['audits',audits,'audits']])if(map.has(tid)){
   packed._offline.history[kind]='supplied';packed._offline[key]=map.get(tid).map(entry=>entry.record);packed._offline.provenance.push(...map.get(tid).map(entry=>entry.source))
  }
 }
 for(const map of [comments,metrics,audits])for(const tid of map.keys())if(!tickets.has(tid))throw Error('source component references a missing ticket')
 const owners=new Set(),paths=new Set()
 for(const binding of manifest.attachments??[]){
  const ticket=tickets.get(id(binding.ticket_id))?.packed;if(!ticket)throw Error('attachment ticket missing')
  const aid=id(binding.attachment_id),cid=id(binding.comment_id),key=aid
  if(owners.has(key)||paths.has(binding.path))throw Error('ambiguous attachment binding');owners.add(key);paths.add(binding.path)
  const comment=ticket.comments?.find(c=>id(c.id)===cid),attachment=comment?.attachments?.find(a=>id(a.id)===aid)
  if(!attachment)throw Error('attachment source relationship missing')
  const bytes=await local(binding.path)
  if(!bytes.length||bytes.length>48*1024||attachment.size!==bytes.length||binding.size!==bytes.length||binding.sha256!==digest(bytes))throw Error('attachment digest or size mismatch')
  ticket._offline.attachments.push({attachment_id:attachment.id,comment_id:comment.id,path:binding.path,sha256:binding.sha256,base64:bytes.toString('base64')})
 }
 const lines=records.map(record=>JSON.stringify(record));if(lines.length>5000)throw Error('split complete tickets: record count bound exceeded');if(lines.some(line=>Buffer.byteLength(line)>RECORD))throw Error('complete source record exceeds 960 KiB; the import door cannot import it')
 const output=lines.join('\n')+'\n';if(Buffer.byteLength(output)>LIMIT)throw Error('split export: packed upload exceeds 2 MiB')
 return output
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(process.argv.length!==3)throw Error('usage: node scripts/pack-zendesk-offline.mjs local-manifest.json');process.stdout.write(await packZendesk(process.argv[2]))}catch(error){console.error(`Zendesk packing refused: ${error.message}`);process.exitCode=1}
}
