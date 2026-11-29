-- The ascending index supplies the same leading sort key in reverse.
-- SQLite sorts the entries sharing that key by the remaining ORDER BY terms.
DROP INDEX inbox_entries_by_id_desc;
DROP INDEX inbox_entries_by_status_id_desc;
DROP INDEX inbox_entries_by_status_category_desc;
DROP INDEX inbox_entries_by_priority_desc;
DROP INDEX inbox_entries_by_assigned_to_desc;
DROP INDEX inbox_entries_by_subject_desc;
DROP INDEX inbox_entries_by_channel_desc;
DROP INDEX inbox_entries_by_brand_id_desc;
DROP INDEX inbox_entries_by_group_id_desc;
DROP INDEX inbox_entries_by_requester_id_desc;
DROP INDEX inbox_entries_by_submitter_id_desc;
DROP INDEX inbox_entries_by_submitter_type_desc;
DROP INDEX inbox_entries_by_created_at_desc;
DROP INDEX inbox_entries_by_updated_at_desc;
DROP INDEX inbox_entries_by_ticket_version_desc;
DROP INDEX inbox_entries_by_tags_desc;
DROP INDEX inbox_facets_by_updated_at_desc;
DROP INDEX inbox_facets_by_created_at_desc;
DROP INDEX inbox_facets_by_priority_desc;
DROP INDEX inbox_entries_group_by_updated_at_desc;
DROP INDEX inbox_facets_group_by_updated_at_desc;
DROP INDEX inbox_entries_group_by_created_at_desc;
DROP INDEX inbox_facets_group_by_created_at_desc;
DROP INDEX inbox_entries_group_by_priority_desc;
DROP INDEX inbox_facets_group_by_priority_desc;
DROP INDEX inbox_entries_status_by_updated_at_desc;
DROP INDEX inbox_facets_status_by_updated_at_desc;
DROP INDEX inbox_entries_status_by_created_at_desc;
DROP INDEX inbox_facets_status_by_created_at_desc;
DROP INDEX inbox_entries_status_by_priority_desc;
DROP INDEX inbox_facets_status_by_priority_desc;

-- The less selective sorts use the existing candidate index and SQL ordering.
-- The default inbox path keeps its order, status, group, assignee and flag indexes.
DROP INDEX inbox_entries_by_ticket_version_asc;
DROP INDEX inbox_entries_by_submitter_type_asc;
DROP INDEX inbox_entries_by_submitter_id_asc;
DROP INDEX inbox_entries_by_requester_id_asc;
DROP INDEX inbox_entries_by_brand_id_asc;
DROP INDEX inbox_entries_by_channel_asc;
DROP INDEX inbox_entries_by_tags_asc;
DROP INDEX inbox_entries_by_group_id_asc;
DROP INDEX inbox_entries_by_assigned_to_asc;
DROP INDEX inbox_unread_counts;
DROP INDEX inbox_entries_group_by_updated_at_asc;
DROP INDEX inbox_entries_group_by_created_at_asc;
DROP INDEX inbox_entries_group_by_priority_asc;
DROP INDEX inbox_entries_status_by_priority_asc;
