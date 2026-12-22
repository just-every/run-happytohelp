-- Tickets still open in the desk they came from. The waiting queue asks these
-- beside the unfinished tickets here, so a customer who wrote there on a ticket
-- finished here is listed without reading every finished ticket.
CREATE INDEX move_in_open_desk ON move_in_conversations(project_id,conversation_id) WHERE source_state IN ('new','open','active');
