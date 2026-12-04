-- Retire prerelease reply approvals that lack a complete native audience.
-- An address in an old summary cannot identify its original holder after reassignment.
WITH reply_approvals AS (
 SELECT a.id,a.saved,c.project_id,
  (SELECT json_extract(value,'$.facts.measure') FROM json_each(a.saved,'$.classes') WHERE json_extract(value,'$.class')='external') AS audience_size
 FROM agent_door_approvals a LEFT JOIN conversations c ON c.id=json_extract(a.saved,'$.args.id')
 WHERE json_extract(a.saved,'$.tool')='happytohelp.conversations.reply' AND json_extract(a.saved,'$.tombstone') IS NULL
), audience AS (
 SELECT a.id,ct.id AS contact_id,
  (coalesce(json_extract(ct.metadata_json,'$.is_erasing'),0)=1 OR coalesce(json_extract(ct.metadata_json,'$.is_erased'),0)=1
   OR EXISTS(SELECT 1 FROM contact_erasures erased WHERE erased.project_id=ct.project_id AND erased.contact_id=ct.id)) AS erased
 FROM reply_approvals a JOIN json_each(a.saved,'$.summary.items') item JOIN contacts ct ON ct.project_id=a.project_id
 WHERE (item.value GLOB 'Email recipient: *' OR item.value GLOB 'Widget chat: *' OR item.value GLOB 'Customer portal: *')
 -- The reply text sits immediately before the attachments, when present.
 AND NOT (item.key=json_array_length(a.saved,'$.summary.items')-coalesce(json_array_length(a.saved,'$.args.media_ids'),0)-1
  AND item.value IS json_extract(a.saved,'$.args.content'))
 AND substr(item.value,-length(ct.id)-2)='('||ct.id||')'
)
UPDATE agent_door_approvals
SET state='refused',approvals='[]',result=json_object('outcome','refused','code','subject_erased','decision',NULL),version=version+1,
 saved=json_object('tool',json_extract(saved,'$.tool'),'expires_at',json_extract(saved,'$.expires_at'),
  'tombstone',json_object('erasure_id',lower(hex(randomblob(16))),'at',strftime('%Y-%m-%dT%H:%M:%fZ','now')))
WHERE id IN (SELECT a.id FROM reply_approvals a WHERE coalesce(a.audience_size,-1)<>(SELECT count(DISTINCT contact_id) FROM audience WHERE id=a.id)
 OR EXISTS(SELECT 1 FROM audience WHERE id=a.id AND erased));

-- Existing approval events no longer have an approver principal to resolve.
UPDATE agent_door_events AS e
SET uri='',event=json_object('id',e.id,'at',json_extract(e.event,'$.at'),'tombstone',json_extract(a.saved,'$.tombstone'))
FROM agent_door_approvals a
WHERE json_extract(a.saved,'$.tool')='happytohelp.conversations.reply' AND json_extract(a.saved,'$.tombstone') IS NOT NULL
 AND substr(e.uri,-length('/agents/approvals/'||a.id))='/agents/approvals/'||a.id;
