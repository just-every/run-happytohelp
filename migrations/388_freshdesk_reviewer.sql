-- No choice on an existing connection. The choice goes with the desk on disconnect.
ALTER TABLE outside_desks ADD COLUMN reviewer_json TEXT;
