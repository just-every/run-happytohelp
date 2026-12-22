-- An erasure may start or commit after the people of a started conversation were prepared but before the approval naming them is saved.
-- Each person's line ends with their contact id in brackets.
CREATE TRIGGER IF NOT EXISTS h2h_agent_start_approval_erasure
BEFORE INSERT ON agent_door_approvals
WHEN json_extract(NEW.saved,'$.tool')='happytohelp.conversations.start' AND EXISTS(
 SELECT 1 FROM (
  SELECT rtrim(substr(item.value,length(rtrim(item.value,replace(item.value,'(','')))+1),')') contact_id
  FROM json_each(NEW.saved,'$.summary.items') item
  WHERE item.value GLOB 'Email recipient: *)' OR item.value GLOB 'Left out. *)'
 ) named
 CROSS JOIN contacts ct ON ct.id=named.contact_id
 LEFT JOIN mailbox_contact_aliases alias ON alias.project_id=ct.project_id AND alias.contact_id=ct.id
 LEFT JOIN contacts canonical ON canonical.id=alias.canonical_id AND canonical.project_id=alias.project_id
 WHERE json_extract(ct.metadata_json,'$.is_erasing')=1 OR json_extract(canonical.metadata_json,'$.is_erasing')=1
 OR EXISTS(SELECT 1 FROM contact_erasures erased WHERE erased.project_id=ct.project_id AND erased.contact_id IN (ct.id,canonical.id))
)
BEGIN
 SELECT RAISE(ABORT,'subject_erased');
END;
