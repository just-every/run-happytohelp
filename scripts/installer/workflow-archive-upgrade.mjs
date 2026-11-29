import {triageTables} from './triage-archive.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {unstable_splitSqlQuery} from 'wrangler';
import {policy,schemaIdentity,excludedTable} from '@runeditrun/rer/modules/portability/catalogue';
import {r4Tables} from './r4-tables.mjs';
import {emailArchiveTables} from './email-archive-tables.mjs';
import {reportProjectionTables} from './reports-rebuild.mjs';
const {changesData}=await import(new URL('./migration-statements.mjs',import.meta.resolve('@runeditrun/rer/modules/portability/migration-history')));
const {tokens,identifier,folded}=await import(new URL('./generated.mjs',import.meta.resolve('@runeditrun/rer/modules/portability/migration-history')));

// Project additive schema changes onto the historical subsystem inventory.
// A subsystem omitted from that inventory has no table to alter or index, even
// when its later evolution lives in a migration outside its original range.
function triggerDefinition(sql){
 const list=tokens(sql),words=list.map(token=>token.quoted?undefined:folded(token.text));
 if(!['create','drop'].includes(words[0])||words[1]!=='trigger')return;
 const name=list[words[2]==='if'?(words[0]==='create'?5:4):2];
 return {name:folded(identifier(name).replace(/;$/,'')),operation:words[0],list,words};
}
function omittedTrigger(sql,omitted){
 const trigger=triggerDefinition(sql);
 if(trigger?.operation!=='create')return false;
 // Only table references count; a quoted message or an identically named
 // column does not make a trigger part of an omitted subsystem.
 return trigger.list.some((token,index)=>['on','from','join','update','into','references'].includes(trigger.words[index-1])
  &&token.text[0]!=="'"&&omitted.includes(folded(identifier(token).replace(/;$/,''))));
}
function omittedSchemaChange(sql,omitted,omittedTriggers,migration){
 const list=tokens(sql),words=list.map(token=>token.quoted?undefined:folded(token.text));
 const trigger=triggerDefinition(sql);
 if(trigger)return omittedTriggers.has(trigger.name);
 // Pre-email inventories omit 162, so 299 has no command table to rebuild.
 // Project out only that table's copy/swap; the rest of 299 still applies.
 if(migration==='299_outbound_channel_tickets.sql'&&omitted.includes('operator_ticket_commands')){
  const target=list[2]&&folded(identifier(list[2]).replace(/;$/,''));
  if(target==='operator_ticket_commands_next'&&(
   words[0]==='create'&&words[1]==='table'||words[0]==='insert'&&words[1]==='into'||words[0]==='alter'&&words[1]==='table'&&words[3]==='rename'
  )||target==='operator_ticket_commands'&&words[0]==='drop'&&words[1]==='table')return true;
 }
 // Migrations 313, 314 and 319 fill the inbox's derived tables; every import rebuilds them from the restored rows instead.
 if(words[0]==='insert'&&words[1]==='into'&&['inbox_entries','inbox_tallies','inbox_tag_tallies','inbox_field_tallies','inbox_unread','inbox_unread_tallies','inbox_facets','inbox_counts','inbox_rollups','inbox_visitor_waiting'].includes(folded(identifier(list[2]))))return true;
 // Migration 318 fills the cutover page's derived sets the same way.
 if(words[0]==='insert'&&words[1]==='into'&&['cutover_zendesk_conversations','cutover_legacy_conversations','cutover_widget_arrivals','cutover_legacy_runs','cutover_tallies'].includes(folded(identifier(list[2]))))return true;
 // Migration 318 fills the contacts' live tally and rebuilds contact_search; every import rebuilds both from the restored rows instead.
 if(words[0]==='insert'&&words[1]==='into'&&folded(identifier(list[2]))==='contact_tallies')return true;
 if(words[0]==='insert'&&words[1]==='into'&&folded(identifier(list[2]))==='contact_search'&&/'rebuild'/.test(sql))return true;
 // Report projections are rebuilt after import. Their backfills cannot run
 // against a historical inventory that deliberately omits merge/ticket stores.
 if(words[0]==='insert'&&words[1]==='into'&&reportProjectionTables.includes(folded(identifier(list[2]))))return true;
 // Migration 320 only deletes the legacy import's trigger-written rows (the workflow journal among them) and changes no schema; an archive carries
 // whatever rows remain, so a historical schema is not made unreadable by it.
 if(migration==='320_legacy_import_work_repair.sql'&&words[0]==='delete')return true;
 let target;
 if(words[0]==='alter'&&words[1]==='table'&&words[3]==='add')target=list[2];
 else if(words[0]==='create'&&(words[1]==='index'||words[1]==='unique'&&words[2]==='index'))target=list[words.indexOf('on')+1];
 return target!==undefined&&omitted.includes(folded(target.quoted?identifier(target):target.text));
}

