# HappyToHelp 0.4.88

A search with `happytohelp.articles.list` could exceed the database statement limit and return HTTP 503. HappyToHelp now reads permitted article summaries in one query per pass and rechecks access and revisions before returning results. The search still considers the first 100 matches in article ID order.

### Upgrading from 0.4.87

Back up the installation and record the serving Worker version and bindings. Deploy through the existing update path with the same D1, R2 and private settings. This update requires no migration.

### Returning to 0.4.87

Restore the recorded 0.4.87 Worker and its bindings on the same D1 and R2.
