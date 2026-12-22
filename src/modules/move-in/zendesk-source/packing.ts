import {LIMITS} from '../types'
import {sha256} from '../../import-kit/src/d1/index'
import {assertNoCredentials,CredentialError} from '../../import-kit/src/provenance/credentials'
import {admitExport} from '../routes'
import {zendeskField} from '../readers/zendesk-fields'
import {ZendeskError} from '../zendesk-connection/errors'
import type {PullContext} from './context'
import {settled,ticketFieldsHash} from './settle'
import {TICKET_STATUS} from '../ticket-status'
import {refuse,zendeskId,type StagedKind} from './staging'
/** A batch is an ordinary Move in upload in every bound but its source: at most
 * 2 MiB and 5,000 records, carrying the people, companies and field definitions its
 * tickets and replies reference, framed as the Zendesk reader takes them
 * (`{"ticket":{...}}`, `{"ticket_comment":{...}}`). */
const BATCH_BYTES=LIMITS.inputBytes-16*1024,BATCH_RECORDS=LIMITS.records,CANDIDATES=200,READMISSIONS=100
interface Row {source_id:string;bytes:number;refs_json?:string|null;organization?:string|null}
/** A held ticket's status is staged on the ticket's own row and packed as a record of its own. */
type PackedKind=StagedKind|typeof TICKET_STATUS
const carriesStatus="kind='ticket' AND state IN ('deleted','missing') AND record_json IS NOT NULL"
interface Batch {lines:string[];primary:{kind:PackedKind;id:string}[];packed:Partial<Record<StagedKind,string[]>>;tickets?:Map<string,string>}
/** Inspect exactly what the whole-file backstop will see, including supporting
 * records. Commit refusals before selecting again: queued deletions are not yet
 * visible, and no original containing a refused record may enter Move in. */
function credentialSafe(ctx:PullContext,batch:Batch){
 let refused=0
 for(const line of batch.lines){
  const framed=JSON.parse(line)
  try{assertNoCredentials(framed)}catch(error){
   if(!(error instanceof CredentialError))throw error
   const [kind,record]=Object.entries(framed)[0] as [StagedKind,{id:unknown}]
   refuse(ctx,kind,zendeskId(record.id),error.message)
   // Keep even an entirely unsafe batch inside one invocation's D1 budget.
   if(++refused>=CANDIDATES)break
  }
 }
 return refused===0
}
const ids=(values:Iterable<string>)=>JSON.stringify([...values])
async function sized(ctx:PullContext,kind:StagedKind,states:string[],wanted?:string[],limit=1000){
 if(wanted&&!wanted.length)return [] as Row[]
 return (await ctx.env.DB.prepare(`SELECT source_id,length(CAST(record_json AS BLOB)) bytes,refs_json${kind==='user'?",CAST(json_extract(record_json,'$.organization_id') AS TEXT) organization":''} FROM move_in_zendesk_staged WHERE pull_id=? AND kind=? AND state IN (SELECT value FROM json_each(?)) ${wanted?'AND source_id IN (SELECT value FROM json_each(?))':''} ORDER BY CAST(source_id AS INTEGER) LIMIT ?`).bind(ctx.pull.id,kind,JSON.stringify(states),...(wanted?[ids(wanted)]:[]),limit).all<Row>()).results
}
async function bodies(ctx:PullContext,kind:StagedKind,wanted:string[]){
 if(!wanted.length)return new Map<string,string>()
 const rows=(await ctx.env.DB.prepare('SELECT source_id,record_json FROM move_in_zendesk_staged WHERE pull_id=? AND kind=? AND source_id IN (SELECT value FROM json_each(?))').bind(ctx.pull.id,kind,ids(wanted)).all<{source_id:string;record_json:string}>()).results
 return new Map(rows.map(row=>[row.source_id,row.record_json]))
}
/** A field definition the reader would refuse is left out of ticket batches: the
 * ticket then imports with that value kept in its source custody, named as an
 * omission. Every definition is still reviewed in the fields batch. */
