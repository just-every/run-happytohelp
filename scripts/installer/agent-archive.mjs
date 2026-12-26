import {PortabilityError} from '@runeditrun/rer/modules/portability';
import {mailFileInventory,validMailFiles} from './agent-file-archive.mjs';
import {createHash} from 'node:crypto';

// Old intake keys can only be recognized as stale on a restored installation.
function draftWakeArchiveRow(row){
 const digest=/^[0-9a-f]{64}$/.test(row.wake_key)?row.wake_key:createHash('sha256').update(row.wake_key).digest('hex');
 return {id:row.id,wake_key:digest,grant_id:null,conversation_id:null,current:0};
}

/** Restoring support history never restores a live procedure rollout. */
export function agentArchiveRow(table,row){
 if(table==='h2h_draft_work_wakes')return draftWakeArchiveRow(row);
 if(table==='procedure_releases')return {...row,state:'stopped',stopped_at:row.stopped_at??row.created_at};
 return row;
}
export async function agentArchiveSafety({db,tables,manifest}){
 const files=mailFileInventory();
 for(const object of manifest.objects)if(object.bucket==='FILES')files.object(object);
 if(!await validMailFiles(db,tables,files))throw new PortabilityError('unsettled_mail_files',409);
 const q=name=>'"'+tables[name].replaceAll('"','""')+'"',checks=[];
 if(tables.h2h_draft_work_wakes)checks.push(`SELECT 1 FROM ${q('h2h_draft_work_wakes')} WHERE current<>0 OR grant_id IS NOT NULL OR conversation_id IS NOT NULL OR length(wake_key)<>64 OR wake_key GLOB '*[^0-9a-f]*' LIMIT 1`);
 for(const name of ['agent_door_effect_head','agent_door_receiver_qualifications','agent_door_standing_approvals','agent_door_business_asks','h2h_import_order_plans','h2h_import_order_reviews','h2h_import_orders','h2h_delegated_notices','agent_door_relay','agent_door_replay_aliases','agent_door_owner_sponsors','agent_door_installer_grants'])if(tables[name]&&await db.prepare('SELECT 1 FROM '+q(name)+' LIMIT 1').first())throw Error('Installation-private agent custody cannot be imported');
 if(tables.followup_obligations&&tables.conversations&&tables.messages){
  checks.push(`SELECT 1 FROM ${q('followup_obligations')} o LEFT JOIN ${q('conversations')} c ON c.id=o.conversation_id AND c.project_id=o.project_id LEFT JOIN ${q('messages')} m ON m.id=o.message_id AND m.project_id=o.project_id AND m.conversation_id=o.conversation_id WHERE c.id IS NULL OR m.id IS NULL OR o.quote_start<0 OR o.quote_end<=o.quote_start OR o.quote_end>length(m.content) LIMIT 1`);
  if(tables.escalation_issues)checks.push(`SELECT 1 FROM ${q('followup_obligations')} o LEFT JOIN ${q('escalation_issues')} i ON i.id=o.dependency_id AND i.project_id=o.project_id WHERE o.dependency_id IS NOT NULL AND i.id IS NULL LIMIT 1`);
 }
 if(tables.procedure_releases&&tables.advice_procedure_versions&&tables.training_runs)checks.push(`SELECT 1 FROM ${q('procedure_releases')} r LEFT JOIN ${q('advice_procedure_versions')} v ON v.id=r.version_id AND v.project_id=r.project_id AND v.procedure_key=r.procedure_key LEFT JOIN ${q('training_runs')} e ON e.id=r.evaluation_id AND e.project_id=r.project_id WHERE v.id IS NULL OR e.id IS NULL OR r.state<>'stopped' LIMIT 1`);
 if(tables.procedure_cohort&&tables.procedure_releases&&tables.conversations)checks.push(`SELECT 1 FROM ${q('procedure_cohort')} pc LEFT JOIN ${q('procedure_releases')} r ON r.id=pc.release_id AND r.project_id=pc.project_id LEFT JOIN ${q('conversations')} c ON c.id=pc.conversation_id AND c.project_id=pc.project_id WHERE r.id IS NULL OR c.id IS NULL LIMIT 1`);
 if(tables.procedure_generation&&tables.procedure_releases&&tables.ai_generations)checks.push(`SELECT 1 FROM ${q('procedure_generation')} pg LEFT JOIN ${q('procedure_releases')} r ON r.id=pg.release_id AND r.version_id=pg.version_id LEFT JOIN ${q('ai_generations')} g ON g.id=pg.generation_id AND g.project_id=r.project_id WHERE r.id IS NULL OR g.id IS NULL LIMIT 1`);
 if(tables.knowledge_proposals&&tables.conversations&&tables.messages&&tables.conversation_resolutions&&tables.knowledge_categories)checks.push(`SELECT 1 FROM ${q('knowledge_proposals')} p LEFT JOIN ${q('conversations')} c ON c.id=p.conversation_id AND c.project_id=p.project_id LEFT JOIN ${q('messages')} m ON m.id=p.message_id AND m.project_id=p.project_id AND m.conversation_id=p.conversation_id LEFT JOIN ${q('conversation_resolutions')} r ON r.id=p.resolution_id AND r.project_id=p.project_id AND r.conversation_id=p.conversation_id LEFT JOIN ${q('knowledge_categories')} k ON k.id=p.category_id AND k.project_id=p.project_id WHERE c.id IS NULL OR m.id IS NULL OR r.id IS NULL OR k.id IS NULL OR k.audience<>'domains' OR json_array_length(k.allowed_domains)<>1 OR json_extract(k.allowed_domains,'$[0]')<>p.source_domain LIMIT 1`);
 if(checks.length){const results=await db.batch(checks.map(sql=>db.prepare(sql)));if(results.some(r=>r.results.length))throw Error('Agent archive contains an invalid source, procedure or live release relationship');}
}
