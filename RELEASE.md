# HappyToHelp 0.4.97

A manager can now read how many conversations reopened in a window, and how complete that answer is. The report read (happytohelp.reports.read for an agent, and the dashboard's Reports read) returns conversationEvents for the chosen calendar window: the window in UTC, the time it was read up to, the reopenings that happened in it and the number of conversations they touched, older conversations included, and a coverage state. A window with complete history and no reopenings reads complete with zero. A window that is still open, or that includes imported or incomplete history, reads partial and counts only what was observed. A read that fails reads read_failed with no figures, and a caller without report access gets no figures at all. Correct resolutions read no_source with no count: HappyToHelp has no source of correctness verdicts, so it does not infer one from a closed ticket, silence, a rating or the absence of a reopening. The read writes nothing.

### Upgrading from 0.4.96

Pause writers, scheduled jobs and delivery. Confirm that in-flight work has finished before backing up. Record the serving Worker, bindings and migration history. Save a consistent copy of D1, R2, Durable Object state and private settings. If you cannot confirm a complete backup and drain, stop here. Use the existing update path with the same bindings. No migration is required. After the update, the report read also returns conversation events with their coverage; nothing is written by it.

### Returning to 0.4.96

Pause and drain again. Preserve the complete current installation and its data. Restore the recorded 0.4.96 Worker only with its matching earlier backup in isolation, with delivery off. Keep the newer pair intact for a forward return. 0.4.96 returns no conversation events, so a manager reading them gets no figure until the forward return.