export const workflowTables=['workflow_queue_turns','workflow_events','workflow_event_sequence','workflow_clock','ticket_followups','workflow_calendars','sla_policies','ticket_sla_state','sla_alerts','sla_scheduler_cursors','workflow_rules','workflow_rule_versions','workflow_runs','workflow_action_receipts','workflow_notifications','workflow_time_state','workflow_scheduler_cursors','routing_operators','routing_state','routing_decisions','workflow_schedules'];
export const ticketTables=['ticket_statuses','ticket_groups','ticket_group_members','ticket_fields','ticket_field_values','ticket_history','ticket_views'];

// The exact R3 row transition remains supported, including old erasure receipts.
// No invented customer data: these are the cells migration 130/132 introduced.
export function workflowArchiveUpgradeRow(table,row){
 // The native draft rebuild retains every old cell and adds only a null direct-draft marker.
 if(table==='macro_drafts'&&row.draft_id===undefined)return {...row,draft_id:null};
 if(table==='conversations'&&row.status_id===undefined){
  const category=row.resolved_at!==null?'solved':row.revision>0?'open':'new';
  row={...row,status_id:category,status_category:category,subject:'',priority:'normal',channel:'widget',brand_id:row.project_id,group_id:null,requester_id:row.contact_id,submitter_id:row.contact_id,submitter_type:'contact',ticket_version:0,ticket_actor_id:null,ticket_actor_type:'system',ticket_source:'rer'};
 }
 if(table==='conversations'&&row.mailbox_id===undefined)return {...row,mailbox_id:null};
 // 146: archived participants without provenance remain unproven.
 if(table==='conversation_participants'&&row.joined_via===undefined)return {...row,joined_via:'cc_header'};
 if(table==='contact_erasures'&&row.ticket_records===undefined)return {...row,ticket_records:0};
 return row;
}

/** Enumerate only installation-produced schemas before R5, with or without
 * R3's ticket migrations. Later independent migrations still form part of each
 * historical schema. Never apply 150-159 while constructing that inventory. */
export async function workflowArchivePolicy(root,input,{beforeTickets=false,beforeR4=false,beforeEmail=false}={}){
 const omitted=[...triageTables,...workflowTables,...(beforeTickets?ticketTables:[]),...(beforeR4?r4Tables:[]),...(beforeEmail?emailArchiveTables:[])];
 const result={...input,excludeTables:[...new Set([...input.excludeTables,...omitted])],replaceableTables:input.replaceableTables.filter(table=>!omitted.includes(table))},config=policy(result);
 const scratch=new DatabaseSync(':memory:'),acceptedSchemas={...input.acceptedSchemas};
 const db={prepare(sql){return {bind(...args){this.args=args;return this;},async all(){return {results:scratch.prepare(sql).all(...(this.args??[]))};}};}};
 try{
  // v0.4.2, the last pre-ticket release, ends at 190; every later migration
  // (191's ticket_history index onward) only ever runs after the ticket model.
  // R7b's reserved 172–174 numbers also landed after the pre-ticket release.
  const migrations=await Promise.all((await readdir(join(root,'migrations'))).filter(name=>name.endsWith('.sql')).sort()
   .map(async name=>({name,statements:unstable_splitSqlQuery(await readFile(join(root,'migrations',name),'utf8'))})));
  // Read definitions even in omitted migrations so later DROP/CREATE pairs
  // stay together. SQLite validates every trigger when a later table is
  // renamed; historical inventories cannot retain references to absent stores.
  const omittedTriggers=new Set(migrations.flatMap(migration=>migration.statements)
   .filter(sql=>omittedTrigger(sql,omitted)).map(sql=>triggerDefinition(sql).name));
  const draftRebuild='290_native_reply_drafts.sql';
  const selected=migrations.filter(({name})=>!/^22[0-9]_/.test(name)&&!/^15[0-9]_/.test(name)&&(!beforeTickets||!/^13[0-9]_/.test(name)&&!/^17[234]_/.test(name)&&name<'191_')&&(!beforeR4||!/^14[0-9]_/.test(name)&&name!==draftRebuild)&&(!beforeEmail||!/^16[0-9]_/.test(name)));
  const names=selected.map(({name})=>name);
  const plan=selected.map(({name,statements})=>statements.filter(sql=>!omittedSchemaChange(sql,omitted,omittedTriggers,name)));
  for(let index=0;index<plan.length;index++){
   for(const sql of plan[index])scratch.exec(sql);
   const tables=scratch.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row=>row.name).filter(name=>!excludedTable(name,result)&&!(result.derivedTables??[]).some(derived=>name===derived||name.startsWith(derived+'_')));
   // Retain Base's refusal of unrelated skipped data migrations. Only the
   // explicitly supported ticket backfill above is allowed to upgrade rows.
   // This edition-owned rebuild copies the original draft cells exactly; the
   // row adapter above supplies its nullable marker. All other data migrations
   // retain the existing refusal fence.
   if(plan.slice(index+1).some((statements,offset)=>names[index+1+offset]!==draftRebuild&&statements.some(sql=>changesData(sql,tables))))continue;
   acceptedSchemas[await schemaIdentity(db,config)]={upgradeRow:workflowArchiveUpgradeRow};
  }
  return {...result,acceptedSchemas};
 }finally{scratch.close();}
}
