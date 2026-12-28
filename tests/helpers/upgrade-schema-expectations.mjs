import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

// Prior schema definitions a migration deliberately replaces. 0110 adds only the
// native import fence to the two context message triggers' bodies.
// These migrations replace only derived schema and its maintenance triggers.
const ticketProjectionMigrations=[
  '342_chat_ticket_projections.sql',
  '343_inbox_entry_updates.sql',
  '344_inbox_reverse_sort_indexes.sql',
  '345_reporting_workload_snapshots.sql',
  '346_ticket_version_write.sql',
  '347_live_integration_event_admission.sql',
  '348_inbox_projection_frontier.sql',
  '349_workflow_journal_admission.sql',
  '379_own_agent_keys.sql',
  '385_session_renewal.sql',
].map(migration=>{
  const sql=readFileSync(new URL('../../migrations/'+migration,import.meta.url),'utf8');
  const replacements=new Map();
  for(const [,name] of sql.matchAll(/^DROP (?:INDEX|TRIGGER|TABLE) (\w+);$/gm)) replacements.set(name,undefined);
  for(const [definition,name] of sql.matchAll(/^CREATE TRIGGER (\w+)\b[\s\S]*?;\s*END;$/gm)){
    if(replacements.has(name)) replacements.set(name,{type:'trigger',sql:definition.slice(0,-1)});
  }
  for(const [definition,type,name] of sql.matchAll(/^CREATE (INDEX|VIEW) (\w+)\b[\s\S]*?;/gm)){
    if(replacements.has(name)) replacements.set(name,{type:type.toLowerCase(),sql:definition.slice(0,-1)});
  }
  return {migration,replacements};
});
// These migrations replace a derived view with the checked-in definition.
const viewMigrations=['363_specialist_draft_grants.sql'].map(migration=>{
  const sql=readFileSync(new URL('../../migrations/'+migration,import.meta.url),'utf8');
  const replacements=new Map();
  for(const [,name] of sql.matchAll(/^DROP VIEW (\w+);$/gm)) replacements.set(name,undefined);
  for(const [definition,name] of sql.matchAll(/^CREATE VIEW (\w+)\b[\s\S]*?;/gm)){
    if(replacements.has(name)) replacements.set(name,{type:'view',sql:definition.slice(0,-1)});
  }
  return {migration,replacements};
});
export const schemaExceptions = [
  {migration: '388_freshdesk_reviewer.sql', names: ['outside_desks'], change: 'Adds only nullable reviewer_json TEXT, retaining prior columns and rows'},
  {migration: '383_desk_untold.sql', names: ['outside_desks'], change: 'Adds only nullable untold_generation INTEGER; every prior column definition and row is retained'},
  {migration: '381_outside_heard.sql', names: ['outside_tickets'], change: 'Adds only nullable heard_id TEXT and heard_at INTEGER; every prior column definition and row is retained'},
  {migration: '369_procedure_rollout_choices.sql', names: ['procedure_releases', 'procedure_reopening_stop'], change: 'Adds an extended limit and two reopening choices. Replaces the unconditional reopening trigger with release-specific handling.'},
  {migration: '363_specialist_draft_grants.sql', names: ['h2h_draft_work_grants'], change: 'Replaces the draft-work grant view with the checked-in definition: the same two columns, adding specialist job grants beside draft preparation'},
  ...ticketProjectionMigrations.map(({migration,replacements})=>({
    migration,names:[...replacements.keys()],change:'Replaces derived indexes and triggers with the checked-in migration definitions',
  })),
  {migration: '352_first_content_native_setup.sql', names: ['owner_setup'], change: 'Adds a boolean first_content flag, disabled for every existing setup claim'},
  {migration: '341_open_ticket_poll_reads.sql', names: ['ticket_handle_conversation'], change: 'Drops the (project_id,conversation_id) handle-session index; ticket_handle_conversation_recent leads with the same two columns and also orders by start time; no rows change'},
  {migration: '340_ticket_update_writes.sql', names: ['inbox_entry_retimed', 'reporting_conversation_update'], change: 'Retime skips each count bucket the old and new times share; the report cohort rebuild runs only when one of its columns changes value; every statement and bucket is otherwise retained'},
  {migration: '335_socket_replay_projection.sql', names: ['conversation_outbox'], change: 'Adds only nullable message_json TEXT and media_json TEXT; every prior column definition and row is retained'},
  {migration: '328_legacy_workspace_adoption.sql', names: ['move_in_notes'], change: 'Adds only nullable bucket_id TEXT; every prior column definition and row is retained'},
  {migration: '331_legacy_cleanup_seeding.sql', names: ['legacy_package_custody'], change: 'Adds only cleanup_only INTEGER NOT NULL DEFAULT 0 and seeding_complete INTEGER NOT NULL DEFAULT 1, each constrained to 0 or 1; every prior column definition and row is retained'},
  {migration: '302_move_in_zendesk_pull.sql', names: ['move_in_runs'], change: "SQL line 7 adds only source TEXT NOT NULL DEFAULT 'upload' with CHECK IN ('upload','zendesk-pull'); every prior column definition and row is retained"},
  {migration:'299_outbound_channel_tickets.sql',names:['operator_ticket_commands'],change:'Widens only the kind CHECK to SMS/WhatsApp and adds nullable support_thread_id with ON DELETE SET NULL; retains command keys, old values and the erasure trigger'},
  {migration: '290_native_reply_drafts.sql', names: ['macro_drafts'], change: 'Makes usage_id nullable, adds nullable draft_id and requires exactly one of them; all prior columns and rows retained'},
  {migration: '293_knowledge_references.sql', names: ['workflow_version_immutable', 'outbound_notice_command_identity'], change: 'Adds only a project/table/row-keyed knowledge upgrade permit to the immutable update guards; original update targets and refusal messages retained'},
  {migration:'292_knowledge_entitlements.sql',names:['knowledge_categories'],change:'Adds requires_entitlement with a closed boolean constraint; every prior column definition is retained'},
  {migration:'281_managed_connectors.sql',names:['native_integration_destinations','api_destination_filter'],change:'Adds connector origin and permits workspace-wide Zapier subscriptions while retaining machine/native origin filters'},
  {migration:'282_messaging_surveys.sql',names:['csat_responses','csat_response_history'],change:'Widens only channel and response-surface checks to the four permitted messaging providers, retaining every column and row'},
  {migration: '0105_edition_delegation.sql', names: ['knowledge_articles'], change: 'Adds source_revision and source_incarnation; original columns retained'},
  {migration: '0108_public_answer_citations.sql', names: ['knowledge_articles', 'messages'], change: 'Adds generated publication_version and citations_json; original definitions retained'},
  {migration: '122_email_content.sql', names: ['messages'], change: 'Adds nullable content_raw TEXT'},
  {migration: '120_activation_observations.sql', names: ['activation_receipts'], change: 'Adds nullable observation_json TEXT; every prior column definition is retained'},
  {migration: '121_move_in_categories.sql', names: ['edition_category_insert', 'edition_category_delete'], change: 'Removes insertion invalidation and limits deletion invalidation to affected article ancestry'},
  {migration: '130_ticket_model.sql', names: ['conversations'], change: 'Adds only the fourteen ticket columns; every prior column definition is retained'},
  {migration: '146_participant_provenance.sql', names: ['conversation_participants'], change: "Adds joined_via TEXT NOT NULL DEFAULT 'cc_header' CHECK(joined_via IN ('cc_header','operator','self')); every prior column definition is retained"},
  {migration: '160_mailboxes.sql', names: ['conversations'], change: 'Adds nullable mailbox_id TEXT; all existing ticket columns retained'},
  {migration: '132_ticket_erasure.sql', names: ['contact_erasures'], change: 'Adds ticket_records INTEGER NOT NULL DEFAULT 0'},
  {migration: '170_knowledge_experience.sql', names: ['knowledge_categories', 'knowledge_articles'], change: 'Adds audience, allowed_domains and editor_id; prior definitions retained'},
  {migration: '181_context_message_subjects.sql', names: ['context_message_added'], change: 'Replaces the OR lookup with the keyed UNION for the same two subjects; retains the import fence'},
  {migration: '182_import_kit_reversal_retirement.sql', names: ['ik_d1_stream_revision_update'], change: 'Allows namespace/operation retirement only for a deleted stream with its recorded retirement'},
  {migration: '190_email_step_up.sql', names: ['session_factors'], change: 'Rebuilds only the proof-method CHECK to admit email_link; all four prior columns and rows retained'},
  {migration: '195_restore_trigger_boundaries.sql', names: ['conversation_record_resolution'], change: 'Adds only whitespace before CASE and between END and its comma so the pinned Wrangler SQL splitter retains statement boundaries'},
  {migration: '241_away_reply_not_a_reply.sql', names: ['workflow_changed', 'conversation_record_resolution'], change: "Adds only the away reply's (actor_role 'system') exclusions: its revision bump journals no event and is never an operator reply, and outcomes do not count it as an answer"},
  {migration: '244_csat_response_surface.sql', names: ['csat_responses', 'csat_response_history'], change: 'Adds only the signed response surface with unknown for existing feedback; every prior column and row is retained'},
  {migration: '246_imported_ticket_lifecycle.sql', names: ['ticket_conversation_defaults'], change: 'Adds only the reviewed import fence to status defaults; every other trigger clause is retained'},
  {migration: '248_customer_recovery.sql', names: ['csat_responses', 'csat_response_history'], change: 'Adds only explicit customer recovery with unknown for existing feedback; every prior column and row is retained'},
  {migration: '253_api_requests.sql', names: ['integration_tokens','native_integration_destinations'], change: 'Adds credential reference, display prefix and destination filters; legacy secret columns retained and every secret backfilled to its own credential'},
  {migration: '291_native_ticket_scope.sql', names: ['project_roles'], change: 'Adds only nullable stored ticket scope; every prior column and row is retained'},
  {migration: '251_knowledge_read_selection.sql', names: ['project_roles'], change: 'Adds only nullable knowledge_article_ids TEXT constrained to a valid JSON array; every prior column and row is retained'},
  {migration: '267_translated_ai_publications.sql', names: ['knowledge_translations'], change: 'Adds nullable publication_version TEXT; every prior column definition is retained'},
  {migration: '268_help_domain_publication.sql', names: ['knowledge_experience'], change: "Adds nullable published_host TEXT and link_color TEXT NOT NULL DEFAULT ''; every prior column definition is retained"},
  {migration: '0110_move_in.sql', names: ['context_message_added', 'context_message_removed'], change: 'WHEN NOT EXISTS(SELECT 1 FROM move_in_native_fences ...) inserted before BEGIN'},
];