async function acceptedFields(ctx:PullContext,wanted:string[]){
 const accepted=new Set<string>()
 for(const [id,body] of await bodies(ctx,'ticket_field',wanted)){try{zendeskField({sourceId:id,payload:JSON.parse(body)} as any,ctx.pull.project_id,false);accepted.add(id)}catch{}}
 return accepted
}
/** New tickets first, then replies on tickets earlier imports hold, then what became of those tickets, with what they reference. */
async function ticketBatch(ctx:PullContext,limit:number):Promise<Batch|null>{
 const tickets=await sized(ctx,'ticket',['ready'],undefined,Math.min(limit,CANDIDATES)),room=Math.min(limit,CANDIDATES),replies=tickets.length<room?await sized(ctx,'ticket_comment',['ready'],undefined,room-tickets.length):[]
 const statuses=tickets.length+replies.length<room?(await ctx.env.DB.prepare(`SELECT source_id,length(CAST(record_json AS BLOB)) bytes FROM move_in_zendesk_staged WHERE pull_id=? AND ${carriesStatus} ORDER BY CAST(source_id AS INTEGER) LIMIT ?`).bind(ctx.pull.id,room-tickets.length-replies.length).all<Row>()).results:[]
 const candidates=[...tickets.map(row=>({kind:'ticket' as PackedKind,row})),...replies.map(row=>({kind:'ticket_comment' as PackedKind,row})),...statuses.map(row=>({kind:TICKET_STATUS as PackedKind,row}))];if(!candidates.length)return null
 const refs=new Map(candidates.map(c=>[`${c.kind}/${c.row.source_id}`,JSON.parse(c.row.refs_json||'{"users":[],"fields":[]}') as {users:string[];fields:string[]}]))
 const users=new Map((await sized(ctx,'user',['ready','packed'],[...new Set([...refs.values()].flatMap(r=>r.users))])).map(u=>[u.source_id,u]))
 const organizations=new Map((await sized(ctx,'organization',['ready','packed'],[...new Set([...users.values()].map(u=>u.organization).filter((id):id is string=>!!id))])).map(o=>[o.source_id,o]))
 const fieldRows=new Map((await sized(ctx,'ticket_field',['ready','packed'],[...new Set([...refs.values()].flatMap(r=>r.fields))])).map(f=>[f.source_id,f])),accepted=await acceptedFields(ctx,[...fieldRows.keys()])
 const chosen:{kind:PackedKind;id:string}[]=[],people=new Set<string>(),companies=new Set<string>(),fields=new Set<string>();let bytes=0,records=0
 for(const {kind,row} of candidates){
  const ref=refs.get(`${kind}/${row.source_id}`)!,addUsers=ref.users.filter(id=>users.has(id)&&!people.has(id)),addCompanies=[...new Set(addUsers.map(id=>users.get(id)!.organization).filter((id):id is string=>!!id&&organizations.has(id)&&!companies.has(id)))],addFields=ref.fields.filter(id=>accepted.has(id)&&!fields.has(id))
  const cost=row.bytes+kind.length+6+addUsers.reduce((n,id)=>n+users.get(id)!.bytes+10,0)+addCompanies.reduce((n,id)=>n+organizations.get(id)!.bytes+18,0)+addFields.reduce((n,id)=>n+fieldRows.get(id)!.bytes+18,0),count=1+addUsers.length+addCompanies.length+addFields.length
  if(chosen.length&&(bytes+cost>BATCH_BYTES||records+count>BATCH_RECORDS))break
  chosen.push({kind,id:row.source_id});addUsers.forEach(id=>people.add(id));addCompanies.forEach(id=>companies.add(id));addFields.forEach(id=>fields.add(id));bytes+=cost;records+=count
 }
 const of=(kind:PackedKind)=>chosen.filter(c=>c.kind===kind).map(c=>c.id)
 const [t,c,s,u,o,f]=await Promise.all([bodies(ctx,'ticket',of('ticket')),bodies(ctx,'ticket_comment',of('ticket_comment')),bodies(ctx,'ticket',of(TICKET_STATUS)),bodies(ctx,'user',[...people]),bodies(ctx,'organization',[...companies]),bodies(ctx,'ticket_field',[...fields])])
 const refused=(await ctx.env.DB.prepare("SELECT source_id,reason FROM move_in_zendesk_refusals WHERE pull_id=? AND kind='user' AND source_id IN (SELECT value FROM json_each(?))").bind(ctx.pull.id,ids([...new Set([...t.values()].map(body=>String(JSON.parse(body).assignee_id)))])).all<{source_id:string;reason:string}>()).results
 // Review context does not change the source field hash used by catch-up.
 const packedTickets=new Map(t)
 for(const [id,body] of t){const ticket=JSON.parse(body),refusal=refused.find(row=>row.source_id===String(ticket.assignee_id));if(refusal)packedTickets.set(id,JSON.stringify({...ticket,_assignee_refusal:{sourceId:refusal.source_id,reason:refusal.reason}}))}
 const lines=[...[...companies].map(id=>`{"organization":${o.get(id)}}`),...[...fields].map(id=>`{"ticket_field":${f.get(id)}}`),...[...people].map(id=>`{"user":${u.get(id)}}`),...chosen.map(({kind,id})=>`{"${kind}":${(kind==='ticket'?packedTickets:kind===TICKET_STATUS?s:c).get(id)}}`)]
 return {lines,primary:chosen,packed:{user:[...people],organization:[...companies],ticket_field:[...fields]},tickets:t}
}
/** After every ticket: people no ticket referenced (with their companies), then
 * companies, field definitions and articles, each kind in batches of its own. */
