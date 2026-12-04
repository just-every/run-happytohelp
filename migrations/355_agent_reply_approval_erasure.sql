-- An erasure may commit after the audience was prepared but before approval is saved.
CREATE TRIGGER IF NOT EXISTS h2h_agent_reply_approval_erasure
BEFORE INSERT ON agent_door_approvals
WHEN json_extract(NEW.saved,'$.tool')='happytohelp.conversations.reply' AND EXISTS(
 SELECT 1 FROM conversations c
 JOIN contacts ct ON ct.project_id=c.project_id
 JOIN json_each(NEW.saved,'$.summary.items') item
 WHERE c.id=json_extract(NEW.saved,'$.args.id')
 AND (item.value GLOB 'Email recipient: *' OR item.value GLOB 'Widget chat: *' OR item.value GLOB 'Customer portal: *')
 AND substr(item.value,-length(ct.id)-2)='('||ct.id||')'
 AND (coalesce(json_extract(ct.metadata_json,'$.is_erasing'),0)=1 OR coalesce(json_extract(ct.metadata_json,'$.is_erased'),0)=1
  OR EXISTS(SELECT 1 FROM contact_erasures erased WHERE erased.project_id=ct.project_id AND erased.contact_id=ct.id)
  OR EXISTS(SELECT 1 FROM mailbox_contact_aliases alias JOIN contacts canonical ON canonical.project_id=alias.project_id AND canonical.id=alias.canonical_id
   WHERE alias.project_id=ct.project_id AND alias.contact_id=ct.id AND coalesce(json_extract(canonical.metadata_json,'$.is_erasing'),0)=1))
)
BEGIN
 SELECT RAISE(ABORT,'subject_erased');
END;