// Every prior table, index, trigger and view keeps its exact definition, except
// the listed replacements, which must match their documented change exactly.
export function expectedSchema(before, after, added) {
  const changed = [];
  for (const [name, entry] of Object.entries(before)) {
    const fence = added.includes('0110_move_in.sql') && {context_message_added: 'NEW', context_message_removed: 'OLD'}[name];
    let wanted = fence ? {...entry, sql: entry.sql.replace(' BEGIN ', ` WHEN NOT EXISTS(SELECT 1 FROM move_in_native_fences f WHERE f.project_id=${fence}.project_id AND f.conversation_id=${fence}.conversation_id) BEGIN `)} : entry;
    if(added.includes('281_managed_connectors.sql')&&name==='api_destination_filter')wanted={...entry,sql:entry.sql.replace("d.credential_id IS NOT NULL AND NOT EXISTS","d.credential_id IS NOT NULL AND NOT (d.connector='zapier' AND EXISTS(SELECT 1 FROM api_credentials c WHERE c.namespace=d.project_id AND c.id=d.credential_id AND c.source_product IS NULL)) AND NOT EXISTS")};
    if (entry.type === 'table') {
      // Multiple migrations can extend the same prior table. Apply the exact
      // declared transformations in the collected migration sequence.
      const alters = tableChanges.filter(change => added.includes(change.migration) && change.table === name)
        .sort((a, b) => added.indexOf(a.migration) - added.indexOf(b.migration));
      if (alters.length) {
        const db = new DatabaseSync(':memory:');
        try {
          db.exec(entry.sql);
          for (const change of alters) db.exec(change.sql);
          wanted = {...entry, sql: db.prepare("SELECT sql FROM sqlite_master WHERE name=?").get(name).sql};
        } finally { db.close(); }
      }
    }
    if (added.includes('299_outbound_channel_tickets.sql') && name==='operator_ticket_commands') wanted={...wanted,sql:wanted.sql.replace('CREATE TABLE operator_ticket_commands(', 'CREATE TABLE "operator_ticket_commands"(').replace("CHECK(kind IN ('email','call'))", "CHECK(kind IN ('email','call','sms','whatsapp'))").replace(' created_at INTEGER NOT NULL,', ' created_at INTEGER NOT NULL,\n support_thread_id TEXT REFERENCES support_channel_threads(id) ON DELETE SET NULL,')};
    if (added.includes('282_messaging_surveys.sql') && ['csat_responses','csat_response_history'].includes(name)) wanted = {...wanted, sql: wanted.sql.replace('CREATE TABLE '+name+'(', 'CREATE TABLE \"'+name+'\"(').replace("CHECK(channel IN ('email','widget'))","CHECK(channel IN ('email','widget','sms','whatsapp','instagram','messenger'))").replace("CHECK(response_surface IN ('email','portal','widget','unknown'))","CHECK(response_surface IN ('email','portal','widget','unknown','sms','whatsapp','instagram','messenger'))")};
    if (added.includes('195_restore_trigger_boundaries.sql') && name === 'conversation_record_resolution') wanted = {...entry, sql: entry.sql.replace(/\bEND,/g, 'END ,').replace('first_resolved_at=CASE', 'first_resolved_at= CASE')};
    if (added.includes('241_away_reply_not_a_reply.sql') && awayReplyExclusions[name]) wanted = {...wanted, sql: awayReplyExclusions[name](wanted.sql)};
    if (added.includes('246_imported_ticket_lifecycle.sql') && name === 'ticket_conversation_defaults') wanted = {...wanted, sql: importedStatusDefaults(wanted.sql)};
    if (added.includes('181_context_message_subjects.sql') && name === 'context_message_added') wanted = {...entry, sql: messageSubjectTrigger};
    if (added.includes('182_import_kit_reversal_retirement.sql') && name === 'ik_d1_stream_revision_update') wanted = {...entry, sql: streamRetirementTrigger};
    if (added.includes('293_knowledge_references.sql') && knowledgeUpgradeTriggers[name]) wanted = {...entry, sql: knowledgeUpgradeTriggers[name]};
    if (added.includes('340_ticket_update_writes.sql') && sameValueTriggers[name]) wanted = {...wanted, sql: sameValueTriggers[name](wanted.sql)};
    if (added.includes('369_procedure_rollout_choices.sql') && name === 'procedure_reopening_stop') {
      if (after[name] !== undefined || after.procedure_reopening?.tbl_name !== 'conversation_resolutions'
        || after.procedure_stop_work?.tbl_name !== 'procedure_releases'
        || after.procedure_enrollment_policy?.tbl_name !== 'procedure_cohort') changed.push(name);
      continue;
    }
    // 341: ticket_handle_conversation_recent replaces this index, whose columns are its prefix.
    if (added.includes('341_open_ticket_poll_reads.sql') && name === 'ticket_handle_conversation') {
      if (after[name] !== undefined) changed.push(name);
      continue;
    }
    if (added.includes('121_move_in_categories.sql')) {
      if (name === 'edition_category_insert') {
        if (after[name] !== undefined) changed.push(name);
        continue;
      }
      if (name === 'edition_category_delete') wanted = {...entry, sql: categoryDelete};
    }
    const view=viewMigrations.findLast(item=>added.includes(item.migration)&&item.replacements.has(name));
    if (view) {
      const target=view.replacements.get(name);
      if (after[name]?.sql!==target?.sql || after[name]?.type!==target?.type) changed.push(name);
      continue;
    }
    const projection=ticketProjectionMigrations.findLast(item=>added.includes(item.migration)&&item.replacements.has(name));
    const projectedTable=entry.type==='index'&&ticketProjectionMigrations.findLast(item=>added.includes(item.migration)&&item.replacements.has(entry.tbl_name));
    if (projectedTable && projectedTable.replacements.get(entry.tbl_name)?.type!=='table') {
      if (after[name]!==undefined) changed.push(name);
      continue;
    }
    if (projection) {
      const target=projection.replacements.get(name);
      if (after[name]?.sql!==target?.sql || after[name]?.type!==target?.type) changed.push(name);
      continue;
    }
    if (JSON.stringify(after[name]) !== JSON.stringify(wanted)) changed.push(name);
  }
  return changed;
}