async function remainingBatch(ctx:PullContext,limit:number):Promise<Batch|null>{
 for(const kind of ['user','organization','ticket_field','article'] as StagedKind[]){
  const rows=await sized(ctx,kind,['ready'],undefined,Math.min(limit,1000));if(!rows.length)continue
  const organizations=kind==='user'?new Map((await sized(ctx,'organization',['ready','packed'],[...new Set(rows.map(r=>r.organization).filter((id):id is string=>!!id))])).map(o=>[o.source_id,o])):new Map<string,Row>()
  const chosen:string[]=[],companies=new Set<string>();let bytes=0
  for(const row of rows){
   const company=row.organization??null,add=company&&organizations.has(company)&&!companies.has(company)?[company]:[],cost=row.bytes+kind.length+6+add.reduce((n,id)=>n+organizations.get(id)!.bytes+18,0)
   if(chosen.length&&(bytes+cost>BATCH_BYTES||chosen.length+companies.size+add.length>=BATCH_RECORDS))break
   chosen.push(row.source_id);add.forEach(id=>companies.add(id));bytes+=cost
  }
  const [main,o]=await Promise.all([bodies(ctx,kind,chosen),bodies(ctx,'organization',[...companies])])
  return {lines:[...[...companies].map(id=>`{"organization":${o.get(id)}}`),...chosen.map(id=>`{"${kind}":${main.get(id)}}`)],primary:chosen.map(id=>({kind,id})),packed:{organization:[...companies]}}
 }
 return null
}
/** One batch per invocation enters Move in through the same admission as an
 * upload, once every staged record has settled against earlier imports. Packing is
 * deterministic, so a repeated step finds the same run; a batch identical to one
 * that stopped, was undone or was erased is admitted again as a new run. A batch
 * admission refuses is halved until the one record it names is refused by name. */
export async function packBatch(ctx:PullContext){
 if(!await settled(ctx))return
 const ordinal=Number(ctx.cursor.ordinal??0),limit=Number(ctx.cursor.limit??CANDIDATES)
 const batch=await ticketBatch(ctx,limit)??await remainingBatch(ctx,limit)
 if(!batch){await finishPacking(ctx);return}
 if(!credentialSafe(ctx,batch)){ctx.more=true;return}
 const bytes=await admissible(ctx,batch.lines)
 const result=await admitExport(ctx.env,{project_id:ctx.pull.project_id,actor_id:ctx.pull.actor_id,session_hash:ctx.pull.session_hash},'zendesk',`zendesk-pull-${ctx.pull.id.slice(0,8)}-${ordinal+1}.jsonl`,bytes,'zendesk-pull')
 if(result.status===200||result.status===201){
  // If an interactive upload won the admission race, leave it in the owner's
  // custody and try the next distinct file spelling on the next delivery.
  if(result.body.data.source!=='zendesk-pull'){ctx.more=true;return}
  const runId=String(result.body.data.id)
  ctx.statements.push(ctx.env.DB.prepare('INSERT INTO move_in_zendesk_pull_runs(pull_id,ordinal,run_id) VALUES(?,?,?) ON CONFLICT(pull_id,ordinal) DO NOTHING').bind(ctx.pull.id,ordinal,runId))
  const primary=[...new Set(batch.primary.map(p=>p.kind))].filter(kind=>kind!==TICKET_STATUS).map(kind=>[kind,batch.primary.filter(p=>p.kind===kind).map(p=>p.id)])
  const statuses=batch.primary.filter(p=>p.kind===TICKET_STATUS).map(p=>p.id)
  if(statuses.length){ctx.statements.push(ctx.env.DB.prepare(`UPDATE move_in_zendesk_staged SET record_json=NULL WHERE pull_id=? AND ${carriesStatus} AND source_id IN (SELECT value FROM json_each(?))`).bind(ctx.pull.id,ids(statuses)));ctx.counts.statuses=(ctx.counts.statuses??0)+statuses.length}
  for(const [kind,list] of [...primary,...Object.entries(batch.packed)] as [StagedKind,string[]][])if(list?.length)ctx.statements.push(ctx.env.DB.prepare(`UPDATE move_in_zendesk_staged SET state='packed'${['ticket','ticket_comment','article'].includes(kind)?',record_json=NULL':''} WHERE pull_id=? AND kind=? AND source_id IN (SELECT value FROM json_each(?))`).bind(ctx.pull.id,kind,ids(list)))
  // Each packed ticket's own fields, so a later pull can tell a field change from new replies.
  if(batch.tickets?.size)ctx.statements.push(ctx.env.DB.prepare("INSERT OR REPLACE INTO move_in_zendesk_ticket_fields(project_id,source_id,fields_hash) SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.hash') FROM json_each(?)").bind(ctx.pull.project_id,JSON.stringify([...batch.tickets].map(([id,body])=>({id,hash:ticketFieldsHash(JSON.parse(body))})))))
  ctx.cursor.ordinal=ordinal+1;delete ctx.cursor.limit
 }else if(result.status===422||result.status===410){
  if(batch.primary.length>1)ctx.cursor.limit=Math.max(1,Math.floor(batch.primary.length/2))
  else{const {kind}=batch.primary[0];refuse(ctx,kind===TICKET_STATUS?'ticket':kind,batch.primary[0].id,String(result.body?.diagnostic?.code??result.body?.code??'import_admission_refused'));delete ctx.cursor.limit}
 }else throw new ZendeskError('zendesk_batch_admission_failed',result.status)
 ctx.more=true
}
/** The same bytes as an earlier run return that run while it can still carry them
 * for this pull's member: a pulled batch ready for review or completed, or this step
 * repeated finding its own batch still being admitted or prepared under this pull's
 * session, without a stop. Any other earlier run (another member's, stopped, left
 * importing by a stopped pull, undone, erased, or left in preparation by another
 * session) is admitted again as a new run: a trailing blank line, which the reader
 * skips, makes it a new file with the same records. */