// 340: a retime branch also requires that the other time falls in a different bucket,
// and the report cohort rebuild gains a WHEN on its own columns.
const bucketBranch = /SELECT '(\w)' family,'(\w)' k1,(.*?) k2 WHERE \((typeof\((OLD|NEW)\.(\w+)\)='integer' AND (?:OLD|NEW)\.\w+ BETWEEN -4398046511104 AND 4398046511104)\)/g;
const cohortColumns = ['project_id','created_at','status_category','assigned_to','group_id','brand_id','channel','contact_id'].map(column => `NEW.${column} IS NOT OLD.${column}`);
const sameValueTriggers = {
  inbox_entry_retimed: sql => sql.replace(bucketBranch, (match, family, k1, expression, guard, side, column) => {
    const other = text => text.replaceAll(`${side}.${column}`, `${side === 'OLD' ? 'NEW' : 'OLD'}.${column}`);
    return `SELECT '${family}' family,'${k1}' k1,${expression} k2 WHERE (${guard}) AND NOT (${other(guard)} AND ${expression}=${other(expression)})`;
  }),
  reporting_conversation_update: sql => sql.replace(' ON conversations BEGIN', ` ON conversations\n WHEN ${cohortColumns.slice(0, 4).join(' OR ')}\n OR ${cohortColumns.slice(4).join(' OR ')} BEGIN`),
};