const CARRIES=['ready','completed'],PREPARING=['uploading','uploaded','parsing','planning']
async function admissible(ctx:PullContext,lines:string[]){
 for(let blank=0;blank<READMISSIONS;blank++){
  const bytes=new TextEncoder().encode(lines.join('\n')+'\n'+'\n'.repeat(blank))
  const prior=await ctx.env.DB.prepare("SELECT actor_id,state,error,session_hash,source FROM move_in_runs WHERE project_id=? AND vendor='zendesk' AND artifact_hash=?").bind(ctx.pull.project_id,sha256(bytes)).first<{actor_id:string;state:string;error:string|null;session_hash:string;source:string}>()
  if(!prior||prior.source==='zendesk-pull'&&prior.actor_id===ctx.pull.actor_id&&!prior.error&&(CARRIES.includes(prior.state)||PREPARING.includes(prior.state)&&prior.session_hash===ctx.pull.session_hash))return bytes
 }
 throw new ZendeskError('zendesk_batch_readmission_limit')
}
/** Every source record is now held by a run's private custody; staged copies go. */
async function finishPacking(ctx:PullContext){
 const rows=(await ctx.env.DB.prepare('SELECT kind,state,COUNT(*) n FROM move_in_zendesk_staged WHERE pull_id=? GROUP BY kind,state').bind(ctx.pull.id).all<{kind:string;state:string;n:number}>()).results
 const n=(kind:string,...states:string[])=>rows.filter(row=>row.kind===kind&&(!states.length||states.includes(row.state))).reduce((sum,row)=>sum+row.n,0)
 const refused=(await ctx.env.DB.prepare("SELECT kind,COUNT(*) n FROM move_in_zendesk_refusals f WHERE pull_id=? AND NOT EXISTS(SELECT 1 FROM move_in_zendesk_staged s WHERE s.pull_id=f.pull_id AND s.kind=f.kind AND s.source_id=f.source_id) GROUP BY kind").bind(ctx.pull.id).all<{kind:string;n:number}>()).results,r=(kind:string)=>refused.find(row=>row.kind===kind)?.n??0
 ctx.counts.source={tickets:n('ticket')+r('ticket'),deleted:n('ticket','deleted'),replies:n('ticket_comment')+r('ticket_comment'),statuses:ctx.counts.statuses??0,users:n('user','packed','ready')+r('user'),missingUsers:n('user','missing'),organizations:n('organization','packed','ready')+r('organization'),ticketFields:n('ticket_field')+r('ticket_field'),articles:n('article')+r('article')}
 ctx.statements.push(ctx.env.DB.prepare('DELETE FROM move_in_zendesk_staged WHERE pull_id=?').bind(ctx.pull.id))
 ctx.patch.resume_json=JSON.stringify(ctx.resume);ctx.state='reviewing';ctx.phase='review';ctx.cursor={}
}