// 241 keeps every other byte of both triggers, including 195's boundaries.
const awayReply = "(SELECT actor_role FROM messages WHERE id=NEW.last_message_id) IS NOT 'system'";
const awayReplyExclusions = {
  workflow_changed: sql => sql.replace('AND (NEW.revision<>OLD.revision OR', `AND ((NEW.revision<>OLD.revision AND ${awayReply}) OR`).replace("WHEN NEW.revision<>OLD.revision THEN 'operator_reply'", `WHEN NEW.revision<>OLD.revision AND ${awayReply} THEN 'operator_reply'`),
  conversation_record_resolution: sql => sql.replaceAll("m.actor_role<>'contact' AND", "m.actor_role NOT IN ('contact','system') AND"),
};
const importedStatusDefaults = sql => ['status_id','status_category'].reduce((definition,column)=>definition.replace(`${column}= CASE WHEN`,`${column}= CASE WHEN EXISTS(SELECT 1 FROM move_in_native_fences f WHERE f.project_id=NEW.project_id AND f.conversation_id=NEW.id) THEN NEW.${column} WHEN`),sql);

// The deliberate replacement's full expected body: unrelated article revisions
// must not be invalidated, including articles linked through the join table.
const categoryDelete = `CREATE TRIGGER edition_category_delete BEFORE DELETE ON knowledge_categories BEGIN
 UPDATE knowledge_articles SET source_revision=source_revision+1
 WHERE project_id=OLD.project_id AND (
  category_id IN (WITH RECURSIVE descendants(id) AS (SELECT OLD.id UNION SELECT c.id FROM knowledge_categories c JOIN descendants d ON c.parent_id=d.id WHERE c.project_id=OLD.project_id) SELECT id FROM descendants)
  OR id IN (SELECT article_id FROM knowledge_article_categories WHERE category_id IN (WITH RECURSIVE descendants(id) AS (SELECT OLD.id UNION SELECT c.id FROM knowledge_categories c JOIN descendants d ON c.parent_id=d.id WHERE c.project_id=OLD.project_id) SELECT id FROM descendants))
 );
END`;

// Expected additions/replacements are explicit, independent of the migration
// files under test. Let SQLite serialize ALTER/RENAME without ignoring schema.
const tableChanges = [
  {migration: '388_freshdesk_reviewer.sql', table: 'outside_desks', sql: 'ALTER TABLE outside_desks ADD COLUMN reviewer_json TEXT;'},
  {migration: '383_desk_untold.sql', table: 'outside_desks', sql: 'ALTER TABLE outside_desks ADD COLUMN untold_generation INTEGER;'},
  {migration: '381_outside_heard.sql', table: 'outside_tickets', sql: 'ALTER TABLE outside_tickets ADD COLUMN heard_id TEXT;\nALTER TABLE outside_tickets ADD COLUMN heard_at INTEGER;'},
  {migration: '377_switch_on_verdicts.sql', table: 'switch_on_turns', sql: [
    "verdict TEXT CHECK(verdict IN ('well','different','wrong'))",
    "verdict_why TEXT NOT NULL DEFAULT ''",
    'verdict_of INTEGER',
    'money INTEGER NOT NULL DEFAULT 0 CHECK(money IN (0,1))',
    'rewritten INTEGER NOT NULL DEFAULT 0 CHECK(rewritten IN (0,1))',
    'left_out INTEGER NOT NULL DEFAULT 0 CHECK(left_out IN (0,1))',
  ].map(column => `ALTER TABLE switch_on_turns ADD COLUMN ${column};`).join('\n')},
  {migration: '369_procedure_rollout_choices.sql', table: 'procedure_releases', sql: [
    'extended_limit INTEGER CHECK(extended_limit > 100)',
    "on_reopen TEXT NOT NULL DEFAULT 'continue' CHECK(on_reopen IN ('continue','stop'))",
    "reopen_handler TEXT NOT NULL DEFAULT 'keep' CHECK(reopen_handler IN ('keep','owner','team'))",
  ].map(column => `ALTER TABLE procedure_releases ADD COLUMN ${column};`).join('\n')},
  {migration: '352_first_content_native_setup.sql', table: 'owner_setup', sql: 'ALTER TABLE owner_setup ADD COLUMN first_content INTEGER NOT NULL DEFAULT 0 CHECK(first_content IN (0,1));'},
  {migration: '335_socket_replay_projection.sql', table: 'conversation_outbox', sql: 'ALTER TABLE conversation_outbox ADD COLUMN message_json TEXT; ALTER TABLE conversation_outbox ADD COLUMN media_json TEXT;'},
  {migration: '328_legacy_workspace_adoption.sql', table: 'move_in_notes', sql: 'ALTER TABLE move_in_notes ADD COLUMN bucket_id TEXT;'},
  {migration: '331_legacy_cleanup_seeding.sql', table: 'legacy_package_custody', sql: 'ALTER TABLE legacy_package_custody ADD COLUMN cleanup_only INTEGER NOT NULL DEFAULT 0 CHECK(cleanup_only IN (0,1)); ALTER TABLE legacy_package_custody ADD COLUMN seeding_complete INTEGER NOT NULL DEFAULT 1 CHECK(seeding_complete IN (0,1));'},
  {migration: '302_move_in_zendesk_pull.sql', table: 'move_in_runs', sql: "ALTER TABLE move_in_runs ADD COLUMN source TEXT NOT NULL DEFAULT 'upload' CHECK(source IN ('upload','zendesk-pull'));"},
  {migration: '290_native_reply_drafts.sql', table: 'macro_drafts', sql: `CREATE TABLE native_reply_draft_upgrade(
 project_id TEXT NOT NULL,conversation_id TEXT NOT NULL,actor_id TEXT NOT NULL,
 usage_id TEXT REFERENCES macro_usage(id),draft_id TEXT,
 content TEXT NOT NULL,reply_type TEXT NOT NULL CHECK(reply_type IN ('public','note')),
 unresolved_json TEXT NOT NULL,media_ids_json TEXT NOT NULL,updated_at INTEGER NOT NULL,
 PRIMARY KEY(project_id,conversation_id,actor_id),
 CHECK((usage_id IS NOT NULL AND draft_id IS NULL) OR (usage_id IS NULL AND draft_id IS NOT NULL))
); DROP TABLE macro_drafts; ALTER TABLE native_reply_draft_upgrade RENAME TO macro_drafts;`},
  {migration:'292_knowledge_entitlements.sql',table:'knowledge_categories',sql:'ALTER TABLE knowledge_categories ADD COLUMN requires_entitlement INTEGER NOT NULL DEFAULT 0 CHECK(requires_entitlement IN (0,1))'},
  {migration:'281_managed_connectors.sql',table:'native_integration_destinations',sql:"ALTER TABLE native_integration_destinations ADD COLUMN connector TEXT NOT NULL DEFAULT 'native';"},
  {migration:"257_sla_slack.sql",table:"sla_policies",sql:"ALTER TABLE sla_policies ADD COLUMN slack_destination_id TEXT;"},
  {migration:"257_sla_slack.sql",table:"sla_alerts",sql:"ALTER TABLE sla_alerts ADD COLUMN slack_destination_id TEXT; ALTER TABLE sla_alerts ADD COLUMN slack_state TEXT NOT NULL DEFAULT 'not_configured'; ALTER TABLE sla_alerts ADD COLUMN slack_attempts INTEGER NOT NULL DEFAULT 0; ALTER TABLE sla_alerts ADD COLUMN slack_started_at INTEGER; ALTER TABLE sla_alerts ADD COLUMN slack_next_attempt_at INTEGER; ALTER TABLE sla_alerts ADD COLUMN slack_error TEXT;"},
  {migration:"258_teams_escalations.sql",table:"escalation_connections",sql:"ALTER TABLE escalation_connections ADD COLUMN installed_by TEXT;"},
  {migration:"259_account_lookup_fields.sql",table:"ticket_fields",sql:"DROP TABLE ticket_fields; CREATE TABLE ticket_fields(project_id TEXT NOT NULL REFERENCES projects(id),id TEXT NOT NULL,name TEXT NOT NULL,type TEXT NOT NULL CHECK(type IN ('text','number','decimal','date','dropdown','multiselect','checkbox','regex','account')),required INTEGER NOT NULL DEFAULT 0,options_json TEXT NOT NULL DEFAULT '[]',validation_json TEXT NOT NULL DEFAULT '{}',read_roles_json TEXT NOT NULL DEFAULT '[]',write_roles_json TEXT NOT NULL DEFAULT '[]',updated_at INTEGER NOT NULL,PRIMARY KEY(project_id,id));"},
  {migration:'253_api_requests.sql',table:'integration_tokens',sql:[
    'credential_id TEXT','display_prefix TEXT',
  ].map(column=>`ALTER TABLE integration_tokens ADD COLUMN ${column};`).join('\n')},
  {migration:'253_api_requests.sql',table:'native_integration_destinations',sql:'ALTER TABLE native_integration_destinations ADD COLUMN credential_id TEXT; ALTER TABLE native_integration_destinations ADD COLUMN source_product TEXT;'},

  {migration: '0105_edition_delegation.sql', table: 'knowledge_articles', sql: "ALTER TABLE knowledge_articles ADD COLUMN source_revision INTEGER NOT NULL DEFAULT 1; ALTER TABLE knowledge_articles ADD COLUMN source_incarnation TEXT NOT NULL DEFAULT ''"},
  {migration: '0108_public_answer_citations.sql', table: 'knowledge_articles', sql: "ALTER TABLE knowledge_articles ADD COLUMN publication_version TEXT GENERATED ALWAYS AS (source_incarnation || ':' || source_revision) VIRTUAL"},
  {migration: '0108_public_answer_citations.sql', table: 'messages', sql: "ALTER TABLE messages ADD COLUMN citations_json TEXT NOT NULL DEFAULT '[]'"},
  {migration: '122_email_content.sql', table: 'messages', sql: 'ALTER TABLE messages ADD COLUMN content_raw TEXT'},
  {migration: '120_activation_observations.sql', table: 'activation_receipts', sql: 'ALTER TABLE activation_receipts ADD COLUMN observation_json TEXT'},
  {migration: '130_ticket_model.sql', table: 'conversations', sql: [
    "status_id TEXT NOT NULL DEFAULT 'new'",
    "status_category TEXT NOT NULL DEFAULT 'new' CHECK(status_category IN ('new','open','pending','on_hold','solved','closed'))",
    "subject TEXT NOT NULL DEFAULT ''",
    "priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent'))",
    "channel TEXT NOT NULL DEFAULT 'widget'", 'brand_id TEXT', 'group_id TEXT', 'requester_id TEXT', 'submitter_id TEXT',
    "submitter_type TEXT NOT NULL DEFAULT 'contact'", 'ticket_version INTEGER NOT NULL DEFAULT 0', 'ticket_actor_id TEXT',
    "ticket_actor_type TEXT NOT NULL DEFAULT 'system'", "ticket_source TEXT NOT NULL DEFAULT 'system'",
  ].map(column => `ALTER TABLE conversations ADD COLUMN ${column};`).join('\n')},
  {migration: '146_participant_provenance.sql', table: 'conversation_participants', sql: "ALTER TABLE conversation_participants ADD COLUMN joined_via TEXT NOT NULL DEFAULT 'cc_header' CHECK(joined_via IN ('cc_header','operator','self'));"},
  {migration: '160_mailboxes.sql', table: 'conversations', sql: 'ALTER TABLE conversations ADD COLUMN mailbox_id TEXT'},
  {migration: '132_ticket_erasure.sql', table: 'contact_erasures', sql: 'ALTER TABLE contact_erasures ADD COLUMN ticket_records INTEGER NOT NULL DEFAULT 0'},
  {migration: '170_knowledge_experience.sql', table: 'knowledge_categories', sql: `ALTER TABLE knowledge_categories ADD COLUMN audience TEXT NOT NULL DEFAULT 'public' CHECK(audience IN ('public','signed-in','domains')); ALTER TABLE knowledge_categories ADD COLUMN allowed_domains TEXT NOT NULL DEFAULT '[]'`},
  {migration: '170_knowledge_experience.sql', table: 'knowledge_articles', sql: 'ALTER TABLE knowledge_articles ADD COLUMN editor_id TEXT'},
  {migration: '267_translated_ai_publications.sql', table: 'knowledge_translations', sql: 'ALTER TABLE knowledge_translations ADD COLUMN publication_version TEXT'},
  {migration: '268_help_domain_publication.sql', table: 'knowledge_experience', sql: "ALTER TABLE knowledge_experience ADD COLUMN published_host TEXT; ALTER TABLE knowledge_experience ADD COLUMN link_color TEXT NOT NULL DEFAULT ''"},
  {migration: '190_email_step_up.sql', table: 'session_factors', sql: `CREATE TABLE session_factors_email(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,method TEXT NOT NULL CHECK(method IN ('password','email_link','totp','webauthn','recovery','installation')),verified_at INTEGER NOT NULL); DROP TABLE session_factors; ALTER TABLE session_factors_email RENAME TO session_factors`},
  ...['csat_responses','csat_response_history'].map(table=>({migration:'244_csat_response_surface.sql',table,sql:`ALTER TABLE ${table} ADD COLUMN response_surface TEXT NOT NULL DEFAULT 'unknown' CHECK(response_surface IN ('email','portal','widget','unknown'))`})),
  ...['csat_responses','csat_response_history'].map(table=>({migration:'248_customer_recovery.sql',table,sql:`ALTER TABLE ${table} ADD COLUMN recovery TEXT NOT NULL DEFAULT 'unknown' CHECK(recovery IN ('unknown','recovered','not_recovered'))`})),
  {migration: '291_native_ticket_scope.sql', table: 'project_roles', sql: "ALTER TABLE project_roles ADD COLUMN ticket_scope_json TEXT\n CHECK(ticket_scope_json IS NULL OR coalesce((json_valid(ticket_scope_json) AND json_type(ticket_scope_json)='object' AND json_type(ticket_scope_json,'$.groupIds')='array' AND json_type(ticket_scope_json,'$.includeUngrouped') IN ('true','false')),0))"},
  {migration: '251_knowledge_read_selection.sql', table: 'project_roles', sql: "ALTER TABLE project_roles ADD COLUMN knowledge_article_ids TEXT CHECK(knowledge_article_ids IS NULL OR (json_valid(knowledge_article_ids) AND json_type(knowledge_article_ids)='array'))"},
];
const messageSubjectTrigger = 'CREATE TRIGGER context_message_added AFTER INSERT ON messages WHEN NOT EXISTS(SELECT 1 FROM move_in_native_fences f WHERE f.project_id=NEW.project_id AND f.conversation_id=NEW.conversation_id) BEGIN UPDATE context_subjects SET revision=revision+1 WHERE project_id=NEW.project_id AND subject_id IN (SELECT contact_id FROM conversations WHERE id=NEW.conversation_id AND project_id=NEW.project_id UNION SELECT NEW.actor_id); END';
const streamRetirementTrigger = "CREATE TRIGGER ik_d1_stream_revision_update BEFORE UPDATE ON ik_d1_stream_revisions WHEN NEW.stream_id IS NOT OLD.stream_id OR NEW.destination IS NOT OLD.destination OR NEW.mapping_version IS NOT OLD.mapping_version OR NEW.principal_id IS NOT OLD.principal_id OR NEW.fingerprint IS NOT OLD.fingerprint OR NEW.total IS NOT OLD.total OR NEW.layout_hash IS NOT OLD.layout_hash OR NEW.layout_revision<OLD.layout_revision OR NEW.progress_revision<=OLD.progress_revision OR ((NEW.namespace IS NOT OLD.namespace OR NEW.operation_key IS NOT OLD.operation_key) AND NOT (NEW.namespace='' AND NEW.operation_key='' AND NOT EXISTS(SELECT 1 FROM ik_d1_streams WHERE id=OLD.stream_id) AND EXISTS(SELECT 1 FROM ik_d1_retirements WHERE id=OLD.stream_id AND kind='stream'))) BEGIN SELECT RAISE(ABORT,'IMPORT_STREAM_REVISION_CHANGED'); END";

// 293 retains both immutable guards except for the exact, row-scoped upgrade
// permit. Keep their complete expected definitions independent of migrations.
const knowledgeUpgradeTriggers = {
  workflow_version_immutable: "CREATE TRIGGER workflow_version_immutable BEFORE UPDATE ON workflow_rule_versions WHEN NOT EXISTS(SELECT 1 FROM knowledge_upgrade_permits WHERE project_id=OLD.project_id AND table_name='workflow_rule_versions' AND row_key=json_array(OLD.rule_id,OLD.version)) BEGIN SELECT RAISE(ABORT,'Published workflow versions are immutable'); END",
  outbound_notice_command_identity: "CREATE TRIGGER outbound_notice_command_identity BEFORE UPDATE OF id,project_id,actor_id,intent_key,created_at,outcome,detail_json ON outbound_notice_commands WHEN NOT EXISTS(SELECT 1 FROM knowledge_upgrade_permits WHERE project_id=OLD.project_id AND table_name='outbound_notice_commands' AND row_key=json_array(OLD.id,OLD.project_id)) BEGIN SELECT RAISE(ABORT,'notice_command_immutable'); END",
};
