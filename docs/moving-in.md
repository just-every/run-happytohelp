# Move in your support history

There are two ways to begin with a help desk you already have:

1. **Keep it.** To stay with Zendesk or Freshdesk, start with
   [Keep your help desk](keep-your-desk.md). You can ask your agent for a draft
   without connecting. Share only what it may see, check the reply and send it
   yourself in your desk.
2. **Move in.** To bring history here from Zendesk, you can
   [upload an export without connecting](#upload-zendesk-files). For a live
   connection, [ask Zendesk first](#connect-zendesk-and-pull-everything).
   For other desks, choose your format below.

Open **Settings → Move in existing support history**, or use the optional **Move in** link on the Setup page. A workspace owner or admin can use this page. The company’s Business agent can also move Zendesk, Help Scout, Intercom or Freshdesk history through its own installation credential. Original files, plans and reports are private to the installation.

Choose the format, follow the steps the page shows for it, upload the file, and wait for **Ready for review**. The review appears on the page straight away: how many records will be imported, which records **need fixing** first (with the file, line and reason), and what is **imported with notes**, such as fields that stay in your original file. **Approve and import** appears only when the file has something to import. Processing continues in bounded background batches. The report links to imported conversations, contacts, saved replies and articles. If processing stops, resolve the reported issue and choose **Resume import**; committed progress is retained. Under **Your imports**, look for `<file> — Importing` and then `<file> — Complete`. A later review of the same Zendesk upload adds its number, for example `(review 2)`. Complete describes the approved work, including any omissions. The reviewer must still have a current owner/admin session and membership when a batch executes.

An import sends no invitations, mail, widget messages or notifications. It runs no AI and grants no automation consent. Source staff keep their authorship. Supported Zendesk staff with proven active access can also become workspace members. Staff access requires the importer’s native teammate-management permission, and importing an administrator requires owner authority. For a Business agent, those permissions belong to its sponsor. Held staff get no account or access, and existing accounts and permissions are preserved. The move creates no sign-in session. Conversations solved or closed in the source land **closed**; their closing time is the source's own when the export records one, otherwise the source's last update, and the review says which. Assignment is not activated. Imported messages are history, so they never count as unread. Imported history is excluded from Reports.

## Move from an older HappyToHelp workspace

The owner of this installation can choose **Legacy HappyToHelp** in **Move in**.
Upload the export folder, check that the review names the workspace you meant to
bring over, then approve the import. You may be asked to sign in again. The
history opens in a separate workspace. A company connected to its Business can
leave the review, approval and start of a staged export to its own agent, under
the access it already gave that agent.

Conversations, customer details, supported attachments, help articles and saved
replies can come across. Old staff names stay with their replies. If no author
was recorded, the reply says **Unknown source author**. An answer read from a
[mailbox still in use](#work-beside-a-mailbox-that-is-still-in-use) has the name in its From line. An old assignee can be
matched to a current teammate with the same email address. Check that the match
is right, and invite any other people who need access.

Old passwords, account access and customer verification stay behind. Email and
AI start off, and old automatic work stays paused. Choose a website address
if the old workspace did not have one. Set up sending and choose an AI model
when you are ready to use those features.

Check the import report for anything left behind. Open a few conversations,
attachments and articles and compare them with the originals. In particular,
make sure you can open the files you expected, and that files from private
notes are still private. Keep your original export until you finish checking.

## Move while your old service still runs

Most teams use both for some days. This order keeps a customer from being missed
or told twice, whichever service you come from. It is the same whether you or
your agent makes the move.

1. Import the history first. Mark people who asked never to be written to after
   that: a mark creates the customer, and an import refuses the history of a
   customer who is already here while nothing proves that the address is theirs.
   A Business agent brings these wishes with `happytohelp.opt_outs.bring`.
2. Add HappyToHelp to your mail forwarding beside the old service. Send a test to
   your public address and check that it arrives here. From now on a mail reaches
   both services. When a later file of your agent brings the same message for the
   same conversation, it is left out as `mail_already_here`. A new conversation that
   such a mail began in both services stands here twice: the review names the first
   one as `same_mail_here:<conversation ID>`. Merge the two before you answer.
3. Keep one automatic receipt. Hold the automatic notices here until the old
   service's receipt is off. Then restore them, and test with one new mail. Test
   again a few days later.
4. Switch the chat on your website. A customer sees only what was written in the
   chat that is shown.
5. Keep reading the old service. An answer to a mail it sent goes there, also
   after the switch.

## Move back to your old service

You can go back. The old service keeps what it held, but it lacks everything
written here since the move, and HappyToHelp writes nothing into it. You or your
agent carries that over.

These steps are the same for every service. For Zendesk,
[Go back to Zendesk](#go-back-to-zendesk) says what to do in each of them.

1. **Prepare the old service.** Set the people there who must never be written to. A
   Business agent lists them with `happytohelp.opt_outs.changes`. Switch off its
   automatic mails, and note which: the receipt, the notices about a new or solved
   ticket, and reminder and closing rules. A ticket created through a service's API can
   mail the customer.
2. **Stop answering here** at an hour the team has agreed.
3. **See that no answer waits any more, or know which.** Cancel replies that are
   scheduled for later, and withdraw those that wait for the owner's yes. An answer that
   the mail service refused for now is tried again for up to 23 hours, and there is no
   way to stop it by hand. The Business agent's export counts such answers as
   `waiting_mail`, says until when they are tried, and marks each with `mail`. If you can,
   wait until none is left. Otherwise keep the list, and do not write the same to those
   customers from the old service before you have seen here whether the answer left.
   Release or drop held mail too: what is held is in no conversation yet.
4. **Carry over what exists only here.** **Reports → Export workspace conversations
   (JSON)** covers all dates. The workspace owner can export every conversation.
   A role limited to selected tickets exports only permitted conversations. Check
   `scope` in the JSON and ask the owner to verify coverage before you move.
   The download includes messages, private notes and attachment names. **Save
   the files separately** from each conversation page. For a Business agent
   with the required access, use `happytohelp.conversations.export` or the script under
   [Take conversations out](AGENT-DOOR.md#take-conversations-out). Write what was said
   here on an old ticket into that ticket as private notes, and a conversation that began
   here into a new ticket, with its `mark` in the external ID. Write an answer that has
   not left as a private note that says so. If the old service refuses old dates, put the
   real date in the text. Keep a list of what you copied. When an answer from the old
   service is lost, read the old ticket before you send the same thing again.
5. **Point everything back:** the support address, the website form and the website's
   chat. Take HappyToHelp out of your mail forwarding, and note the time. Test with your
   own mail until it arrives in the old service.
6. **Change over the automatic mails.** Hold the notices here and set AI replies to off.
   A Business agent uses [the notice holds](AGENT-DOOR.md#control-automatic-customer-notices).
   Note what was set before. Carry over once more what came in while you copied. Then
   switch the old service's own mails on again. From now on nobody answers here.
7. **Look here every working day for some weeks,** in the list and in held mail. A
   customer's answer to a mail sent from here goes to that mail's own reply address and
   arrives here without your forwarding. In a trial of one week, 6 of 15 customer mails did.
   An agent asks in one call, with the time noted in step 5:
   `{"since":"2026-04-02T09:00:00Z","customer_wrote":true}` for
   `happytohelp.conversations.export`. Empty `conversations` and no `held_mail` mean that
   nobody wrote here.
8. **Carry over by hand** what you promised customers, and tags, articles and saved
   replies that you changed here. Cancel HappyToHelp only when nobody has written here for
   two weeks. The owner does that, and keeps what was exported.

If you move here again later, new conversations come in, and so does what was added to
those imported before. Copies of conversations that began here are recognised when they
come from Zendesk: see [Move here again after going back](#move-here-again-after-going-back),
which also says when a customer who first wrote here is refused. From another service
leave such copies out of the file, because each would come in as a second conversation.

## Files and limits

Hosted imports need the Workers Paid plan. A review of a large file can use about a minute of processor time, and the free plan ends a run after 10 milliseconds. Local trials use the local runtime. The importer enforces at most 1,000 statements per invocation, 100 bound values and 100 KB SQL per statement, and 2 MB values/parameter payloads. See the [D1 platform limits](https://developers.cloudflare.com/d1/platform/limits/); D1 also bounds query/batch duration at 30 seconds.

Uploads are limited to 2 MiB, with at most 2 MiB of expanded source bytes, 64 ZIP entries, 5,000 source and derived-tag records and 960 KiB per record, the same record bound a Zendesk pull reads. Zendesk Admin Center delivers ZIP archives directly. Help Scout supplies JSON API responses that can also be uploaded as a ZIP. Split larger exports into smaller complete batches, each including the contacts needed by its conversations. Keep the source files until you have checked the report.

Planning reads only candidate native identities and complete related target bundles. A persisted email index preserves Unicode comparisons and reconciles at most 100 changed native contacts per background turn; unrelated workspace history is not accumulated in memory. A native target larger than 512 KiB, or combined native candidates larger than 8 MiB, is reported as a review-size conflict before its content is loaded. Parsing indexes structural source offsets and physical lines once per file, then stages at most 100 records per batch from those saved positions. Archive extraction stages at most 20 entries per batch.

One immutable review covers the whole import. A review can contain up to 500 child plans. Each child holds up to 100 source records and 4 MiB of serialized plan data. The planner groups records within a 512 KiB estimate of their decision material. A larger record gets its own plan and must fit the 4 MiB review budget. Any record needing more than 750 native SQL writes is rejected during review with its source location.

Apply commits up to twenty source records per transaction. Undo reverses up to twenty target bundles per batch. The whole invocation also has a D1 statement cap. Durable child journals apply in dependency order and undo in reverse order while the report shows global progress.

Original uploads and extracted source bytes are retained in private object storage. The global review binds the exact original upload and parsed files by private object key, size and digest; every apply/undo invocation verifies those bytes again. Each smaller Base journal retains its reviewed decisions, source digests and provenance, and explicitly marks original bytes unavailable within that child journal. Exact bytes live in the private group custody, not duplicated in every child journal. Erasure fences the entire group before removing all child journals and source objects.

Unsupported records and fields are reported rather than turned into guessed data. Attachment metadata stays in the original unless explicitly supplied Freshdesk or offline Zendesk bytes pass the checks below. Intercom and Help Scout do not yet attach bytes to native messages. Automation, assignment rules, external actions, company and segment rules, and unsupported conversation parts are not activated. Inspect the report's source filename, physical line and JSON pointer to locate a problem. Invalid JSON, duplicate JSON members (including equivalent escaped names), invalid UTF-8, excessive nesting, oversized records, excess source positions and exhausted identity work budgets refuse the entire upload before private R2 and D1 custody or native effects. The refusal gives the source file, physical line, JSON path and reason. Every ZIP member is checked first, including directories and later extraction batches; no partial upload is retained. An export with no source records is refused after the complete bounded scan. Blank files, supported empty record lists and empty stored or deflated directories can accompany actual records, including records in later archive batches. Directories must first pass header, empty-body and checksum validation. Unsupported record kinds still count as source records and reach the reasoned plan. ZIP32 stored or deflated members and checked 32-bit data descriptors are supported. Standard Info-ZIP timestamp and Unix ownership fields are checked and accepted. Other opaque ZIP metadata, undeclared bytes, encrypted, multidisk or ZIP64 members and unsupported compression are refused. Correct the export and upload again. Valid JSON with unsupported kinds or mapping errors still reaches the reasoned plan; those decisions have no fabricated source ID or native effect. Input counts include repeated records and derived tags; per-kind counts describe distinct identified decisions plus invalid positions. The progress total counts only identified source decisions.

## Zendesk

**Moving history?** [Upload Zendesk files](#upload-zendesk-files) without giving
HappyToHelp access to your account. You can skip **Connect** even when the page
says **Waiting for your Zendesk details**. Check the review for missing tickets
and private notes before you switch desks.

**Want to read directly from Zendesk?** [Ask Zendesk first](#connect-zendesk-and-pull-everything)
whether your copy may use a client you create. This applies on your computer and
online, including when an agent follows changes. **Pull everything** reads the
history it can access. Check refusals before relying on it.

### What comes across from Zendesk and what does not

For the steps to get and review an export, see [Upload Zendesk files](#upload-zendesk-files).

Written by Run Edit Run fleet, 2026-11-17. This field ledger describes a wholly invented 200-customer, 300-ticket workspace. **Dropped** means it has no working field here, even when the private original keeps it. Erasure still removes private source custody. Never treat retained JSON as a usable replacement for the old feature.

Zendesk Admin Center offers **JSON, CSV and XML** exports in a ZIP. Its JSON files contain newline-delimited singular records such as `{"ticket":{...}}`; the official guide also documents `{"tickets":[{"ticket":{...}}]}`. Move in accepts those layouts, arrays of singular wrappers, and API JSON collections such as `{"users":[{...}],"next_page":null}`, including pretty-printed files. Existing JSONL/NDJSON keeps working. CSV and XML are not accepted. CSV lacks comments and descriptions and uses the account timezone; do not rename it to JSON.

The API returns tickets without their conversation. Gather every comments page and the referenced users, and use the local packer below to bind comments/audits to their ticket IDs. A bare API ticket with no comments is refused; its description is never substituted for the missing conversation. For tickets over 1 MB, the export can include a separate `MaximumCommentsSizeExceeded` report. It is listed at its source location and does not conflict with the ticket row. Supply complete comments before moving those tickets. Current per-upload and per-record limits still apply; split at whole-ticket boundaries. File import does not retrieve another page or download any URL. API list pagination describes only the supplied page, so gather all pages before moving. Macros, rules, forms, views, SLA policies, identities and Help Center content are separate API objects; the Admin Center JSON export is not a full backup of those features.

Before approving, review these losses:

- **People:** customers keep their name, email, phone, locale and recognized IANA timezone. Suspended and deleted customers arrive blocked. A verified source address can identify the imported contact on a later ordinary portal sign-in when the person proves possession of that same mailbox. Move in sends no challenge or invitation. Alternate identities, custom user fields and notes remain in the original. The review lists source staff roles, states and whether access carries or is held. A standard active agent or admin needs a matching verified email identity, and a group-scoped role needs its explicit group memberships and group visibility. Custom, light, shared and assignment-only roles are held when their permissions cannot be represented. Importing staff does not activate their old per-ticket assignments.
- **Ticket collaboration and outcomes:** Include each referenced group with its original `is_public` value. Only an explicitly public group and its tickets can move. An imported staff member keeps supported group memberships and group-scoped ticket visibility. Private, missing and ambiguous group visibility is reported per record. Connect Zendesk reads group visibility with each incremental ticket page before fetching comments. When a separate satisfaction ratings list is supplied, a unique rating for the same ticket and requester carries its original timestamps. Conflicting feedback stays in the original. The imported-history panel shows the supplied Zendesk satisfaction score and comment. CCs, ticket followers, custom status labels, form/brand links, problem/follow-up and merge relationships stay in the original. Explicit merge comments survive in the two historical tickets.
- **Files and conversation presentation:** local supplied bytes are verified and kept with their message or private note. URL-only files remain missing bytes. Download URLs are removed by packing. Comment metadata, voice recording/call controls and HTML presentation are not recreated; supplied voice/chat transcript text comes across as ordinary historical messages.
- **Configuration:** unsupported field types (partial credit card, lookup and multi-lookup), extra company memberships, group memberships/default routing, view columns/grouping, source access restrictions and unsupported rule/macro semantics do not become working settings. Numeric field strings become numbers only under a numeric definition and within native precision; unsafe values refuse the ticket. Rules arrive as drafts, forms disabled, views personal. SLA policies need an explicitly reviewed calendar and stay inactive when supported.
- **Knowledge and historical reporting:** put category, section, article and article translation API pages in the same ZIP as the account export. Categories and nested sections preserve ancestry, descriptions and positions. An ancestor appears publicly only when it has a published article with a public audience. Restricted content stays out. Published and draft translations follow their parent and locale. Outdated translations arrive in draft. Configure the destination Help Center languages before importing. Category and section translations, article labels, source author attribution and legacy URLs stay in the original. Historical ratings and SLA events remain outside native surveys and Reports.
- **Following a section:** include the Help Center content subscriptions list. A verified, active, unsuspended customer's explicit section subscription for new articles follows that public section in their portal Preferences. They see the latest readable articles and can unfollow. This feed has no email delivery. Article comments, community events, unconfirmed people and subscriptions with unknown scope are reported individually. An absent subscription creates no follow.


The table lists **every field path present in the synthetic source**, including nested fields. `[]` means each array entry. A source-only record does not count as a native import. The real-flow proof is `tests/move-in/zendesk-fidelity.mjs`, through the existing Move in admission journey. Its query receipt checks native IDs, contents, dates, fields, contacts, attachments and exact repeat/undo equality; the private review lists per-record source locations and omissions. Entries marked Dropped are a mapping statement, not a claim of a native feature.

| Zendesk object | Field path | Result | Destination or loss | Evidence |
| --- | --- | --- | --- | --- |
| user | `active` | Changed | False blocks the historical contact and records deleted source state. | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `created_at` | Kept | contacts.name / email / created_at; query: AFTER.json contacts | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `details` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `email` | Kept | contacts.name / email / created_at; query: AFTER.json contacts | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `external_id` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `iana_time_zone` | Kept | Recognized IANA zone in the contact clock. | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `id` | Changed | Stable source identity in move_in_origins and contacts.external_id (import:zendesk:ID) | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `locale` | Kept | Contact profile locale. | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `locale_id` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `name` | Kept | contacts.name / email / created_at; query: AFTER.json contacts | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `notes` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `organization_id` | Changed | contact_companies: default organization only, no portal entitlement | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `phone` | Kept | contacts.metadata_json.phone, the existing contact phone field; AFTER.json contacts | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `role` | Changed | End users become contacts; supported active agents/admins can become members with their source access; other staff stay historical authors | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `shared_phone_number` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `suspended` | Changed | True blocks the historical contact in native access and outbound selection. | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `tags[]` | Kept | contacts.metadata_json.imported_tags | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `time_zone` | Changed | Used when no IANA field is supplied and the zone is recognized. | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `updated_at` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `url` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `user_fields.eligible` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `user_fields.plan` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `user_fields.renewal_date` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `user_fields.seats` | Dropped | Source custody only; no native profile field or permission is set | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| user | `verified` | Changed | Only exact source-confirmed mailbox association and eligible follows. No session is created. | Move in review: user/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `assignee_id` | Changed | Source ownership is kept for review. An assignee binds on a unique existing-member email match. Group visibility stays scoped to supported public groups. | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `brand_id` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `collaborator_ids[]` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].attachments[]` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].attachments[].content_type` | Changed | media and move_in_attachment_bytes when local bytes are supplied and verified; missing bytes are named in review | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].attachments[].content_url` | Dropped | Never fetched by file import; packer removes download links before custody. Supply local bytes, or use connected Fetch files | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].attachments[].deleted` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].attachments[].file_name` | Changed | media and move_in_attachment_bytes when local bytes are supplied and verified; missing bytes are named in review | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].attachments[].id` | Changed | media and move_in_attachment_bytes when local bytes are supplied and verified; missing bytes are named in review | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].attachments[].inline` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].attachments[].size` | Changed | media and move_in_attachment_bytes when local bytes are supplied and verified; missing bytes are named in review | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].attachments[].thumbnails[]` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].author_id` | Changed | move_in_message_sources.author_json / move_in_notes.author_json; system -1 retained; no staff login | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].body` | Changed | plain_body takes precedence; body is the fallback. A comment with neither says `(No words in this message.)` and names its files | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].created_at` | Changed | messages / move_in_notes.created_at in milliseconds, source spelling retained | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].html_body` | Changed | HTML presentation stays source-only when plain_body/body is present | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].id` | Changed | Stable message/note ID and move_in_message_sources.source_id | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].metadata.custom` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].metadata.system.ip_address` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].plain_body` | Changed | messages.content / move_in_notes.content, Unicode and line breaks retained | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].public` | Changed | Public comments become messages; false becomes move_in_notes | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].type` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `comments[].via.channel` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `created_at` | Kept | conversations: same instants and priority; AFTER.json native tickets | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `custom_fields[].id` | Changed | ticket_field_values by definition: nine supported types. Numeric strings become native numbers; exact spelling stays in original. partialcreditcard/lookup/multi_lookup values stay source-only | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `custom_fields[].value` | Changed | ticket_field_values by definition: nine supported types. Numeric strings become native numbers; exact spelling stays in original. partialcreditcard/lookup/multi_lookup values stay source-only | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `custom_fields[].value[]` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `custom_status_id` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `description` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `email_cc_ids[]` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `external_id` | Changed | `happytohelp:<conversation ID>` naming a conversation of this workspace marks a copy of it: the copy is left out and listed, and its new messages join that conversation ([moving here again](#move-here-again-after-going-back)). Any other value stays in source custody only and the ticket is an ordinary one | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `follower_ids[]` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `followup_ids[]` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `group_id` | Changed | A supported group with carried memberships is linked to its imported conversations. Other source routing stays in the review. | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `id` | Changed | move_in_conversations.source_id; stable native conversation ID | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `organization_id` | Changed | The private ticket history shows the original Zendesk organization ID. Native company access follows the requester’s approved memberships. | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `priority` | Kept | conversations: same instants and priority; AFTER.json native tickets | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `problem_id` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `recipient` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `requester_id` | Changed | conversations.contact_id through the source user; AFTER.json native tickets | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `satisfaction_rating.comment` | Kept | Private imported ticket history. Native surveys and Reports exclude imported ratings. | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `satisfaction_rating.id` | Kept | Private imported ticket history. Native surveys and Reports exclude imported ratings. | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `satisfaction_rating.score` | Kept | Private imported ticket history. Native surveys and Reports exclude imported ratings. | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `status` | Changed | Native status category; hold is named on_hold; six source categories remain distinct | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `subject` | Kept | conversations.subject and move_in_conversations.subject; AFTER.json native tickets | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `submitter_id` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `tags[]` | Changed | workspace_tags and conversation_tags; normalized tag names | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `ticket_form_id` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `type` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `updated_at` | Kept | conversations: same instants and priority; AFTER.json native tickets | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `via.channel` | Changed | move_in_conversations.source_channel | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `via.source.from.address` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `via.source.rel` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| ticket | `via.source.to.address` | Dropped | Source custody only; not used for native ticket behavior | Move in review: ticket/source ID, source location and omissions; native query receipt where a target exists |
| organization | `created_at` | Kept | companies; AFTER.json company/membership queries | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `details` | Dropped | Source custody only; not a native company property | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `domain_names[]` | Kept | company_domains, for review only; never verifies customers | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `external_id` | Dropped | Source custody only; not a native company property | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `group_id` | Dropped | Source custody only; not a native company property | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `id` | Changed | Stable company ID and move_in_origins source link | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `name` | Kept | companies; AFTER.json company/membership queries | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `notes` | Dropped | Source custody only; not a native company property | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `organization_fields.renewal` | Dropped | Source custody only; not a native company property | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `organization_fields.service_plan` | Dropped | Source custody only; not a native company property | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `shared_comments` | Changed | Company portal sharing remains off; source access rights are not imported | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `shared_tickets` | Changed | Company portal sharing remains off; source access rights are not imported | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `tags[]` | Dropped | Source custody only; not a native company property | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `ticket_restriction` | Changed | Company portal sharing remains off; source access rights are not imported | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `updated_at` | Kept | companies; AFTER.json company/membership queries | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| organization | `url` | Dropped | Source custody only; not a native company property | Move in review: organization/source ID, source location and omissions; native query receipt where a target exists |
| identity | `created_at` | Dropped | Whole alternate identity stays in private original; never adds an email alias or verification | Move in review: identity/source ID, source location and omissions; native query receipt where a target exists |
| identity | `deliverable_state` | Dropped | Whole alternate identity stays in private original; never adds an email alias or verification | Move in review: identity/source ID, source location and omissions; native query receipt where a target exists |
| identity | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: identity/source ID, source location and omissions; native query receipt where a target exists |
| identity | `primary` | Dropped | Whole alternate identity stays in private original; never adds an email alias or verification | Move in review: identity/source ID, source location and omissions; native query receipt where a target exists |
| identity | `type` | Dropped | Whole alternate identity stays in private original; never adds an email alias or verification | Move in review: identity/source ID, source location and omissions; native query receipt where a target exists |
| identity | `updated_at` | Dropped | Whole alternate identity stays in private original; never adds an email alias or verification | Move in review: identity/source ID, source location and omissions; native query receipt where a target exists |
| identity | `user_id` | Dropped | Whole alternate identity stays in private original; never adds an email alias or verification | Move in review: identity/source ID, source location and omissions; native query receipt where a target exists |
| identity | `value` | Dropped | Whole alternate identity stays in private original; never adds an email alias or verification | Move in review: identity/source ID, source location and omissions; native query receipt where a target exists |
| identity | `verification_method` | Dropped | Whole alternate identity stays in private original; never adds an email alias or verification | Move in review: identity/source ID, source location and omissions; native query receipt where a target exists |
| identity | `verified` | Dropped | Whole alternate identity stays in private original; never adds an email alias or verification | Move in review: identity/source ID, source location and omissions; native query receipt where a target exists |
| organization_membership | `created_at` | Dropped | Whole membership object stays in private original; only user.organization_id supplies one default company link | Move in review: organization_membership/source ID, source location and omissions; native query receipt where a target exists |
| organization_membership | `default` | Dropped | Whole membership object stays in private original; only user.organization_id supplies one default company link | Move in review: organization_membership/source ID, source location and omissions; native query receipt where a target exists |
| organization_membership | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: organization_membership/source ID, source location and omissions; native query receipt where a target exists |
| organization_membership | `organization_id` | Dropped | Whole membership object stays in private original; only user.organization_id supplies one default company link | Move in review: organization_membership/source ID, source location and omissions; native query receipt where a target exists |
| organization_membership | `organization_name` | Dropped | Whole membership object stays in private original; only user.organization_id supplies one default company link | Move in review: organization_membership/source ID, source location and omissions; native query receipt where a target exists |
| organization_membership | `updated_at` | Dropped | Whole membership object stays in private original; only user.organization_id supplies one default company link | Move in review: organization_membership/source ID, source location and omissions; native query receipt where a target exists |
| organization_membership | `user_id` | Dropped | Whole membership object stays in private original; only user.organization_id supplies one default company link | Move in review: organization_membership/source ID, source location and omissions; native query receipt where a target exists |
| organization_membership | `view_tickets` | Dropped | Whole membership object stays in private original; only user.organization_id supplies one default company link | Move in review: organization_membership/source ID, source location and omissions; native query receipt where a target exists |
| group | `created_at` | Dropped | Source custody only; no membership/default/access behavior | Move in review: group/source ID, source location and omissions; native query receipt where a target exists |
| group | `default` | Dropped | Source custody only; no membership/default/access behavior | Move in review: group/source ID, source location and omissions; native query receipt where a target exists |
| group | `deleted` | Changed | Deleted groups are refused | Move in review: group/source ID, source location and omissions; native query receipt where a target exists |
| group | `description` | Dropped | Source custody only; no membership/default/access behavior | Move in review: group/source ID, source location and omissions; native query receipt where a target exists |
| group | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: group/source ID, source location and omissions; native query receipt where a target exists |
| group | `is_public` | Changed | Only explicitly public groups and their tickets are eligible | Move in review: group/source ID, source location and omissions; native query receipt where a target exists |
| group | `name` | Kept | ticket_groups; no memberships, default routing or access created | Move in review: group/source ID, source location and omissions; native query receipt where a target exists |
| group | `updated_at` | Kept | ticket_groups; no memberships, default routing or access created | Move in review: group/source ID, source location and omissions; native query receipt where a target exists |
| group_membership | `created_at` | Dropped | Edge timestamps and default routing stay in the original | Move in review: group_membership/source ID, source location and omissions; native query receipt where a target exists |
| group_membership | `default` | Dropped | Edge timestamps and default routing stay in the original | Move in review: group_membership/source ID, source location and omissions; native query receipt where a target exists |
| group_membership | `group_id` | Changed | A verified eligible member joins the matching public group | Move in review: group_membership/source ID, source location and omissions; native query receipt where a target exists |
| group_membership | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: group_membership/source ID, source location and omissions; native query receipt where a target exists |
| group_membership | `updated_at` | Dropped | Edge timestamps and default routing stay in the original | Move in review: group_membership/source ID, source location and omissions; native query receipt where a target exists |
| group_membership | `user_id` | Changed | A verified eligible member joins the matching public group | Move in review: group_membership/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `active` | Changed | Inactive or noneditable definitions are refused | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `agent_can_edit` | Changed | Inactive or noneditable definitions are refused | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `created_at` | Dropped | Source custody only; native field presentation, defaults and tag side effects require review | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `custom_field_options[].default` | Dropped | Source custody only; native field presentation, defaults and tag side effects require review | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `custom_field_options[].id` | Dropped | Source custody only; native field presentation, defaults and tag side effects require review | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `custom_field_options[].name` | Changed | request_forms.config_json: translated choice labels keyed by the source option value, when used in a supported form | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `custom_field_options[].raw_name` | Dropped | Source custody only; native field presentation, defaults and tag side effects require review | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `custom_field_options[].value` | Changed | Native options use source machine values | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `default_value` | Dropped | Source custody only; native field presentation, defaults and tag side effects require review | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `description` | Changed | request_forms.config_json: translated field description when this supported field is included in a form | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `editable_in_portal` | Changed | Checked before adding this field to a form; source portal rights are never activated automatically | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `position` | Dropped | Source custody only; native field presentation, defaults and tag side effects require review | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `regexp_for_validation` | Changed | Native validation pattern if it fits the native safe subset; otherwise refused | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `relationship_target_type` | Dropped | Source custody only; native field presentation, defaults and tag side effects require review | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `required` | Changed | Native solve requirement left off, explicit review required | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `required_in_portal` | Changed | request_forms.config_json.fields: required flag for this field on an imported form; native solve requirement is separate | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `title` | Kept | ticket_fields.name / updated_at for supported definitions | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `title_in_portal` | Changed | request_forms.config_json: translated field label when this supported field is included in a form; form stays disabled | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `type` | Changed | text/textarea → text; integer → number; decimal/date/checkbox → same; tagger → dropdown; multiselect → multiselect; regexp → regex. partialcreditcard/lookup/multi_lookup are refused | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `updated_at` | Kept | ticket_fields.name / updated_at for supported definitions | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_field | `visible_in_portal` | Changed | Checked before adding this field to a form; an incompatible field refuses the form, and the imported form stays disabled | Move in review: ticket_field/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `active` | Changed | Only unrestricted, unconditional forms map; disabled and not made default. Review portal use before enabling | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `agent_conditions[]` | Changed | Only unrestricted, unconditional forms map; disabled and not made default. Review portal use before enabling | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `created_at` | Dropped | Source custody only; form presentation and rules require review | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `default` | Changed | Only unrestricted, unconditional forms map; disabled and not made default. Review portal use before enabling | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `display_name` | Changed | request_forms.config_json title and supported field references; disabled on arrival | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `end_user_conditions[]` | Changed | Only unrestricted, unconditional forms map; disabled and not made default. Review portal use before enabling | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `end_user_visible` | Changed | Only unrestricted, unconditional forms map; disabled and not made default. Review portal use before enabling | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `in_all_brands` | Changed | Only unrestricted, unconditional forms map; disabled and not made default. Review portal use before enabling | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `name` | Changed | request_forms.config_json title and supported field references; disabled on arrival | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `restricted_brand_ids[]` | Changed | Only unrestricted, unconditional forms map; disabled and not made default. Review portal use before enabling | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `ticket_field_ids[]` | Changed | request_forms.config_json title and supported field references; disabled on arrival | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| ticket_form | `updated_at` | Changed | request_forms.config_json title and supported field references; disabled on arrival | Move in review: ticket_form/source ID, source location and omissions; native query receipt where a target exists |
| macro | `actions[].field` | Changed | One reply/note and supported native macro actions; unsupported actions refuse. Public/private mode retained; placeholders only within supported subset | Move in review: macro/source ID, source location and omissions; native query receipt where a target exists |
| macro | `actions[].value` | Changed | One reply/note and supported native macro actions; unsupported actions refuse. Public/private mode retained; placeholders only within supported subset | Move in review: macro/source ID, source location and omissions; native query receipt where a target exists |
| macro | `active` | Changed | False archives the saved reply. | Move in review: macro/source ID, source location and omissions; native query receipt where a target exists |
| macro | `created_at` | Changed | macros and version 1; native creator is the reviewing owner | Move in review: macro/source ID, source location and omissions; native query receipt where a target exists |
| macro | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: macro/source ID, source location and omissions; native query receipt where a target exists |
| macro | `restriction` | Changed | Restricted macros are refused | Move in review: macro/source ID, source location and omissions; native query receipt where a target exists |
| macro | `title` | Changed | macros and version 1; native creator is the reviewing owner | Move in review: macro/source ID, source location and omissions; native query receipt where a target exists |
| macro | `updated_at` | Changed | macros and version 1; native creator is the reviewing owner | Move in review: macro/source ID, source location and omissions; native query receipt where a target exists |
| view | `active` | Dropped | Source custody only; native view columns/grouping and activation differ | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `conditions.all[].field` | Changed | ticket_views: supported filters/sort, owned by reviewer, personal until reviewed | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `conditions.all[].operator` | Changed | ticket_views: supported filters/sort, owned by reviewer, personal until reviewed | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `conditions.all[].value` | Changed | ticket_views: supported filters/sort, owned by reviewer, personal until reviewed | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `conditions.any[]` | Changed | ticket_views: supported filters/sort, owned by reviewer, personal until reviewed | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `created_at` | Changed | ticket_views: supported filters/sort, owned by reviewer, personal until reviewed | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `execution.columns[].id` | Dropped | Source custody only; native view columns/grouping and activation differ | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `execution.columns[].title` | Dropped | Source custody only; native view columns/grouping and activation differ | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `execution.group_by` | Dropped | Source custody only; native view columns/grouping and activation differ | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `execution.group_order` | Dropped | Source custody only; native view columns/grouping and activation differ | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `execution.sort_by` | Changed | ticket_views: supported filters/sort, owned by reviewer, personal until reviewed | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `execution.sort_order` | Changed | ticket_views: supported filters/sort, owned by reviewer, personal until reviewed | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `restriction` | Changed | Restricted views refuse; no source access list is transferred | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `title` | Changed | ticket_views: supported filters/sort, owned by reviewer, personal until reviewed | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| view | `updated_at` | Changed | ticket_views: supported filters/sort, owned by reviewer, personal until reviewed | Move in review: view/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `actions[].field` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `actions[].value` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `active` | Changed | Always draft; native preview/publication required | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `conditions.all[].field` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `conditions.all[].operator` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `conditions.all[].value` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `conditions.any[]` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `created_at` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `position` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `title` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| trigger | `updated_at` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: trigger/source ID, source location and omissions; native query receipt where a target exists |
| automation | `actions[].field` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `actions[].value` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `active` | Changed | Always draft; native preview/publication required | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `conditions.all[].field` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `conditions.all[].operator` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `conditions.all[].value` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `conditions.any[]` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `created_at` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `position` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `title` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| automation | `updated_at` | Changed | workflow_rules draft_json and rule metadata, supported condition/action subset only; unsupported meaning refuses the rule | Move in review: automation/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `created_at` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `description` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `filter.all[].field` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `filter.all[].operator` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `filter.all[].value` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `filter.any[]` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `policy_metrics[].business_hours` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `policy_metrics[].metric` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `policy_metrics[].priority` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `policy_metrics[].target` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `position` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `title` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| sla_policy | `updated_at` | Not imported | This fixture policy refuses: no explicit reviewed calendar association. No SLA policy, clock or compliance result is created | Move in review: sla_policy/source ID, source location and omissions; native query receipt where a target exists |
| article | `author_id` | Dropped | Available in the private original. This field has no native article mapping. | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `body` | Changed | knowledge_articles title / Markdown content / status / updated_at. Public published stays published; draft stays draft; restricted audience is held back whole | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `comments_disabled` | Dropped | Available in the private original. This field has no native article mapping. | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `created_at` | Dropped | Available in the private original. This field has no native article mapping. | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `draft` | Changed | knowledge_articles title / Markdown content / status / updated_at. Public published stays published; draft stays draft; restricted audience is held back whole | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `label_names[]` | Dropped | Available in the private original. This field has no native article mapping. | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `locale` | Changed | Used as the base translation language when source_locale is absent. Configure the destination’s default reading language to match the source. | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `position` | Kept | Native article position. | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `promoted` | Dropped | Available in the private original. This field has no native article mapping. | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `section_id` | Changed | Linked native section when complete category and section ancestry is supplied. | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `source_locale` | Changed | Identifies the base translation. Destination Help Center languages are configured separately. | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `title` | Changed | knowledge_articles title / Markdown content / status / updated_at. Public published stays published; draft stays draft; restricted audience is held back whole | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `updated_at` | Changed | knowledge_articles title / Markdown content / status / updated_at. Public published stays published; draft stays draft; restricted audience is held back whole | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `user_segment_id` | Changed | knowledge_articles title / Markdown content / status / updated_at. Public published stays published; draft stays draft; restricted audience is held back whole | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| article | `user_segment_ids[]` | Changed | knowledge_articles title / Markdown content / status / updated_at. Public published stays published; draft stays draft; restricted audience is held back whole | Move in review: article/source ID, source location and omissions; native query receipt where a target exists |
| section | `category_id` | Changed | Native category root. | Move in review: section/source ID, source location and omissions; native query receipt where a target exists |
| section | `created_at` | Dropped | Available in the private original. Native categories store a single name and summary and have no source timestamp or language field. | Move in review: section/source ID, source location and omissions; native query receipt where a target exists |
| section | `description` | Kept | Category summary. | Move in review: section/source ID, source location and omissions; native query receipt where a target exists |
| section | `id` | Changed | Namespaced native category ID. | Move in review: section/source ID, source location and omissions; native query receipt where a target exists |
| section | `locale` | Dropped | Available in the private original. Native categories store a single name and summary and have no source timestamp or language field. | Move in review: section/source ID, source location and omissions; native query receipt where a target exists |
| section | `name` | Kept | Category name. | Move in review: section/source ID, source location and omissions; native query receipt where a target exists |
| section | `parent_section_id` | Changed | Nested native category parent. | Move in review: section/source ID, source location and omissions; native query receipt where a target exists |
| section | `position` | Kept | Native category position. | Move in review: section/source ID, source location and omissions; native query receipt where a target exists |
| section | `source_locale` | Dropped | Available in the private original. Native categories store a single name and summary and have no source timestamp or language field. | Move in review: section/source ID, source location and omissions; native query receipt where a target exists |
| section | `updated_at` | Dropped | Available in the private original. Native categories store a single name and summary and have no source timestamp or language field. | Move in review: section/source ID, source location and omissions; native query receipt where a target exists |
| satisfaction_rating | `assignee_id` | Dropped | Original attribution only. No staff assignment or routing is created. | Move in review: satisfaction_rating/source ID, source location and omissions; native query receipt where a target exists |
| satisfaction_rating | `comment` | Kept | Shown in imported ticket history when the ticket and requester match. | Move in review: satisfaction_rating/source ID, source location and omissions; native query receipt where a target exists |
| satisfaction_rating | `created_at` | Kept | Shown in imported ticket history when the ticket and requester match. | Move in review: satisfaction_rating/source ID, source location and omissions; native query receipt where a target exists |
| satisfaction_rating | `group_id` | Dropped | Original attribution only. No staff assignment or routing is created. | Move in review: satisfaction_rating/source ID, source location and omissions; native query receipt where a target exists |
| satisfaction_rating | `id` | Changed | Matching feedback is linked to its historical ticket. | Move in review: satisfaction_rating/source ID, source location and omissions; native query receipt where a target exists |
| satisfaction_rating | `requester_id` | Changed | Matching feedback is linked to its historical ticket. | Move in review: satisfaction_rating/source ID, source location and omissions; native query receipt where a target exists |
| satisfaction_rating | `score` | Kept | Shown in imported ticket history when the ticket and requester match. | Move in review: satisfaction_rating/source ID, source location and omissions; native query receipt where a target exists |
| satisfaction_rating | `ticket_id` | Changed | Matching feedback is linked to its historical ticket. | Move in review: satisfaction_rating/source ID, source location and omissions; native query receipt where a target exists |
| satisfaction_rating | `updated_at` | Kept | Shown in imported ticket history when the ticket and requester match. | Move in review: satisfaction_rating/source ID, source location and omissions; native query receipt where a target exists |
| audit | `author_id` | Changed | Inert imported history, linked to source ticket/audit; timestamps and author IDs retained | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `created_at` | Changed | Inert imported history, linked to source ticket/audit; timestamps and author IDs retained | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `events[].field_name` | Changed | move_in_origins.source_json.history.events, inspectable imported history; supported status change, no native replay | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `events[].id` | Changed | move_in_origins.source_json.history.events, inspectable imported history; supported status change, no native replay | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `events[].previous_value` | Changed | move_in_origins.source_json.history.events, inspectable imported history; supported status change, no native replay | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `events[].type` | Changed | move_in_origins.source_json.history.events, inspectable imported history; supported status change, no native replay | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `events[].value` | Changed | move_in_origins.source_json.history.events, inspectable imported history; supported status change, no native replay | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `id` | Changed | Source identity and private original; native target exists only if the whole record maps | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `metadata.custom` | Dropped | Source custody only; audit metadata/via are not imported as native history | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `metadata.system.ip_address` | Dropped | Source custody only; audit metadata/via are not imported as native history | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `ticket_id` | Changed | Inert imported history, linked to source ticket/audit; timestamps and author IDs retained | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |
| audit | `via.channel` | Dropped | Source custody only; audit metadata/via are not imported as native history | Move in review: audit/source ID, source location and omissions; native query receipt where a target exists |

Format references: [Zendesk account exports](https://support.zendesk.com/hc/en-us/articles/4408886165402-Exporting-ticket-user-or-organization-data-from-your-account), [Tickets](https://developer.zendesk.com/api-reference/ticketing/tickets/tickets/), [Ticket comments](https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_comments/), [Ticket fields](https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_fields/), [User identities](https://developer.zendesk.com/api-reference/ticketing/users/user_identities/), [Organization memberships](https://developer.zendesk.com/api-reference/ticketing/organizations/organization_memberships/). The evidence report lists all object references consulted.

### Move a whole Zendesk account with the company's agent

This is the full job for an agent told only "we use Zendesk, move us here, and let
nothing go out twice or get lost". It uses the `happytohelp.import` scope, the
`happytohelp.conversations.*` tools and three scripts from this repository. An
import sends nothing to customers and starts no automation.

**1. Ask the owner for the files.** Start with the
[account export](#upload-zendesk-files). For anything extra, ask for files obtained
through API access Zendesk permits for that use. Keep Zendesk credentials with
the owner. Business import permission alone gives no access to Zendesk.

- the ticket, user and organization exports from Admin Center (JSON), unmodified;
- the API list pages for groups, group memberships, staff identities, ticket fields,
  macros, views, triggers and Help Center categories, sections and articles;
- the attachment files, each saved with its attachment ID at the start of its name;
- the suspended tickets list, which Zendesk deletes after 14 days, and the blocklist;
- the habits nobody wrote down: refund days, promises, who may see what.

**2. Split it.** Extract the JSON files into `EXPORT_FOLDER`. From the repository
root, run the local splitter with a fresh output folder. It aims for 256 KiB
per batch and keeps each ticket with its people and supporting records.
Check the [upload limits](#files-and-limits) for each batch.

```sh
node scripts/split-zendesk-export.mjs EXPORT_FOLDER BATCHES
```

If you have separate attachments, add `--files SAVED_FILES` before `EXPORT_FOLDER`.
`BATCHES/report.json` counts what the export held and lists what no file could carry
(`left_out`), open tickets that have a due date (`due`), which the import does not
keep, and later the `changed_since_previous` list.

**3. Review, then apply, one file at a time, in number order.** Point
`H2H_AGENT_ORIGIN` and `H2H_AGENT_TOKEN_FILE` as described below.

```sh
pnpm --silent run move-in --vendor zendesk review BATCHES/01-settings.ndjson
pnpm --silent run move-in --vendor zendesk apply PLAN_ID REVIEW_FINGERPRINT
```

- Read `rejected` first. Repair what can be repaired before applying: use
  `happytohelp.import.discard`, correct the file and review it again. A record that
  was refused in an applied file comes in with a later file, once what stood in its way
  is there, such as a missing person or group. Until then the review names it in
  `refusedEarlier`. The very same file only gets its old review again
  (`alreadyApplied`). Send newly eligible records in a later file. An edit to a
  comment already here still cannot replace that comment. Repeating a file does
  not grant staff access. Have the owner check access separately.
- When somebody in the file writes here for the first time between the review and the
  import, `happytohelp.import.apply` answers `native_contact_changed_since_review` and
  brings in nothing more. Their message is safe in its own ticket. If the review
  is still unapproved, discard it and review again. Otherwise check committed
  work with the owner before proceeding.
- `whatToDo` gives, for each reason in the review, the step or tool that helps.
- `tickets` in a later review says what is new on each ticket: how many `replies` and
  `notes`, and its `status`. `differs` names the fields that are otherwise in Zendesk.
  They stay as they are here. `refusedComments` names an old comment whose words changed
  there. It stays as it is here, even if the new replies and notes come in. The review of
  an Intercom or Freshdesk file says the same, for a conversation's first message too.
- `gone` in a later review counts records from earlier files that this file does not
  repeat. They stay. Nothing is deleted.
- A file the reader cannot read is refused with `problem`, `file`, `line` and
  `pointer`, never the value.
- A long review groups its notes in `unmappedByReason`. Refusals are always listed whole.
- After a dropped connection or an expired token, run the same command again.

**4. Prove it.** `status PLAN_ID` on an applied file compares what the import wrote
with the workspace now. `arrived` gives `records`, `same`, `public_messages`,
`private_notes`, `files` and every record that `differs`. Add up all files and compare
them with `export` in `report.json`, less the records the reviews refused. Check
each entry in `differs` for later edits or missing records. Even if `same` equals
`records`, an earlier public reply may still have its old wording. A Zendesk
`reviewWarning` on the plan or status flags a refused comment change. Check
`tickets.list[].refusedComments` in the plan and read the ticket as described
under [Recover a corrected Zendesk upload](#recover-a-corrected-zendesk-upload).

**5. Move the mail, then catch up.** Agree this with the owner before the mail moves:

- Until the mail moves, people answer in Zendesk only.
- From that moment they answer here only, and nobody replies in Zendesk again. Turn
  off Zendesk's own triggers and automations that write to customers.
- The old address forwards to the new one until nobody writes to it. A reply that
  carries the old ticket's number or thread headers joins the imported ticket. Any other
  mail opens a new ticket.
- Then export again, and import only what was added:

```sh
node scripts/split-zendesk-export.mjs --previous EXPORT_FOLDER LATER_EXPORT CATCH_UP
```

Without the first export's folder, leave out `--previous`. Tickets that are already here
still bring only what is new, whichever import brought them: the script, a file of your
own or the connected pull. New tickets, new replies and changed statuses come across,
and a ticket the first export held that has since been deleted or marked as spam
becomes Solved here. A status that somebody has changed here since is kept, and the ticket's `other_desk.status_note` shows the
difference. Nothing else on a ticket already here is rewritten, so carry over the
other fields of each `changed_since_previous` line yourself: find the ticket with
`happytohelp.conversations.list` and `{"source_ticket_id":"5008"}`, then use
`happytohelp.conversations.update` or `.assign`. `.update` also adds and
removes tags. Changed names and due dates are for a person to enter. Do this before
answering anybody.

**6. Find who is waiting.** `{"moved_in":true}` on `happytohelp.conversations.list`
returns every unfinished ticket brought in that nobody has written on here.
`moved_in.last_turn` says whether the customer or the company wrote last there. The
`needs_reply` queue leaves out what was written before the first import, so years of
old open tickets do not flood it. Work through `last_turn` `customer`, oldest `at` first. A
ticket leaves the list when somebody answers it here, so nobody is answered twice.
`note_count` includes imported private notes. A refund or a promise is often written
only there, so read them with `happytohelp.notes.read` before paying or promising
anything. That tool needs its own grant from the owner. Without it, have somebody
read them.

**7. What stays with the owner.** Tell them as one short list:

- the sign-in to Zendesk, the export request and any permitted API access;
- the sending address, its DNS records and the forwarding of the old address;
- inviting the staff, and approving the first reply an agent sends to a customer;
- tickets in private groups, which are refused until the owner has set who sees them;
- the blocklist and wanted suspended tickets, by hand. Neither has an import.

**8. Going back, and switching off.** Keep the original exports and a current
copy of the workspace. Repeating a completed file opens the old review. Undo
can remove other tickets in the same file and stop partway on a later edit
(`native_edit_conflict`). Do not undo live work to correct one ticket or
change tools. Follow [Go back to Zendesk](#go-back-to-zendesk) while the
Zendesk account is open. Zendesk can be switched off when the last catch-up brings no new ticket or
reply, every open number in `export.not_solved` is found here or on the owner's list,
nothing has reached the old address directly for two weeks, and the owner holds the
exports and files. Until then keep the account and answer nothing there.

`tests/move-in/zendesk-shop/` holds an invented shop with 4,000 tickets, written as
Zendesk writes its exports, and the scripts that move it and run its first week. On
one local machine it made 69 files, which took 40 minutes to review and apply and
16 minutes to compare. Each file takes longer as the account grows.

### Move an offline workspace with the company’s agent

Use the Business-issued agent access token for this installation with the
`happytohelp.import` scope. Save the token in a private file that only you can
read. Point `H2H_AGENT_TOKEN_FILE` at that file and `H2H_AGENT_ORIGIN` at the
installation origin. The command reads the token file again on every request,
so the Business can renew it during a larger import. With the company’s standing
approval, the same agent stages, reviews, applies and can reverse the move.

```sh
pnpm --silent run move-in --vendor zendesk review export.zip
pnpm --silent run move-in --vendor zendesk apply PLAN_ID REVIEW_FINGERPRINT
pnpm --silent run move-in --vendor zendesk status PLAN_ID
```

Use `helpscout` with its Inbox or Docs API responses. Review prints the plan ID,
source counts, omissions and reviewed fingerprint. Apply takes that exact
fingerprint. Reviewing identical bytes again returns the same completed plan.
Check the tickets by number, even if the plan says it finished. Take a
private restore point before moving data into an installation that already has
customers, and keep outputs and original files inside the company’s workspace.

The Zendesk Admin Center ZIP uses NDJSON in each `.json` member. It contains the
records exported for the selected entity. A full move needs the user and
organization records referenced by the tickets, every comment, and the API
records that establish group visibility and staff access. For API data, supply
the original list responses for groups, group memberships and user identities,
alongside the comments for each ticket. A ticket missing
its required source records is held for that reason.

The Lantern Wharf rehearsal below used the committed mixed Admin Center and
API fixtures through the earlier owner UI. Its staff rows lack the verified
identity and permissions evidence needed to carry native access.

#### Initial Lantern Wharf rehearsal, 2 December 2026

The initial rehearsal used the account and Help Center files before the separate satisfaction ratings list was added. The local owner reviewed, approved and replayed that bundle through the running app. A fresh checkout took 6.30 minutes through dependency installation, `rer install`, `rer setup`, a pre-import `rer export` and `rer dev` readiness. After enabling the source languages, the first review took 12.57 seconds, apply took 21.96 seconds and a completed replay took 4.32 seconds. These measurements are for this synthetic bundle on Codex Cloud. The 310 inputs yielded 309 distinct decisions, 293 direct native effects, one duplicate, and zero rejections. Translations and subscriptions attach to their parent record. A record with native effects can also have explained omissions.

| Source | Outcome in the running workspace |
| --- | --- |
| 128 users | 120 customer profiles. Names, emails, default companies and time zones arrive. The suspended customer and deleted customer remain blocked. Eight staff identities retain source roles and activity for the owner and historical authorship. Native staff membership needs separate authority. |
| 6 organizations and 3 groups | Six companies with domains, three named groups. Default group, membership and portal sharing need native review. The original ticket organization is private history. |
| 150 tickets, one duplicate | 150 conversations, 300 public messages and 150 private notes. Source IDs, authors, text, chronology, requester, six status categories, four priorities, four tags and all 150 numeric custom-field values arrive. Agent and group attribution remains historical unless matched or approved. |
| Ratings and files | 50 scored ratings and 100 unoffered states remain private history. The missing bytes for PDF 98071 are reported on ticket 41003. The bundle includes neither a metric-event file nor an audit file. |
| 3 macros | Two active macros and one archived macro. Title, reply or private-note behavior, supported actions and timestamps carry. |
| 1 category, 2 sections, 4 articles | Names, summaries, order and ancestry become native categories. Article bodies become Markdown. Two articles are public, one is an owner-visible draft, and one restricted article stays in private custody. Source article authorship, container timestamps and localized container names have no native destination. |
| 4 French translations | Two published, one draft, one withheld with its restricted parent. Source and locale identify the parent and language, title and body carry, and update time and draft/outdated flags govern publication. Translation author IDs and creation dates remain in source custody. |
| 3 section subscriptions | Two confirmed active people follow the original section and locale in Preferences. The suspended subscriber gets no follow. Source ID, subscriber, section, locale and creation time are retained for supported new-article follows. Subscribers can unfollow. Section email delivery and comment/community subscriptions have no equivalent here. |

The owner checked tickets 41001, 41003, 41008, 41035 and 41150, three customer states, the companies, groups, macros and knowledge base. A signed-out reader opened a French translation. The restricted and draft articles stayed private. The suite also compares the original comment authors, times and visibility, tests portal sign-in and unfollow, reimports repackaged bytes, checks zero outbound requests and verifies exact undo against the pre-import business data.

Collection names, IDs and relationship fields follow the [Zendesk Support API](https://developer.zendesk.com/api-reference/ticketing/tickets/tickets/), [Help Center translations](https://developer.zendesk.com/api-reference/help_center/help-center-api/translations/) and [content subscriptions](https://developer.zendesk.com/api-reference/help_center/help-center-api/content_subscriptions/).

### Connect Zendesk and pull everything

**Ask Zendesk before creating a client or choosing Connect.** “May we use our
own Public OAuth client with the copy of HappyToHelp we run for our own Zendesk
account?” Include the exact redirect URL from **Details for your developer** above the
connection fields in **Move in → Zendesk**. If the answer is no or unclear, stop here and
[upload an export instead](#upload-zendesk-files).

[Zendesk’s 12 August 2025 notice](https://support.zendesk.com/hc/en-us/articles/9590471542170)
bars third-party integrations from using a customer’s API token or OAuth client,
even outside the Marketplace. It exempts private apps customers build for their
own internal use. Running a copy of HappyToHelp on your Mac or online does
not establish that it qualifies. Choosing **Public** sets a technical requirement
(PKCE) and grants no exemption.
An integration distributed to multiple customers needs Marketplace review and
[a global OAuth client](https://developer.zendesk.com/documentation/marketplace/building-a-marketplace-app/set-up-a-global-oauth-client/).

**Only if Zendesk confirms this use**, have a Zendesk admin follow the
[single-account instructions](https://support.zendesk.com/hc/en-us/articles/4408845965210).
Move in asks for no client secret or API token. If you want HappyToHelp to
write notes or replies in Zendesk, [Your help desk](keep-your-desk.md#connect-zendesk)
needs its own check and a different redirect URL.

1. In Zendesk **Admin Center**, open **Apps and integrations → APIs → OAuth clients** and choose **Add OAuth client**.
   - **Name:** anything, for example *HappyToHelp move in*.
   - **Identifier:** keep the suggested one, or choose your own. You enter it in HappyToHelp.
   - **Client kind:** **Public**.
   - **Redirect URLs:** copy the full address from **Details for your developer**, including any port. It ends in `/api/move-in/zendesk/callback`. Zendesk requires HTTPS except for `localhost` or `127.0.0.1`.
   - **Scopes:** **read** and **hc:read** only. Save the client.
2. In HappyToHelp, open **Settings → Move in existing support history** and choose **Zendesk** under **Export format**. Enter your subdomain (`acme` for `acme.zendesk.com`) under **Your Zendesk account** and the **Identifier** under **Connection identifier from your account manager**. Choose **Connect**. A Zendesk admin allows read access in Zendesk and returns to Move in.
3. Choose **Pull everything**, or let the company's agent bring the tickets in with `happytohelp.import.zendesk.pull` after your one yes. The pull runs in the background; you can leave the page. It shows what it is reading, then per kind: tickets seen, deleted in Zendesk, already imported, imported and refused; replies and status changes on imported tickets; records changed in Zendesk and kept as imported; people; organizations; and articles to publish, drafts and held back. Refused records are listed by Zendesk id with the reason.
4. When every batch is reviewed, choose **Approve and import**. That one approval covers the whole pull and binds each batch's reviewed plan. Every batch with something to import then imports by itself, one after another. A refused record never holds back the others: it stays out, listed by Zendesk id with its reason, and the rest of its batch imports. A batch whose every record was refused or is already imported has nothing to import.
5. The pull says **Pull imported** only when every record it saw is imported, already imported, kept as imported or refused with a reason. If a batch stops on the way, for example on a brief database failure or after your session ended, the pull stops too and names it. **Resume pull** continues it from its last checkpoint; a pull you stop instead is read again by the next one, which brings the stopped batch's records in as a new batch. Resume also picks up a batch that has made no progress for longer than one pull step takes, and, before approval, reviews again any batch reviewed by an earlier version of the importer, from the records it already holds, without reading Zendesk again. The pull is then ready for approval again with what this version imports.

What comes across:
- Tickets come from Zendesk's incremental ticket export, which includes archived tickets (ordinary ticket listing leaves them out). Each ticket's comments are read page by page with inline images listed. Public comments become messages and private comments become private notes, in source order with their authors.
- Deleted tickets are recorded as deleted in Zendesk. They are neither imported nor counted as refused.
- People who are end users become contacts. Agents and admins stay source authors only: no staff access is created. A person's last sign-in and last edit times are left out, so an unchanged person is recognised as the same record in a later pull.
- Customers with no email, or an email that is not a usable address (a chat visitor, say), come across as contacts with no email, recognised by their Zendesk id. Their tickets import. Such a contact is never mailed; undo and erasure remove it as they remove any imported contact.
- A ticket an agent or admin raised for themselves imports whole. Its requester comes across as an inert contact of their own: the name Zendesk holds, no email (never the staff address, never a made-up one), not verified, with no access and nothing assigned, recognised by their Zendesk id. The review names it as a staff requester imported as an inert contact. Their comments stay staff comments. Eligibility for staff access is decided separately from the requester. One staff member is one contact, however many tickets they raised.
- Comments Zendesk wrote itself, such as a chat transcript, come across as system messages in their place in the conversation.
- Text that only starts like a link (`http:// see below`) is read as text, not refused as a link.
- Organizations become companies. Ticket field definitions are reviewed in a batch of their own; a ticket's value for a field this importer cannot recreate stays in its source and is named in the review.
- Public published articles publish; drafts stay drafts. Articles for a restricted audience (a user segment) are held back: they create no article, category, link, search or AI answer content.
- The pull itself brings attachment and inline-image metadata only, named as an omission. Download links and their tokens are removed, and user details, queries and fragments are stripped from links before anything is stored. The files come across in a second step, **Fetch files** (below).

Files (attachments and inline images):
- Once a pull is applied, an owner or admin chooses **Fetch files** in the Zendesk panel. It uses the same Zendesk connection (no new sign-in, scope or client) and needs no approval: it changes no imported record, it only adds each file to its message or private note. One fetch runs at a time per workspace.
- It reads the comments of every Zendesk ticket the workspace holds, in ticket-id order, replies brought in by later pulls included, and fetches every attachment and inline image on a comment the workspace holds into private file storage, bound to its Zendesk attachment id and its comment. A file on a public comment shows on that message to the team and the conversation's customer; a file on a private comment shows on its private note to the team only and never reaches the customer. Files download byte-exact through the conversation's file link; no other workspace and no signed-out request can download them. Any file type is kept, up to Zendesk's 50 MB maximum; only passive types open in the browser, everything else downloads.
- Hosts: each file is requested first from your own `https://SUBDOMAIN.zendesk.com` address, the only place the Zendesk sign-in is sent. Zendesk answers with a temporary link; redirects are followed by hand, at most three, and only to your own `https://SUBDOMAIN.zendesk.com` or `https://SUBDOMAIN.zdusercontent.com`, without the sign-in. A file whose link or redirect points anywhere else is not fetched and that host is never contacted. No sign-in, link, temporary link or redirect target is stored or logged; stopped runs and refusals carry codes only.
- Refusals are listed by attachment id with their ticket id and reason: a file deleted in Zendesk, one Zendesk flagged as malware, one whose link points outside your account, one larger than 50 MB, or one Zendesk answered with an error. A ticket the workspace holds that Zendesk no longer returns is listed by ticket id. Nothing is skipped silently.
- It runs in small background steps, each saving where it is. Each file is streamed into storage with its known size and never held whole in memory, so a file up to Zendesk's 50 MB maximum fits; one whose download is shorter or longer than its size is not kept and is listed by id. Zendesk's `Retry-After` (on 429, and on 503 when given) is honoured by scheduling the next step, never by waiting in place. A database failure, a Zendesk sign-in that needs renewing, or a member who can no longer act stops it with the reason. So does a background step that died partway, or one that never ran: once a step's time has passed with nothing saved, the fetch shows as stopped partway, never sooner. **Resume** (by any owner or admin, whose session then carries it) continues from where it stopped, without reading again the tickets it had finished. **Fetch what is left** is offered after a stop as well as once a fetch is done: it starts a new fetch in place of the stopped one, reads every ticket again, brings files on new comments and tries refused files again, and never downloads a file already stored. Files supplied in an offline export count as stored.
- The counts and the list of files not fetched cover only comments the workspace still holds. When undo removes a reply or private note (one with no fetched file), its files leave the counts and the list at once.
- Undo of a batch whose conversation has fetched files keeps that conversation as edited here, as for a file an agent uploaded. The same holds for a reply or private note a later pull brought in: once it has a fetched file, undoing that pull's batch keeps it as edited here, stops with a conflict and removes nothing. Erasing a contact removes their conversations' files with their bytes.
- An import is inert, as above: nothing is sent, assigned, notified or answered by AI, and imported history stays out of Reports.

Limits and pace:
- A batch is an ordinary Move in import of at most 2 MiB and 5,000 records, carrying the people, organizations and field definitions its tickets need. A ticket imports whole as one conversation in one import, up to 960 KiB of cleaned JSON and 750 native rows (about 370 public or 745 private comments). A larger ticket is refused by id with its reason; it is never split, shortened or dropped silently. Uploaded files have the same 960 KiB record bound and their 2 MiB limit.
- Zendesk allows 10 incremental export requests a minute; the pull keeps to that and waits as long as Zendesk's `Retry-After` asks. Waiting is scheduled, not slept. A Zendesk refusal of the incremental export (HTTP 403) stops the pull with that reason; nothing is read another way.
- The sign-in is renewed shortly before it expires (access lasts up to 48 hours, renewal up to 90 days). If Zendesk refuses the renewal, Move in shows **Reconnect Zendesk** and does not retry by itself.
- Pulling again later (**Pull new and changed history**) starts where the last applied pull stopped, so it reads only tickets, people and organizations that are new or changed in Zendesk. New tickets import as new conversations. Each Zendesk id still maps to one conversation, and records already imported and unchanged are left as they are.
- New replies on a ticket that is already imported come across: each Zendesk comment the conversation does not yet have imports as a reply of its own, keyed by its Zendesk comment id, at the end of that conversation (public comments as messages, private comments as private notes). The conversation itself is not rewritten.
- A ticket, person or organization that changed in Zendesk after it was imported (a new subject, assignee or tags; a new name or email) is kept as imported. The pull counts it under **changed in Zendesk, kept as imported** and never refuses it for that. A ticket's status is the exception, see the next point. New tickets and replies from a changed person link to that person's existing contact, and a changed organization stays the company it was. Only a record that is new and cannot be imported is refused. A changed ticket field definition or article is still refused by id (`source_changed_conflict`); the rest of its batch imports.
- A ticket's new status comes across: solved, closed, pending, on hold or open again. Deleted and spam tickets become Solved here, and a merged one becomes Closed, as Zendesk closes it. This happens only while nobody has changed the status here since. Where somebody has, their status stays, and the agent's ticket list shows both. A customer who writes again in Zendesk opens the ticket here, whatever was chosen before. **Closed** here is final: the status stays, but such a ticket still shows as waiting. The pull shows **Status changes on imported tickets** with how many came across. No solved notice or survey is sent for them. A ticket Zendesk no longer lets the pull read, for example one moved to a private group, keeps its status here and shows `unavailable` in the agent's list.
- Undoing a pulled batch takes out what it imported, replies and status changes included. The next pull then reads the whole account again from the start: everything the undo took out imports again, and everything still held is recognised and left as it is.
- Any owner or admin of the workspace can pull. One pull runs at a time for the workspace, and every owner and admin sees it on the Move in page. The member who started it approves it and resumes it after a stop. A workspace owner can also stop another member's pull before it is approved, or take over one that stopped (or whose member can no longer act) with **Take over pull**: it then reads Zendesk again under the owner's name, and what the other member's batches already hold stays as their imports. An approved pull keeps importing under the member who approved it; if it stops, or that member can no longer act (removed from the workspace, say), a workspace owner can **Stop this pull**: what it imported stays, and the next pull imports the rest. The next pull by any owner or admin starts where the last applied pull stopped, whoever ran it.
- One workspace holds one Zendesk account. Once it holds Zendesk history, connecting a different subdomain is refused; use another workspace for another account.
- **Disconnect** removes the stored sign-in and asks Zendesk to revoke it, reporting Zendesk's answer. If Zendesk does not revoke it, remove the OAuth client in Admin Center.
- Hosted pulls need the Workers Paid plan, as every import does.

### Go back to Zendesk

A company can change its mind as long as its Zendesk account is open. Its agent, here called the
manager, does the work. Only the owner can say yes to it, change the mail host, pay refunds,
check the Zendesk plan and cancel an account. The steps are those of
[Move back to your old service](#move-back-to-your-old-service), in that order. Two scripts do the
copying. This is what each step needs with Zendesk.

**Before step 1: say what it means, and ask the owner once.**

- Every conversation held here goes over, with private notes, files and true dates. Those that
  began here get new ticket numbers in Zendesk.
- What was written here on a ticket that came from Zendesk is added to that ticket as private
  notes. Zendesk dates such a note on the day of the copy, so the true date and the author stand
  in its first line. A ticket Zendesk has closed takes no more, so it goes on in a new one.
- No customer gets a mail about the copy.
- An answer that has not left when it is copied goes over as a private note that says so and until
  when it is tried, never as words the customer has read.
- Tags and priority go over with new tickets. Changes to them on tickets Zendesk already has,
  help articles, saved replies and settings do not.
- For some weeks, late answers from customers still arrive here, and somebody looks for them.

**Check access before planning the return.** Even a preview with
`return-to-zendesk.mjs` calls Zendesk. Ask Zendesk whether your company may run
that script with its own administrator credentials under the
[third-party rules](https://support.zendesk.com/hc/en-us/articles/9590471542170).
Do not give a third-party integration your API token or your own OAuth client.
If permission is unclear or refused, stop before running the script. Move in’s
read-only connection cannot write tickets.

The owner checks that the Zendesk plan still has a seat for everybody who will
answer there. The manager needs the scopes named under
[Take conversations out](AGENT-DOOR.md#take-conversations-out).

**Step 1, Zendesk's mails to customers.** You need not guess which rules to switch off: the second
command below names them under `switch_off_first`. Switch them off, and note which.

**Step 3, answers that wait.** `export.json` in the folder of the first command has `waiting_mail` and
`held_mail`. When nothing waits, neither is in it.

**Step 4, the copy.** The first command saves the conversations here on disk, the second shows what
would happen in Zendesk and changes nothing, and the third copies them.

```sh
node scripts/export-conversations.mjs FOLDER
node scripts/return-to-zendesk.mjs FOLDER
node scripts/return-to-zendesk.mjs --send FOLDER
```

Set `H2H_AGENT_ORIGIN` and `H2H_AGENT_TOKEN_FILE` as for the move, `ZENDESK_ORIGIN` to
`https://YOUR-ACCOUNT.zendesk.com` and, only for the use Zendesk confirmed,
`ZENDESK_TOKEN_FILE` to a private file containing the authorized administrator’s
OAuth access token. [Zendesk is retiring API tokens](https://support.zendesk.com/hc/en-us/articles/10851263566234).
It stopped new token creation on 27 October 2026 and ends remaining API tokens on
30 April 2027. The script uses Zendesk's ticket import, which mails nobody. While a rule
is on that could mail a customer about a copy, the third command makes no new ticket and solves none.

Read `failed`, `not_sent_yet` and `held_mail` in the answer.
[Find held mail](AGENT-DOOR.md#find-held-mail-and-release-it-into-a-ticket) says how to release or
drop held mail. Then export again. The second and
third command can run again at any time: each copy names its conversation in `external_id` and each
note its message, so nothing goes over twice. What is still open, such as a promise with its date or
a yes of the owner's that was not sent, is in one private note on the ticket. So is a customer who
gave no email address: an answer from Zendesk does not reach them. `returned.ndjson` in
the folder lists the ticket number of each conversation.

`not_sent_yet` counts the answers copied without having left. In Zendesk each is a private note whose
first words say so: **Not sent yet**, **Not sent** or **Perhaps not sent**. When HappyToHelp no longer tries them, run the first and the third command
once more with a new folder. Each ticket with **Not sent yet** then gets one more note that says whether
the answer left.

**Step 5, the address.** The owner points it back at the mail host, as it was before the move. The
manager sends the test mail and looks for it in Zendesk.

**Step 6, the automatic mails.** Hold the receipts, solved notices, workflow mails and surveys here.
Run the three commands once more with a new folder. Last, switch on again in Zendesk the triggers you
switched off, and no others. Leave an automation off that
writes some hours after a ticket was solved, such as a request for a rating: it would also write about
the solved copies. It can go on again when the copies are closed there. The owner decides about it.

**Step 7, late answers.** When somebody has written here, copy it with a new folder each time, and
answer the customer in Zendesk:

```sh
node scripts/export-conversations.mjs --since 2026-04-02T09:00:00Z --customer-wrote FOLDER
node scripts/return-to-zendesk.mjs --send FOLDER
```

The message arrives as a private note on the customer's ticket there, and opens it. Zendesk mails an
answer from its own address, so each customer writes there from then on. The time in `--since` can
stay the same every day: what is already there is not copied again.

Zendesk's rules can stay on for this. A late answer that needs a new ticket there, because the old one
is closed or the customer is new, comes back under `failed` with the rule that stands in the way:
switch that rule off, run the command again, and switch it on again.

`scripts/return-to-zendesk.mjs` is written from Zendesk's public API documentation and tested against
an invented Zendesk, `tests/move-in/zendesk-writes.mjs`. It checks each new ticket at once and stops at
the first one whose dates or privacy Zendesk did not keep.

### Move here again after going back

A company that went back to Zendesk as above took its HappyToHelp conversations with it as copies.
Each copy names its conversation in the ticket's `external_id`, as
`happytohelp:<conversation ID>`. When the company moves here again, use the same steps as
the first time. For step 5, `--previous` is the last export that was imported here.

The holds from step 6 of the way back are still on here. When the owner has pointed the address back
here and the last file is in, restore the notices you held. That sends nothing about the time in
between. Set AI replies as the owner wants them. Before that, turn off Zendesk's own mails to customers,
as step 5 of the first move says.

- A copy is not imported as a second conversation. The review lists it as `own_ticket`,
  with `copy_of_conversation_here:<conversation ID>`, and in `own_conversations` with its
  ticket number, the conversation here and `messages_brought_in`.
- What was written on the copy in Zendesk since joins the conversation here, private notes
  as private notes, with its true time and author. A comment counts as a copy when a message
  here has the same time, to the second, and the same visibility, or when it is a private
  note whose first line names the message here as `[happytohelp:message/<message ID>]`. Such a
  note on a ticket that came from Zendesk is listed as `own_message`. The notes that carry files,
  say what was still open or whether an answer left are copies too. The words are never compared, so a
  customer who writes "Thanks" twice has written twice.
- The status follows Zendesk when it changed there after the last change or message here. It
  is not taken as solved while the copy lacks what the customer wrote here last.
- The person keeps the record they have here. The review lists them as `person_already_here`.
- Tags, priority, subject and assignee changed on the copy are not brought in. Carry them
  over by hand.

Three cases are refused by name, and the new messages are listed under `rejected` as
`ticket_comment` with Zendesk's comment ID. Read them in Zendesk and carry them over as a
private note, or answer the customer in a new ticket:

| Reason | What happened |
| --- | --- |
| `copy_has_another_requester` | the copy belongs to somebody else in Zendesk now, who must not see this conversation |
| `conversation_closed_here` | the conversation is closed here and the copy is still open there |
| `ticket_group_access_unavailable` | the copy is in a private group there |

**People who first wrote here.** Somebody in the Zendesk file may already be a person here who no
import brought. Their Zendesk tickets come to that person when something proves here that the address
is theirs: a mail from it that passed its sender check, a sign-in to the portal, or a signed widget.
Nothing of the person changes, and undo leaves them as they are. Somebody blocked here stays blocked.
Somebody suspended in Zendesk is noted as `person_suspended_in_zendesk` and not blocked here.

In all other cases the review refuses the person with `native_contact_email_conflict`, and their
tickets with the same reason or `conversation_contact_rejected`:

- The address was only typed here, for example in the chat. A visitor could type somebody else's
  address and would then read that person's tickets. Once a mail from the address arrives here, make
  the file again and upload it: the tickets come in then.
- Two people here have both proved the address, or it belongs to a member of the workspace. Read those
  tickets in Zendesk and carry over what matters by hand.

An `external_id` that names no conversation of this workspace belongs to another system. That
ticket is imported like any other. An ID without the `happytohelp:` mark counts as a mark only
when it is exactly the ID of a conversation here.

### Work beside a Zendesk that is still in use

While the business still answers its customers in Zendesk, its agent can see here who
is waiting there and prepare answers. HappyToHelp only reads Zendesk. Nothing is sent
from here, and nothing there changes: no reply, status, tag or read mark. Customers
hear nothing. If the agent should leave its answers in Zendesk itself, or send them there,
[keep your help desk](keep-your-desk.md) instead.

**Ask Zendesk first**, even for read-only access. Follow the guidance under
[Connect Zendesk](#connect-zendesk-and-pull-everything) through step 2 only.
If Zendesk hasn’t confirmed this use, skip the connection.
You can [upload files](#upload-zendesk-files) without live access.

Once connected, when the agent asks, say yes to following this Zendesk on the
approval page. You can leave **Pull everything** for a separate move.

**What it reads.** Tickets, their messages and private notes, statuses, and the
people who wrote. Files are named and not copied. A ticket in a private group is not
read.

**How to take it away.** On the Agents page, take back the yes: the agent's pulls
stop. On the Move in page, **Disconnect** ends the access at Zendesk. What came across
stays, and [undo](#tags-repeat-imports-and-undo) takes it out.

**The agent's working day.** It needs the `happytohelp.import` scope and the
`happytohelp.conversations.*` tools.

1. **Once.** Call `happytohelp.import.zendesk.pull`. If Zendesk is not connected,
   [check eligibility](#connect-zendesk-and-pull-everything) before acting on the setup instructions. The agent never handles a key. Connected,
   the first call waits for the owner's yes to following this Zendesk. That one yes
   covers every later pull. The first pull brings the tickets that changed in the last
   90 days, so that a large account is ready within the hour. Its status names the day
   in `read_from`. The owner brings older ones with **Pull everything** on the Move in
   page, whenever they like.
2. **Every hour.** Call `happytohelp.import.zendesk.pull` with a new
   `idempotency_key`. It works in the background. After a minute, read
   `happytohelp.import.zendesk.status`. It says what came across, which records were
   refused and why, and in `next` what to do now.
3. **Then.** List `{"needs_reply":true,"oldest_first":true}`. For each customer, read the ticket, its
   `other_desk` and the private notes, and save a draft with
   `happytohelp.conversations.draft`. Tell whoever answers in Zendesk that it is there.
4. **Before any answer from here.** Pull again. A ticket somebody has answered in the
   meantime is gone from the list, and an answer written before that is refused.

**Who is waiting.** After each pull, `happytohelp.conversations.list` with
`{"needs_reply":true}` also returns tickets whose customer wrote last in Zendesk,
while Zendesk has them as New or Open. Each such row has `other_desk`:

| Field | Meaning |
| --- | --- |
| `source`, `source_ticket_id` | the other product and the ticket's number there |
| `status` | its status there at the last import |
| `written_at` | when the latest public message was written there, in Unix milliseconds; null when it was written here |
| `status_note` | only when the status here was changed here and is another one |
| `note` | what to check before answering |

Once the agent has the owner's yes, messages count from 30 days before the first
import from Zendesk that still stands. So whoever is waiting when you begin is in the
list. Tickets left open there for longer are named in `older_waiting` on the first page, up
to 20 of them by number, with `more` for the rest. `{"moved_in":true}` lists them all. Ask the owner whether they still need an answer.

Without that yes, as after a move, messages count only from the start of that import,
or from one day before the first uploaded file was applied. A file is read some time
before it is applied, and the day covers who wrote in between. The import's own record
holds the moment, so nobody has to set it, it is right for a workspace that moved long
ago, and an import that was undone does not count.

**What clears it.** At the next pull, a public answer in Zendesk clears it. So does
solved, closed, deleted, merged or marked as spam there. A private note does not, and
`note_count` shows that one is there. A customer who writes again is waiting again,
also on a ticket that was imported as solved.

**Nobody hears twice.** An answer sent from HappyToHelp reaches the customer by email
and does not show in Zendesk. `happytohelp.conversations.read` says so in
`ticket.other_desk`. Let one desk answer. While that is Zendesk, prepare the answer
here as a draft and let the person who answers use it there. A reply or draft that was
written before the owner's answer arrived is refused with `revision_conflict`.

**With separate read access.** Only use an agent that Zendesk permits to read the
API for this purpose. The [same rules](https://support.zendesk.com/hc/en-us/articles/9590471542170)
apply outside HappyToHelp. With that access, the agent can work from files:

1. Every hour, read the tickets that changed since your last look, with all their
   comments, and the people who wrote them. Zendesk's incremental ticket export names
   deleted tickets too. Keep those lines.
2. Write one line for each record, `{"user":…}`, `{"group":…}` and `{"ticket":…}` with
   its `comments`, as Zendesk gives them. Leave `content_url` and `mapped_content_url`
   out of attachments. A ticket in a group needs the line of its group.
3. Send the file through `happytohelp.import.upload`, `.plan` and `.apply`, then list
   `{"needs_reply":true}`. Who waited before the first file is in `older_waiting` and
   `{"moved_in":true}`.

A ticket that is already here brings only its new messages, notes and status, and the
review lists them for each ticket under `tickets`. A status that somebody has changed
here since is kept, until the customer writes again. The same
file again changes nothing, and an older file applied after a newer one does not bring
back a ticket that was solved or deleted since. A person who changed in Zendesk since is
kept as imported, and their messages come in. Read `rejected` each time: a refused record
holds no other back, and comes in with a later file once what it needs is there.

Send a file only when something changed. Each applied file keeps its own list of every
record that files brought in before, about half to one megabyte in the database for a
thousand tickets, more with more people, so that it can be undone. With many tickets, or
for months, consider a connected pull before the first file if Zendesk permits it. A file can
follow a pull, but a pull refuses the tickets and people that a file brought in.

Applying a file follows the company's policy. Under a policy that lets the agent do
ordinary work and access changes, no file waits for the owner. A policy that asks about
access changes asks for every file, and one yes cannot cover the next file. Only the
connected pull above has one lasting yes.

**Nothing is sent.** Following sends no receipt, solved notice, survey, AI answer or
unread mail, in any AI replies setting.

**What the owner's yes covers.** It lets the agent read Zendesk and copy new tickets,
messages, notes and statuses here, as often as it looks. It does not cover replies to
customers. The owner takes it back on the **Agents** page. That ends a pull that is under
way at its next write, and so do Stop, ending the agent's access and **Disconnect**. What
already came across stays. If the company's policy asks for a yes each time, each pull
asks. If it limits messages to customers or reviews the agent's actions, no lasting yes
can be kept: the agent hears so, and the owner uses **Pull new and changed history**.

**When something goes wrong.** Only one pull runs at a time, and a second call says that
one is running. A pull that stops, for example because Zendesk does not answer, says why,
and the next call goes on where it stopped. When Zendesk asks to wait, the pull waits and
goes on by itself. When Zendesk ends the sign-in, the owner connects again. One refused
ticket holds no other back.

**What it costs.** An hour with nothing new is one request to Zendesk and leaves nothing
behind. Otherwise a pull makes one request for the list of changed tickets, one for each
changed ticket's messages and one for up to 100 people.

**What the agent's pull leaves to the owner's.** It brings tickets with their people. The
owner's own pull also reads Help Center articles and people without a ticket. A file a
customer attached is named, and comes with **Fetch files**. What the owner has undone
stays out until the owner pulls. A new subject, assignee or tag in Zendesk stays there.

There is no schedule inside HappyToHelp. The agent's own hourly look is the schedule, so
nothing runs when nobody looks.

### Work beside a mailbox that is still in use

Many small companies answer customers from Gmail or from a shared mailbox. HappyToHelp
can read that mailbox while people go on answering in it. Its agent then sees who
waits and prepares answers. The mailbox stays in charge. Nothing is sent, and nothing
in it changes: no reply, read mark, label or flag, and the customer hears nothing.

**What the owner does, once.** It takes about five minutes, most of it at the mail
provider.

1. At the mail provider, create an app password for the mailbox. For Google, turn on
   2-Step Verification for that account, then open
   [App passwords](https://myaccount.google.com/apppasswords). In Google Workspace, an
   admin must allow IMAP and app passwords.
2. In HappyToHelp, open **Settings → Email** and choose **Read a mailbox you still
   answer from**. Enter the mailbox address, the mail server (`imap.gmail.com` for
   Google) and the password, and choose **Start reading**.

No mail server has to be allowed on the installation first, and no sending server is
asked for or stored. The first messages are here a minute or two later.

**What it reads.** The Inbox and the folder with sent mail, for the last 30 days. It
first reads who wrote to whom, when and about what. Then it reads the words only of
conversations that wait and of those already here, unless you also want
[what you have answered](#bring-in-what-you-have-answered-too). Files are named and not copied. It
opens folders for reading only, and asks for messages in the way that leaves them
unread.

**Who is waiting.** Somebody waits when their message is the last in its conversation,
lies in the Inbox, and no mail program marked it as answered. `happytohelp.conversations.list` with
`{"needs_reply":true,"oldest_first":true}` lists them, and
`happytohelp.conversations.read` gives the whole exchange. Newsletters, automatic
answers and notices nobody can reply to are left out. A message from a contact form
counts even when the form writes from the mailbox's own address. `followed_mailboxes` on
the first page says when each mailbox was last read, whether the list is complete, how
many such messages were left out, and in `refused` how many could not be brought in.

**What clears it.** An answer among the sent mail, from the mailbox itself or from a
colleague with an address at the same company. So does moving the message out of the
Inbox, deleting it, or marking it as junk. Your own absence notice does not, and neither
does passing the message on to a colleague or a supplier. A customer who writes again waits again, in
the same ticket. The mailbox is read every five minutes, and **Read now** in
**Settings → Email** reads it at once.

#### Bring in what you have answered too

Without this, your agent does not know that you answered the same question last week. Open the mailbox in **Settings → Email** and
choose **Bring in answered mail too**. HappyToHelp asks for your password or code, because it then stores more of your
customers' words.

- What you answered in the last 30 days comes in over the next minutes, as solved conversations, and every answer from then on.
- For a waiting ticket, your agent is pointed to up to three conversations in which you answered something like it. It compares words,
  not meaning.
- Mail that nobody answered stays out, and so do newsletters and automatic mail. Gmail also finds conversations you have archived.
  Elsewhere the customer's message must still lie in the Inbox.
- **Stop bringing in answered mail** ends it. What came in stays.
- It is off until you choose it, also after an update.

**Before a draft is saved.** When the agent saves a draft or a private note on such a ticket, HappyToHelp looks at
that conversation in the mailbox once more. Has somebody written or answered there since, or put the mail away, then
nothing is saved: what is new comes in within about two minutes, and the agent reads the ticket again. If the mail
server does not answer in that moment, the draft is saved, and the agent is told that nobody could check.

**Somebody answers outside this mailbox?** An answer sent from another program or
account that keeps no copy in this mailbox's sent mail cannot be seen here. Move such
messages out of the Inbox once they are answered.

**More than 5,000 messages in 30 days** in one folder are not read at once. Then only the
newest are looked at, and `state` says `newest_only`.

**The person who connected it leaves?** Reading stops once they are no longer an owner or
admin here. Another owner or admin opens the mailbox and chooses **Connect again**.

**What an app password can do.** At most providers an app password opens the whole
mailbox, and could also send. HappyToHelp uses it for reading alone and knows no
sending server.

**Gmail with a permission that cannot send.** In Google Workspace, HappyToHelp can read
through a Google app of your own in place of an app password.
[Read a Gmail mailbox, without sending](gmail-read-only.md) has every step. That is no work
for a first hour: begin with the app password, and change later if you want to.

**A Microsoft 365 mailbox** is read in the same way, but it takes no password and no app
password. Your company registers an app at Microsoft first. See
[Microsoft 365](#microsoft-365) below.

**How to take it away.** Open the mailbox in **Settings → Email** and choose
**Disconnect mailbox**. Reading stops and the password or sign-in is erased here. Then
delete the app password at the mail provider, remove the app in the Google Account, or
delete the app at Microsoft. What came across stays.

**An answer from here.** It would leave from HappyToHelp's own address and would not show
in the mailbox, so the customer could hear twice. Save a draft, and let the person who
answers send it from the mailbox. When you want to answer in HappyToHelp, choose **Turn on
live mail**.

### Microsoft 365

HappyToHelp reads a Microsoft 365 mailbox through Microsoft Graph, with a sign-in that can
read mail and do nothing else. What is read, who waits and what clears it are as described
above. Only the way to connect it is different.

**No password and no app password.** Microsoft
[ended password sign-in](https://learn.microsoft.com/exchange/clients-and-mobile-in-exchange-online/deprecation-of-basic-authentication-exchange-online)
to Exchange Online mailboxes for every company, and app passwords with it. A company with
[security defaults](https://learn.microsoft.com/entra/fundamentals/security-defaults) has
IMAP with a password blocked as well. The road by app password above is therefore closed,
and only the sign-in at Microsoft is left.

**Your company needs an app registration of its own.** HappyToHelp runs on your own
installation, so there is no common app to agree to. Somebody with at least the role
Application Developer makes it once in the
[Microsoft Entra admin center](https://entra.microsoft.com):

1. Open **Entra ID → App registrations → New registration**. Under **Supported account
   types**, choose **Multiple Entra ID tenants**. An app for a single tenant does not work
   here, because HappyToHelp signs in at Microsoft's common address. Choose the platform
   **Web** and enter the redirect URI
   `https://support.example.com/api/management/mailboxes/oauth/microsoft/callback`, with
   your installation's own address.
2. Under **API permissions → Add a permission → Microsoft Graph → Delegated permissions**,
   add `Mail.Read`, `User.Read` and `offline_access`. For a shared mailbox add
   `Mail.Read.Shared`. Leave out `Mail.Send`. HappyToHelp refuses a sign-in that could send, so
   an app that already sends mail for HappyToHelp cannot serve this as well.
3. Under **Certificates & secrets**, create a client secret and copy its **Value** at once,
   since Microsoft shows it only then. It lasts 24 months at most. Note the day, because
   reading stops when it ends.
4. Install the application (client) ID as `MICROSOFT_MAIL_CLIENT_ID` and the secret as
   `MICROSOFT_MAIL_CLIENT_SECRET`, as described in
   [Installation settings](email.md#installation-settings).

**An administrator usually has to agree.** Microsoft lists `Mail.Read` and
`Mail.Read.Shared` as permissions that need no administrator. But under
[Microsoft's own default setting](https://learn.microsoft.com/entra/identity/enterprise-apps/manage-app-consent-policies)
people cannot agree to an app that reads mail by themselves. A Cloud Application Administrator, or an
administrator with more rights, opens **API permissions** of the app and chooses
[Grant admin consent](https://learn.microsoft.com/entra/identity/enterprise-apps/grant-admin-consent).
Without it, Microsoft tells the person who signs in that approval is needed.

**Then connect it.** Open **Settings → Email → Read a mailbox you still answer from**, and
choose **Sign in with Microsoft instead** and **Authorize mailbox**. Sign in as the mailbox
you want to have read. A permission taken back at Microsoft ends the reading, and the
settings page then says to connect again.

#### A shared mailbox

A shared mailbox has no sign-in of its own. Enter its address under **Shared mailbox
address**, and sign in as a person who has been given access to it. Give the address
Microsoft shows as its user name, not one of its other addresses. HappyToHelp then asks
for `Mail.Read.Shared` and reads that mailbox alone, not the person's own. Reading ends when
that person loses the access. A shared mailbox can only be read here, so there is no **Turn
on live mail**.

**Have answers copied into the shared mailbox.** When somebody answers as the shared
mailbox, Microsoft
[keeps the answer in that person's own Sent Items](https://learn.microsoft.com/exchange/troubleshoot/user-and-shared-mailboxes/sent-mail-is-not-saved).
HappyToHelp does not see it there, and goes on listing the customer as waiting. In the
Microsoft 365 admin center, an administrator opens the shared mailbox and turns on both
copies under **Sent items**. In Exchange Online PowerShell it is:

```powershell
Set-Mailbox help@example.com -MessageCopyForSentAsEnabled $True -MessageCopyForSendOnBehalfEnabled $True
```

#### What to know about the reading

- A message counts as answered when the answer lies in Sent Items. The mark Outlook shows on a
  message that was replied to is not read.
- When Microsoft asks HappyToHelp to wait, it waits as long as asked, at most an hour, and
  goes on by itself.
- To end it for good, disconnect the mailbox here, and have an administrator delete the app
  under **Enterprise applications** and **App registrations** in Microsoft Entra.

### Upload Zendesk files

**No connection required.** A workspace owner or admin with import access can
review files without a Zendesk API token or OAuth client. Uploading a file gives
no live access to Zendesk.

1. **Get the JSON files.** Follow [Zendesk’s account export instructions](https://support.zendesk.com/hc/en-us/articles/4408886165402).
   If exports are off, the account owner must ask Zendesk Support to enable them.
   Team plans lack this tool and sandboxes lack JSON export. An authorized admin
   opens **Admin Center → Account → Tools → Reports** (the **Export** tab on
   older versions). Choose **JSON**, set the date range and export tickets.
   Repeat for users and any organizations they reference. Download the ZIPs.
   Move in cannot read Zendesk CSV or XML.
2. **Keep each conversation together.** Start with a small batch. Put the extracted
   JSON files for tickets and their people together in one ZIP, or use one
   NDJSON file with one record per line, such as `{"user":{...}}` or `{"ticket":{...}}`.
   Include requesters, comment authors and all comments. Each comment needs its
   ID, creation time and `public` flag. Public comments become messages and
   private ones become notes. A description alone cannot replace the conversation.
3. **Check grouped tickets.** For each ticket with a `group_id`, include the matching
   [group record](https://developer.zendesk.com/api-reference/ticketing/groups/groups/)
   with its original `"is_public": true` in the same upload. The standard
   export lacks those records. Use group data you already have through permitted
   access. Without evidence that the group is public, the ticket stays out.
4. **Review before importing.** In **Settings → Move in existing support history**,
   choose **Zendesk** under **Export format**. Skip the connection fields.
   Under **Upload an export file**, choose **Export file**, then **Upload and review**.
   Compare ticket numbers, private notes and staff access with the originals.
   Read **Needs fixing** and the omissions before choosing **Approve and import**.
   [Check the result](#recover-a-corrected-zendesk-upload) even if it says **Complete**.

**What can be missing?** Zendesk excludes AI agent tickets and records with a
system timestamp in the six minutes before the request. The date range follows
system updates, so an older requester may need a wider users export. For tickets
over 1 MB, Zendesk omits comments and supplies an error report. File uploads
neither fetch attachments from links nor follow later changes. See
[what stays behind](#what-comes-across-from-zendesk-and-what-does-not).

**File too large?** The [limits](#files-and-limits) are 2 MiB per upload
both before and after expansion, 64 ZIP entries, 5,000 records including derived
tags, and 960 KiB per record. For larger exports, unpack the ZIPs into one
folder and [split the files locally](#move-a-whole-zendesk-account-with-the-companys-agent)
at whole tickets. Check `report.json` for omissions. Upload the numbered
`.ndjson` files one at a time. A ticket over the record limit cannot be divided
across imports. For separately saved files see [offline packing](#offline-zendesk-account-files).

Saved replies and Help Center articles are separate API supplements, not part of a claim that the account export contains every supported kind:

- Upload [Macros API](https://developer.zendesk.com/api-reference/ticketing/business-rules/macros/) records as `{"macro":{...}}`. One reply action, priority, built-in status and add/remove tags translate to native macros. Requester, assignee, current-user, ticket-title/link and organization-name placeholders translate to native placeholders; unknown expressions stay visible in review and block sending until resolved. Private replies become native notes. Restricted macros, template logic and placeholders inside HTML attributes are refused before markup conversion can discard them. Unsupported actions are listed individually. Import runs no actions: review the native macro preview before manually applying it; reply text becomes a composer draft and is never sent automatically. Repeat/undo also compare the macro action version and retain later native edits.
- Upload [Articles API](https://developer.zendesk.com/api-reference/help_center/help-center-api/articles/) records as `{"article":{...}}`. The `draft` flag and audience fields must be explicit. Public published articles stay published; drafts stay drafts. Restricted articles are held back; unknown-audience articles are rejected.

A minimal file with one saved reply and one article, one record per line. The reply text is the `comment_value` action's `value`, as plain text or HTML:

```json
{"macro":{"id":301,"title":"Refund timing","restriction":null,"actions":[{"field":"comment_value","value":"Refunds reach your account within 5 working days."}],"created_at":"2024-01-01T00:00:00Z","updated_at":"2024-01-01T00:00:00Z"}}
{"article":{"id":401,"title":"How refunds work","body":"<p>Refunds reach your account within 5 working days.</p>","draft":false,"user_segment_id":null,"created_at":"2024-01-01T00:00:00Z","updated_at":"2024-01-01T00:00:00Z"}}
```

IDs must be positive safe integers or canonical positive decimal strings. String IDs remain strings, including IDs too large for a safe JavaScript number. Exact repeated records are collapsed; conflicting duplicate IDs are rejected. Ticket tags are actual exported strings, normalized for workspace uniqueness. User tags remain contact metadata and do not become conversation tags. No numeric vendor tag ID is invented. Standalone tag inventories are reported as unsupported.

### Recover a corrected Zendesk upload

**Complete** means that the approved work finished. Read **Needs fixing** too.
If some of the file's tickets are not in your Inbox when you open the review, the heading
says how many are, such as **0 of 9 tickets in your Inbox**.
When an owner’s upload flags a changed Zendesk ticket as a conflict, Move in
skips the **whole ticket**, including any new replies and
private notes in it. A private note can explain a correction to the team. It
does not change what the public reply says.

1. Search the Inbox by original Zendesk number, with or without `#`. Read the public replies
   and private notes separately. Check an unchanged ticket from the same
   file too. **Inspect import** opens the earlier import if it belongs to you.
2. **Do not undo live work to correct a ticket.** **Undo whole import** can
   remove other tickets in that file, even when a later completed import
   lists them. Keep the full source files, including the people they name.
   Save a private copy from **Reports → Export workspace conversations
   (JSON)** and save attachments separately. The JSON is for comparison.
   It cannot serve as a Zendesk upload.
3. If someone already undid an import, check what remains. An interrupted
   undo may have reversed some changes. Preserve local edits, notes and
   access. Nothing returns automatically, including after an upgrade.
4. Open the corrected file under **Your imports** or upload the exact same
   bytes. If both files have the same name, upload the corrected one again.
   This opens its saved review, even after a restart. Use **Open latest
   review** if shown. The original reviewer with import permission can
   choose **Review again** on the latest completed or undone Zendesk upload.
   This prepares a separate plan. For an obsolete, unapproved review use
   **Discard review** first and upload again. You can keep the file in its
   original order.
5. Check **Ticket contents**, every refusal and the other tickets you expect
   back. If the conflict remains, that ticket will still be skipped.
   Earlier approvals stay with the older plans. Only **Approve and import**
   on the new review brings in the records it accepts.
   A ticket absent from the file needs its own complete source and review.
   Erased records cannot be restored this way.
6. Check both the corrected and unchanged tickets in the Inbox again.
   **Newest message in this file** says where the file ends, in your browser's time
   zone. Tickets and replies written later in Zendesk are not in it. A review from
   before 0.4.160 does not say it until you choose **Review again**.
   **Inbox check** looks up numbers within your access. Finding the same
   number does not verify the words. Download a fresh workspace JSON export
   and check its `scope` and `exportedAt`. Match the conversation ID at the
   end of each open Inbox conversation’s URL to its `id` in the JSON. That
   ID can stay the same through an undo and reimport. Compare `messages`
   and `privateNotes` separately. Private notes are listed by ID.
   Use `createdAt` for timing and `source` to distinguish imported notes from
   local work. Previously saved exports stay as they were when downloaded.

**An agent’s later Zendesk file works differently.** The review can refuse
just the changed comment while accepting subsequent replies and notes. For
example, a reply that used to say “Pine” can still say “Pine” here even if
the file says “Cedar” and the next reply is here. With the required access,
use `happytohelp.conversations.list` with `source_ticket_id`, then the returned
conversation `id` with `happytohelp.conversations.read` for messages and
`happytohelp.notes.read` for private notes. Check any paging or limits. If
notes are unavailable, their contents remain unverified. The agent’s
`happytohelp.conversations.export` omits untouched imported tickets. Use the
owner’s Reports download to check the whole workspace.

### Offline Zendesk account files

Already downloaded account files can be packed locally without a service token:

```sh
node scripts/pack-zendesk-offline.mjs local-manifest.json > synthetic-hh-move.ndjson
```

Upload the resulting file through **Move in → Zendesk → Upload and review**.
The packer reads local files only, makes no network requests and never writes
native state. The packer accepts tickets, users, organizations, ticket fields, groups, group memberships, macros, satisfaction ratings, Help Center categories, sections, articles, translations and subscriptions. It reads API collection objects, arrays and singular wrapped JSONL/NDJSON records. For a paginated API collection, list every file with its one-based `page` and total `pages`. Use a distinct `collection` name for separate paginated lists of the same kind. Include every audit and metric page as well. Each intermediate page must declare more results and the last must be terminal. Keep an empty terminal cursor page for comments. Supplied comment pages must account for the IDs and fields already present on the ticket. Comment pages also need the ticket ID and completeness declaration shown below. A ZIP can go straight to Move in when it meets the [upload requirements](#upload-zendesk-files), including the related people and group records.

The manifest is local packing metadata, not a Zendesk export schema. Paths are
relative to its directory; absolute paths, parent traversal, symlinks and files
outside that directory are refused. For example:

```json
{
  "format": "happytohelp-zendesk-offline-v1",
  "files": [
    {"kind":"ticket","path":"tickets.json"},
    {"kind":"user","path":"users.json"},
    {"kind":"organization","path":"organizations.json"},
    {"kind":"comments","path":"comments-1001.json","ticket_id":1001,"complete":true,"page":1,"pages":1},
    {"kind":"metrics","path":"metrics.json"},
    {"kind":"audits","path":"audits.json"}
  ],
  "attachments": [
    {"ticket_id":1001,"comment_id":101,"attachment_id":501,"path":"bytes/receipt.txt","size":5,"sha256":"2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"}
  ]
}
```

Here the local file contains exactly `hello`. Its corresponding Zendesk comment
attachment must have `id:501`, `file_name`, `content_type` and `size:5`. Zendesk's
`content_url` is metadata, never a download instruction. Duplicate filenames are
fine; attachment IDs and local paths must have exactly one owner. The packer removes attachment download URLs entirely, including path-based
access tokens, and strips user information, queries and fragments from other
URL values before output; direct uploads with
credential-bearing links are refused before custody. Direct Zendesk attachment
URL metadata with any query, fragment or credential path is refused as well; pack it locally to
strip those access-bearing parts first. Original local files are not
uploaded by this command. Preserve them privately yourself when appropriate.

Comments files hold a `comments` array (or an array of comments), associated with
the manifest's explicit `ticket_id`. Supply every page, numbered from 1 through
`pages`, each marked `complete:true` only after reconciling it; a non-null
`next_page`, a missing page, source `comments_truncated`/`comments_incomplete`,
or a mismatched `comment_count` makes the ticket visibly incomplete and rejects
it in review. Supplied comments replace the ticket's embedded array. Without a
separate file, the embedded complete array remains supported. A description
never replaces missing comments. Identical repeated tickets reach the mounted review as exact repeated records and are counted once; differing
copies require correction before packing. Conflicting IDs in direct uploads
remain source-located review rejections.

Metric files hold `ticket_metric_events`; audit files hold `audits`. Each record
joins by its original `ticket_id`; for a per-ticket response that omits it, set
`ticket_id` on that manifest file. Empty event files can declare that ticket ID
to distinguish supplied-empty from missing history. Event IDs, instance IDs,
metric names, timestamps, audit status transitions, source targets and supplied
elapsed units remain inert private history. Unknown event types stay labeled as
unsupported. Privacy/redaction audit events are unsupported and refuse the ticket. Use a
separately reconciled supported conversation export; old text is never treated
as the redacted version.
Missing files stay unavailable; current status never supplies an invented SLA
result. Staff with current ticket access open **Details → Summary → Imported
status and SLA history**. Customers cannot read this private history.

Packing enrichments live only under a ticket's `_offline` object, identified by
`format:happytohelp-zendesk-offline-v1`: `attachments` binds `attachment_id`,
`comment_id`, relative `path`, `sha256` and canonical `base64`; `history` declares
`metrics` and `audits` as `missing` or `supplied`; `metric_events` and `audits`
carry the supplied history. These are explicit local packing fields, never
required fields in an untouched Zendesk export. The review identifies packed
file/row/pointer and source ticket ID. Where the packer read a record is not part
of the record: a person, organization or ticket repeated unchanged in a later
packed file is the same source and imports as unchanged. A person, organization or
ticket field that really changed is kept as imported and listed under `unmapped` as
`source_changed_kept_as_imported`; its tickets and messages come in. The door shows the first
import's original file locations in the ticket history. The locations and
earlier packs' removed-link counts stay outside the source digest. The exact
packed bytes bind the reviewed fingerprint.

Supplied bytes use the existing native media store and access rules, at most
48 KiB per file and 20 supplied files per ticket. Public comments keep public
attachments; internal notes keep teammate-only attachments. Types and bounds
match Freshdesk. URL-only attachments are visible omissions, never binary
successes. Digest, size or ownership mismatches reject the entire ticket before
native effects. Inert history is part of the native adapter's guarded
`move_in_origins.source_json`, its plans, repeat/undo and portable database;
there is no separate history store. Erasure removes the affected custody and
bytes and keeps source-identity replay fences.

Keep each packed upload and its decoded input within 2 MiB, each ticket with its
history and bytes within 960 KiB, and source plus derived records within 5,000.
Larger exports need several files of complete tickets, each including
their users, organizations, field definitions and relevant history.
`scripts/split-zendesk-export.mjs` makes them. Do not split
one ticket's conversation across independent imports. A complete ticket beyond
960 KiB cannot be imported by this bounded slice. Full configuration fidelity,
shared M3 opt-in/Business grants/catch-up transport, signed real-export
qualification, other vendors and final live cutover remain unproved.

## Cutover

**Settings → Cutover** (linked from Move in) is where a workspace records switching each source over: **Zendesk**, **Legacy HappyToHelp**, the **Email route** and the **Website widget**. The switch itself happens in your own tools, made by you or by your agent. Cutover only keeps the record, so nobody keeps notes anywhere else, and it calls nothing: reading it sends no request to any provider, queues no job and sends no mail. A workspace owner or admin can open it, and so can a custom role that holds the data import permission; the Agent role and collaborators cannot.

Each source shows where it stands: **With the old tool** (before any step), **Switched here** (this workspace takes the work) or **Old tool retired** (the old tool takes no more of it). The state is the newest recorded step's. Under it are the live counts, read from this workspace's own records each time the page loads, and every recorded step, newest first: what changed, when and by whom, the check result with its detail, and how to undo it.

- **Zendesk** counts the conversations Move in imported from Zendesk that are still in the workspace (uploads and pulls, so an undone import drops out), and names when the newest applied pull finished with the tickets and replies it imported.
- **Legacy HappyToHelp** counts the conversations a legacy import mapped into the workspace and names when the newest completed legacy sweep that carried them finished.
- **Email route** counts mail delivered into the workspace, and **Website widget** the conversations a visitor started through the widget and wrote in. Both count from the latest of the last Zendesk pull, the last legacy sweep and that source's own newest step. A source with none of these counts from the start. Mail and widget conversations that arrive after a switch are the sign that work is reaching this workspace; arrivals that keep landing at the old tool show there instead.

**Record a step** opens a short form: the source, the state after the step, what changed, how to undo it, the check result (passed, failed or not run) and its detail. An agent records the same step with `POST /api/move-in/projects/PROJECT_ID/cutover/steps`, signed in as an owner or admin as it does for a Zendesk pull:

```json
{"source":"email","state":"seed","change":"Pointed the support address at this workspace.","undo":"Point it back at the old mailbox.","check":{"result":"passed","detail":"A test message arrived here."}}
```

`change` and `undo` are required text of at most 2,000 characters, and `check.detail` is optional. The server records the time and the signed-in member; the request cannot set them. A step is never edited or deleted. To undo a switch, record a newer step (for example `"state":"incumbent"` with what was restored): the source's state follows the newest step. Each recorded step also writes one event to the security log. `GET /api/move-in/projects/PROJECT_ID/cutover` returns the four sources exactly as the page shows them. See [the API guide](api.md#move-in-zendesk-connection-and-pull).

## Intercom

The simplest route needs only an Intercom access token: **Settings → Workspace →
Move in → Intercom** shows a Terminal script that reads every conversation and
its contacts from the [Conversations API](https://developers.intercom.com/docs/references/rest-api/api.intercom.io/conversations/conversation)
(`Intercom-Version: 2.16`) and writes `intercom-move-in-1.jsonl`, `-2` and so
on, 25 conversations each, with each conversation's contacts on lines before
it. A conversation with more than 500 parts is longer than the API returns at
once; its count no longer matches its parts and the review lists it as rejected.

Use the [conversation cloud export](https://www.intercom.com/help/en/articles/7029721-export-conversations-data-to-amazon-s3) configured for Data API **2.16**, in JSON or JSONL. The reader also accepts a top-level JSON array and convenience `contacts`/`conversations` arrays. ZIP may package these files and separate API supplements. Reporting CSV, macro-content CSV, PDF, text and NDJSON are unsupported.

Include [Contacts API](https://developers.intercom.com/docs/references/rest-api/api.intercom.io/contacts) records for the single contact referenced by each conversation. A contact needs its original ID and Unix creation time. A visitor who never left an email address comes across as a contact without one: their conversations can be read here, and no mail can reach them. An address that is not a valid email is rejected. Conversation channel must be explicit in `channel.initial` (`email` or `messenger`), state must be `open`, `closed` or `snoozed`, and the conversation parts must be complete. When supplied, `conversation_parts.total_count` must be a nonnegative safe integer exactly equal to the supplied parts array length; malformed counts and mismatches are rejected. Comments become visible messages; notes remain private. The words a customer reopened a conversation with, a quick reply they pressed and the words a teammate closed it with are visible messages too; Intercom keeps them on `open`, `quick_reply` and `close` parts. A message that had a file names it, because files stay in Intercom. Source authors retain their exported type and identity. Contact tags remain contact metadata; conversation tags become workspace tags. Duplicate contact or conversation IDs are reported as conflicts.

The initial conversation source has no documented message creation timestamp. Its displayed time is explicitly **conversation creation time**, with the original message timestamp recorded as unavailable. Part timestamps remain their original Unix timestamps. No message timestamp is fabricated.

Separate documented supplements are supported:

- [Macros 2.16](https://developers.intercom.com/docs/references/rest-api/api.intercom.io/macros/macro): `type: "macro"`, `id`, `name`, body, ISO8601 creation/update strings, `visible_to: "everyone"`, and an `available_on` list containing `inbox`. Team-restricted macros are rejected. Both original HTML and plain text are inspected before conversion. Dynamic placeholders, including XML-like `<attribute>` elements and their fallback values, are rejected explicitly because native saved replies cannot preserve their behavior. The API's `{type:"list",data:[...]}` envelope is accepted. Unsupported sibling collections and unknown fields receive source-located omissions; their records count in the review.
- [Articles](https://developers.intercom.com/docs/references/rest-api/api.intercom.io/articles): `type: "article"`, source ID, title, body, Unix creation/update times and explicit `state: "published"` or `"draft"`. Unsupported audience restrictions are rejected. Publication state is preserved. HTML is converted to native Markdown; a provided article `body_markdown` is preserved.

While Intercom is still in use, the company's own agent brings what is written there after the import. It sends the changed conversations again, whole and with their contacts, through `happytohelp.import.upload` and `import.plan` with `vendor: "intercom"`. Each new message and note comes in once, in order and with its own time, and nothing is mailed. A conversation nobody touched here takes its state from Intercom, and one whose customer wrote again waits for an answer. What somebody changed here stays. A conversation that says nothing new adds nothing; Intercom signs a new link to the same file in every copy, and that is no change. If one new message cannot come in, none of that conversation does, and the review says why. On the page a conversation comes in once: a changed copy is refused there as `source_changed_conflict`.

Conversation exports do not establish that contacts, macros or articles are included automatically. Obtain the appropriate supplemental records through their documented APIs and permissions.

## Freshdesk

Choose **Freshdesk** in Move in. The page gives a script that uses the [Freshdesk API v2](https://developers.freshdesk.com/api/) with your API key (your profile picture, **Profile settings**, **Your API Key**). Moving everything needs the key of an administrator: Freshdesk lists your agents and saved replies only for one, and the script stops where it is refused. It writes `freshdesk-move-in-1.ndjson`, `-2` and so on, 50 tickets each, plus `freshdesk-move-in-saved-replies.ndjson`. Upload them one at a time.

Each line is one Freshdesk object in a singular wrapper: `{"ticket":{...}}`, `{"contact":{...}}`, `{"agent":{...}}` or `{"canned_response":{...}}`. A ticket is the [View a Ticket](https://developers.freshdesk.com/api/#view_a_ticket) response (the script adds `include=stats`) with a `conversations` array holding every page of [List All Conversations of a Ticket](https://developers.freshdesk.com/api/#list_all_ticket_notes). Include the contact for each requester and customer reply, and the agent for each agent reply or note; the script does both.

The company's own agent can bring in the same files without the page. It writes them as described here, uploads each with `happytohelp.import.upload` and `vendor: "freshdesk"`, then uses `import.plan`, `import.apply`, `import.status` and `import.undo` with the same vendor. The review and its limits are the page's. HappyToHelp never signs in to Freshdesk: the agent reads Freshdesk with its own access. A later file of the agent's may name a customer an earlier one brought in: a card that changed in Freshdesk since stays as imported, and the new tickets join it. A ticket that went on in Freshdesk may come again in a later file of the agent's, whole and with its contacts and agents: each new message and note comes in once, in order, and nothing is mailed. A ticket nobody touched here takes its state from Freshdesk, and one whose customer wrote again waits for an answer. What somebody changed here stays. If one new message cannot come in, none of that ticket's news does, and the review says why. A file on a new message stays in Freshdesk, and the message names it. On the page a changed ticket is refused as `source_changed_conflict`.

- The ticket description becomes the first message, from the requester, at the ticket's creation time. An outbound-email ticket (`source` 10) was written by an agent Freshdesk does not record, so that first message has no named author.
- Public replies become messages; private notes (`private: true`) stay private notes. Messages keep their original times and authors.
- Resolved (4) and closed (5) tickets, and spam, land closed. The closing time is `stats.closed_at` or `stats.resolved_at`, else the ticket's last update. Open (2), pending (3) and custom statuses stay open. Assignment is not activated.
- Agents stay as the authors of their messages and get no access. Freshdesk turns an agent who left into a contact; their answers and notes (`incoming: false`) still show as the team's. A contact keeps its `phone`, or its `mobile` when it has no phone. Contacts need a valid email; extra addresses (`other_emails`) are kept for erasure matching but not imported.
- Canned responses visible to all agents (`visibility` 0) become saved replies. Personal or group responses, and responses with placeholders such as `{{ticket.requester.name}}`, are rejected.
- Metadata-only attachments keep their names and sizes in your original file; the files themselves stay in Freshdesk. Freshdesk's attachment and avatar links contain signed keys, which an import must not keep, so the script removes them and an upload that still has one is refused with its line. The script also leaves out email address lists (to, cc, from) and empty custom fields; other custom fields stay in your original file.

### Explicitly supplied Freshdesk attachment bytes

In the singular-wrapped Freshdesk NDJSON format above, add `base64` and `sha256` to each attachment object in the ticket's `attachments` array or a conversation part's `attachments` array. Supply the bytes yourself; the importer never downloads a URL. The export script does not fetch attachment bytes. For example, the UTF-8 bytes `hello` are:

```json
{"id":80,"name":"receipt.txt","content_type":"text/plain","size":5,"base64":"aGVsbG8=","sha256":"2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"}
```

Use nonempty canonical padded base64, the exact byte size, and a lowercase SHA-256 digest. Each attachment is at most 48 KiB and each ticket has at most 20 supplied attachments across all messages and notes. Existing 960 KiB record and 2 MiB upload limits also apply. Supported types are plain text, PDF, PNG, JPEG, GIF and WebP. An invalid size, digest, filename, type or duplicate attachment ID rejects the whole ticket in review; metadata without supplied bytes remains an explicit omission.

Review shows filenames, digests and the source visibility before approval. Ticket-level attachments belong to the opening message; public conversation-part attachments belong to that message; private attachments belong to that private note. Private-note attachments are available only to teammates with ticket access, never to customer sessions. Small imported payloads are retained in native database storage with the media row, inside the same guarded transaction as their owning message or note. Resume and repeat preserve that ownership. Undo removes unchanged attachment rows and bytes together; any later native attachment edit stops undo. Contact erasure removes the payloads and import custody and fences replay. This bounded format does not establish other-vendor attachments, live cutover or outbound attachment delivery.

- Deleted tickets and contacts are rejected. Help articles come across with **Knowledge → Import → Freshdesk**.

```json
{"contact":{"id":7,"name":"Ada Customer","email":"ada@example.com","active":true,"created_at":"2024-01-02T09:00:00Z","updated_at":"2024-01-02T09:00:00Z"}}
{"agent":{"id":900,"contact":{"name":"Sam Agent","email":"sam@example.com","created_at":"2024-01-01T00:00:00Z","updated_at":"2024-01-01T00:00:00Z"},"created_at":"2024-01-01T00:00:00Z","updated_at":"2024-01-01T00:00:00Z"}}
{"ticket":{"id":5001,"subject":"Refund question","description":"<div>Where is my refund?</div>","status":4,"priority":1,"source":1,"requester_id":7,"tags":["billing"],"stats":{"resolved_at":"2024-01-02T09:30:00Z"},"created_at":"2024-01-02T09:01:00Z","updated_at":"2024-01-02T09:40:00Z","conversations":[{"id":50012,"body":"<p>Refund sent.</p>","incoming":false,"private":false,"user_id":900,"created_at":"2024-01-02T09:10:00Z","updated_at":"2024-01-02T09:10:00Z"}]}}
```

## Tags, repeat imports and undo

Imported tags appear on inbox rows and in the conversation's **Ticket → Summary → Tags**. Add or remove tags there, and use **Filter conversations by tag** in a workspace inbox. Tag names are unique within a workspace. A tag in another workspace cannot be attached or used as a filter.

A rejected record creates no new claim on its source ID. An earlier import can still hold that ID, including some older imports that retained IDs for rejected records. Correct file errors and upload a new file. A conflicting change to an existing record requires review.

Uploading the identical completed export again opens its saved review without changing application rows or import bookkeeping. The report describes the previous decision. An earlier undo can have removed records that the plan listed. For a Zendesk file, [review the same upload again](#recover-a-corrected-zendesk-upload) to check what can be brought in now. Each new review needs its own approval.

D1 platform read metadata can still change. Under the owner decision of 2026-10-09, repeat and undo compare exact business state; only platform counters/sequences, audit and import journals are excluded. Changed source records, deleted imported targets and native target collisions are shown as conflicts for review. Native deletion is preserved. Applying a review checks the complete reviewed contact identity set again inside each publishing transaction, including case-insensitive email matches and intervening native identity changes; a collision stops publication until it is resolved. A collision present before the first publishing transaction prevents initial publication. If a collision arrives between committed batches, the refused transaction publishes nothing and the report retains the exact committed progress. Resume rechecks the conflict; **Undo whole import** can reverse unchanged records from a stopped import while preserving the competing native contact. Current target contents are also checked atomically.

**Discard review** removes a review nobody approved: its staged records, identity index, private files and the import itself go, and nothing is written to the workspace, so the same file can be uploaded and reviewed again. Only a Ready review that was never approved can be discarded. An applied import keeps its history, and a pulled batch belongs to its Zendesk pull. An interrupted discard stays listed as Discarding until it is discarded again. The security log records each discard.

**Undo whole import** reverses the entire import in reverse dependency order. It can remove every unchanged conversation created by the import, including unrelated tickets and their notes. Another completed file listing the same records does not protect them. Keep the full source files and review the recorded changes. Do not undo live work to replace a single ticket. Original files and provenance remain available in the private import journal. A later native edit, note, or reference from another conversation blocks reversal with a conflict and is preserved; undo does not overwrite it. When undo stops, its report names up to twenty conflicting records and counts any others. Keep later work and access in place. **Resume undo** continues the reversal and can remove more records. There is no “skip conflicts” action. The progress counts describe only committed reversals. Opening history does not block undo: read markers for removed imported conversations are removed with them. Pre-existing native records and their read markers remain intact.

Contact erasure takes precedence over import custody. If an archive contains the erased contact, its original bytes, staged records and import journal are removed. This also applies to ordinary native contacts when staged source identities match a known email or external identity, including records rejected during review. Embedded source-author email aliases are indexed too. Malformed identity fields, malformed contact collections and unknown or opaque source fields make the identity index incomplete. Every whole value in those fields is hashed into a private index, so erasure removes such an import only when it holds the erased contact's email, external ID or source ID, or a known alias, and leaves other people's imports in place. Erasure retains the original identity and its complete known alias closure in its first transaction. If a native identity changed before that transaction, a bounded retry retains both snapshots; it also fences any identity seen after the committed transaction. Interrupted erasure keeps these hash-only fences, and concurrent native updates cannot overwrite the erasure state. After an erasure, an upload with an incomplete identity index is refused rather than retaining source bytes whose identity cannot be checked. Because a mixed archive is indivisible, that whole import and any import journals depending on its reused decisions become **Source erased** and cannot be resumed, replayed or undone. Other native records from that import remain in the workspace. The retained artifact digest prevents replay of the erased file. Hash-only identity fences also prevent differently packaged or changed exports from restoring a known erased source identity, requester or author. No erased email, external ID or source ID is stored as plaintext in those fences. Uploads index these identities before private custody is admitted. This admission scan shares the 2 MiB expanded-byte, 5,000-position and 960 KiB per-record limits; unsupported semantic identity shapes mark the index incomplete, while any exceeded structural or identity scan limit refuses upload before custody. Structural indexing refuses the upload when its position budget is reached. Identity extraction permits at most 4,096 schema nodes per record, 200,000 per upload, 40,000 identity hashes and 20,000 distinct identity links. Its 128 field diagnostics plus one truncation notice are a separate presentation budget: all understood aliases are indexed even after that notice. The upload route measures separately from the queued parser and remains subject to local capacity checks; local request duration does not establish hosted CPU usage. The route checks the identity fence atomically when recording the upload. Each object uses a unique opaque conditional write reservation so an in-flight writer cannot restore content after erasure deletes its key. If an upload is interrupted before it reaches background processing, upload the same file again to finish that reserved upload.

## Evidence and limitations

Records with an explicit type keep that meaning even when additional fields
have collection names or an unknown envelope property contains the record.
The original kind, ID, payload and native mapping survive such a parent; the
unsupported parent is reported at its source position. Conflicting record/list declarations, malformed record
discriminators and ambiguous wrappers are refused with a source location before
any private file or import is saved. JSON, JSONL and ZIP packaging use the same
record classification for review and erasure protection. Unknown envelope
containers that hide an explicit record under additional object or array layers
are refused as a whole at that container. Unwrap those records into a documented
collection. The bounded structural check examines discriminator keys, never
searches message text for identities, and preserves the payload boundary of an
identified record.

The [source-structure and erasure reference](moving-in-shapes.md) lists the
understood nested containers, nullable fields, opaque values and bounded audit
behavior. Field diagnostics carry the physical record line and exact JSON
pointer, including fields on rejected records. Unsupported structural content
cannot claim a complete custody index merely because its enclosing record maps.

These readers, including Freshdesk, have synthetic fixture coverage. The committed deterministic generator provides separate clean and malformed/duplicate 1,000-conversation corpora for each vendor. The capacity harness exercises upload, reviewed import, repeat and native undo in the native local Worker/D1/R2 runtime. It retains full ordered table snapshots and separately measures the protected D1 read counter. Repeat and undo must preserve exact business state, including private notes, tags, source-linked content and all other imported business rows. Only named platform counters/sequences, audit and import journals are excluded. Hash receipts cover those full ordered business snapshots; synthetic credential material is not written to evidence. Sampled used JavaScript heap peaks remain below 128 MiB after bounded child processing; the test records all available numeric isolate memory fields. These samples can miss peaks and do not measure total Worker memory. Local workerd does not enforce the deployed isolate memory limit, so this does not establish hosted memory acceptance. Real customer exports have not been supplied; this is documented-format, synthetic-only validation. It is not a claim of verified compatibility with every export variation.

The reader behavior is based on the pinned Lily Zendesk parser (`d24f3f7`) and Beacon Intercom parser (`fa1846b`), supplemented by the official API documents linked above. The shared import engine is copied byte-for-byte from the Base revision and paths recorded in `edition.json`; the product supplies its readers, native mappings, authority checks and UI. The selected D1 dependency closure excludes optional Node SQLite and HTTP-reader implementations.

Older originals from before the admission audit are reindexed from their actual private bytes before erasure removes them. At most two originals are checked per erasure request; a continuation response asks the owner to repeat erasure when more remain. The migration preserves native rows and conservatively clears old completeness claims. If an old original is missing, corrupted or outside the bounded audit, native erasure still completes and removes its custody. Future imports of that format in that workspace are then refused because the destroyed original cannot establish its missing aliases. This compatibility restriction applies only to unprocessable pre-audit custody; new uploads cannot enter that state.

The platform admission index's `move_in_contact_keys.email_digest` is lazy,
derived memoization. Business equality retains its exact project/contact links
and independently validates each populated digest against the native email;
NULL-to-correct-digest does not change business state. The contact row, email,
identity and every source/business link remain in the equality comparison.

The 9 October Base refresh requires additive migration
`118_import_kit_runtime.sql` before starting the updated Worker. Preserve the
previous 50 migration files and back up journals, identity tombstones and private
source objects together. This supplies the current official runtime dependency
schema; it does not expose new streaming or staging import workflows.

## Help Scout Inbox v2 and Docs v1

Choose **Help Scout Inbox v2 + Docs v1** in Move in. Upload unmodified API response
bodies in a JSON file, a JSON array, one response per JSONL line, or a ZIP of those
files. A convenience JSON object may group responses as
`{"responses":[...],"articleDrafts":[...]}`. The `articleDrafts` group holds the
original `{ "article": {...} }` responses fetched with `draft=true`; these bodies
are retained privately and never replace a published article. The alternative
`conversations`, `customers`, `tags`, `collections`, `categories`, `articles`
(list summaries), `threadPages`, and `articleDetails` arrays hold their named
records/responses. These are packaging conventions, not claimed provider exports.
All grouping uses the same syntax, identity and size admission checks.

Inbox accepts [v2 conversation lists and direct conversation details](https://developer.helpscout.com/mailbox-api/endpoints/conversations/get/),
[customer details](https://developer.helpscout.com/mailbox-api/endpoints/customers/get/),
[tag lists](https://developer.helpscout.com/mailbox-api/endpoints/tags/list/), and
[per-conversation thread-list responses](https://developer.helpscout.com/mailbox-api/endpoints/conversations/threads/list/).
HAL lists use `_embedded`, `page` and `_links`. Fetch conversations with the
intended mailbox and `status=all`, retain every page and its scope, and include
customer details with `_embedded.emails[].value`. One customer email is required
for a native contact; additional emails are identity-indexed but an ambiguous
native contact is rejected. Inline `primaryCustomer.email` alone is not a
customer detail. The v2 users list includes pending invitations and does not establish effective permissions or inbox access. Supplied staff rows are shown as held, and historical staff authorship carries. The move sends no invitations.

Each conversation requires every separate thread-list page with original
`page.number`, `size`, `totalElements`, `totalPages`, and `_links.self.href` under
`https://api.helpscout.net/v2/conversations/{id}/threads` with or without a final slash. Intermediate pages need
the correct `next` link; the terminal page must have no `next`. Page numbers,
counts and distinct thread IDs must reconcile. The conversation's `threads`
count reconciles **published non-note threads only**. It cannot prove note or
draft coverage. Bare `_embedded.threads` arrays, truncated embedded chats,
`preview`, missing bodies, missing pages, and custom `complete:true` flags cannot
establish complete history. Inbox v3 is not selected by this format.

Published customer messages and replies become native messages; published
`type:note` threads become private notes. `draft`, `bounced`, `hidden`, `review`
and `underreview` threads are explicitly omitted from native sent history.
Unknown states and unsupported public thread kinds reject the conversation;
line-item events remain metadata. Attachments retain metadata, not downloaded
bytes. A thread's `savedReplyId` is only a reference: this format does **not**
claim to import saved replies. Unsupported fields and records appear in review.

Docs accepts [collection](https://developer.helpscout.com/docs-api/collections/list/)
and [category](https://developer.helpscout.com/docs-api/categories/list/) list
responses `{collections|categories:{page,pages,count,items}}`, abbreviated article
lists, and [article details](https://developer.helpscout.com/docs-api/articles/get/)
`{article:{...}}`. Exhaust each list's pages; counts and IDs must reconcile.
Collect article lists by collection to avoid overlapping category inventories.
A list summary without `text` is metadata only; include each article's body
detail, collection and every referenced category. Collections become native root
categories, their categories become children, and article/category links are
preserved. Site IDs, provider sorting options and other unrepresented fields
remain source provenance. Explicit private ancestry becomes unpublished native
categories and draft articles. Missing/unknown visibility or status rejects
publication. `notpublished` stays draft. Because a Docs detail body does not
identify the request's `draft` flag, `hasDraft:true` is ambiguous and is imported
only as a draft, even when its status says `published`. Keep separately fetched
draft bodies in `articleDrafts`; they never enter the public help center.

List counts establish only that the supplied scoped pages reconcile; they do
not prove provider permissions, snapshot consistency, inaccessible history or
site-wide completeness. Real account compatibility remains unverified: tests
use documented, synthetic API bodies only. The existing 1,000-conversation
capacity command now includes Help Scout under the same byte, heap, request,
statement, exact repeat and whole-import undo checks as the other formats.

Migration `121_move_in_categories.sql` narrows category deletion freshness to
articles linked to the affected category or descendants, and removes the
blanket article revision bump for inserting a new category. Existing article
foreign keys cannot refer to a category before it exists. This preserves exact
unrelated article state during reviewed category import and undo; category
updates continue to invalidate their existing publication evidence. Every publication batch rechecks already-created category fields against the
reviewed snapshot inside the transaction, so an intervening native privacy edit
stops remaining articles. Later native articles or child categories referencing
an imported category block whole-import
undo rather than losing those edits.


### Configuration and lifecycle mapping

A Zendesk file can also contain singular `group`, `view`, `schedule`, `trigger` and `automation` records. Include complete original timestamps. Groups import without members or a new default. Views with supported all-conditions import privately for the importing admin. Schedules retain supported weekly intervals, timezone and explicit holiday date ranges but start inactive. Supported triggers and hourly automations become native drafts: review the per-item changes, open their native settings from the import report, preview, then publish explicitly. Unsupported rule conditions or actions set the whole rule aside; a missing condition is never dropped to broaden a rule. Native rules process new journal events, and hourly automations run once per matching ticket episode. Broader SLA policies, memberships, defaults, brands and other vendors’ configuration equivalents remain incomplete.

New imports retain their explicit lifecycle and channel. Zendesk/Freshdesk distinguish final Closed from Solved; Help Scout/Intercom use a reopenable Closed state, which maps to native Solved. Historical owners are not granted native access or activated. Existing imported records are not rewritten when this mapping changes: a changed mapping meeting earlier native state remains a review conflict.

After import, review the ownership page and explicitly map the recorded historical owners and groups to current workspace members and groups. The chosen owner must still belong to the chosen group when activation applies; changed import authority or membership requires a fresh review. Activation preserves the requester and lifecycle, grants no historical staff access and sends no notifications. Help Scout records one assignee, either a user or a team, so its source does not provide both assignments on one ticket. Older imports without assignment snapshots remain unactivated; historical ownership is never guessed.


### Bounded Zendesk SLA policies

Upload a singular `sla_policy` wrapper alongside its singular `schedule` record.
This slice accepts exactly one `policy_metrics` entry: `metric` is
`first_reply_time`, `business_hours` is `true`, `target` is positive business
minutes, and `priority` is explicitly `low`, `normal`, `high` or `urgent`.
Other priorities receive no commitment from this policy. The source `filter` must have
empty `any` and either empty `all` or only matching `priority is` conditions.
Extra metrics, other conditions, unknown semantics and conflicting schedules
reject the entire policy; no condition or metric is discarded to widen scope.

Zendesk policy exports do not establish a calendar association. After reviewing
the source schedule, the importing admin must add `move_in_schedule_id` with
that schedule's source ID to the policy payload. This is a Move in annotation,
not a Zendesk API field. The schedule must be present and supported in the same
upload. Review the named association and priority in the upload preview before
approving. No account default or calendar is inferred.

For example, alongside schedule 501, a policy payload can contain:

```json
{"sla_policy":{"id":502,"title":"Normal first response","position":0,"created_at":"2024-01-01T00:00:00Z","updated_at":"2024-01-02T00:00:00Z","filter":{"all":[],"any":[]},"move_in_schedule_id":501,"policy_metrics":[{"priority":"normal","metric":"first_reply_time","target":120,"business_hours":true}]}}
```

Both records arrive inactive. The review and report link to native SLA settings.
Review native order (the first matching active policy wins), timezone, holidays,
priority and pauses before activating the calendar and then the policy.
Native pending status pauses the clock; on-hold does not pause this imported
subset. Approaching alerts, unattended escalation and backup recipients are not
configured by the import. Imported historical tickets never acquire SLA clocks
or alerts, including after activation. These stated native semantics do not
claim full Zendesk equivalence. On a test ticket, compare its first-response
deadline with a hand calculation before using the policy for live work.

A second identical import is a no-op. Undo removes an unchanged imported policy
before its calendar. Native edits or activation preserve the policy; a calendar
referenced by a remaining policy is also preserved.

## Business import door

A Business-authorized installation can carry `RER_IMPORT_DOOR=on` with its
owner-claim trust and canonical owner email. Its first native owner claim opens
Business imports without an extra owner task. The claim's original live workspace
is bound on the server. Ordinary self-host leaves the variable unset; hosting
mode and a self-attested claim alone supply no authority. A genuinely linked,
claimed self-host installation needs the same Business-authorized trust and flag.
While imports are closed, every import tool answers `not_found` with a `reason`. It says
whether the installation does not allow them, the workspace is not linked to Business or
the owner turned them off, and what opens them again.
The Business agent uses bearer-only file staging at
`POST /api/rer/agent-import/uploads` or `happytohelp.import.upload`. The installed MCP tools
`happytohelp.import.plan`, `happytohelp.import.apply`, `happytohelp.import.status`
and `happytohelp.import.undo` handle review and import. `happytohelp.import.reviews` lists the reviews nobody
approved: the agent's own never-applied plans and the acting person's Ready uploads
under **Your imports**. `happytohelp.import.discard` removes one by its ID under
the Business's destructive-action policy. It deletes that review's private source
files unless another plan still uses them. One source takes one import at a time: while a
review waits, `happytohelp.import.plan` refuses another file with
`namespace_has_pending_import`. The refusal names the review in the way as `planId`, and
`reason` says whether this agent can drop it with `happytohelp.import.discard`. The tools
operate in the Business-linked workspace and enforce its current policy at
commit. A policy configured to require a review still applies. An autonomous
move uses the reviewed fingerprint under the company’s standing authority.

A preview that fails changes nothing in the workspace. Repeat the call with the same
`idempotency_key` to run it again. If it gave no answer at all, the same key answers
`call_in_progress` for up to two minutes first. A preview that stopped while it was being
saved answers `plan_staging_interrupted_cancel_and_replan` with its `planId`: discard that
one, then upload the file again.

For an export from an older HappyToHelp workspace, the owner's agent stages it
itself with `happytohelp.import.legacy.stage`, one file per call: `manifest.json`
first, then each file the manifest lists. A file of up to 64 KiB can go inline
as base64. Any file can go as raw bytes in
`PUT /api/rer/agent-import/legacy/<manifestSha256>/<file>` with the door's own
bearer: `application/json` for the manifest (up to 2 MiB), otherwise
`application/octet-stream` (up to 4 MiB for a rows or context file and 16 MiB
for an object). The manifest's answer gives the number of files to stage.
AI usage history stays omitted, as in **Move in**. Each file goes through the
same checks as the owner's upload: its digest and size against the manifest,
one source workspace, row counts and the source secret policy. The file is then
held in this workspace's private custody. The policy and its audit see only the
file's name and digest. Staging approves nothing; a package the owner staged
under **Move in** works the same way. The agent then uses
`happytohelp.import.legacy.review` to read it,
`happytohelp.import.legacy.approve` to approve exactly that package,
`happytohelp.import.legacy.start` to start or resume its move-in and
`happytohelp.import.legacy.result` to follow it. Revoking the agent or its
consent, or stopping the Business, pauses the move-in at its next step.

The action-bound Base grant routes remain at
`POST /api/rer/import/{uploads,plan,apply,status,reconcile,undo,cancel,archive,restore-check}`.
Zendesk and Help Scout can use the same programmatic review and reversal limits
as the UI. Imports remain excluded from Reports. The move does not reconnect a
support channel or apply any draft automation.

The claimed owner can read or POST `{enabled, revokedKids?}` to
`/api/move-in/projects/:projectId/business-imports`. Admins and operators cannot
use this backend control. Closing the door returns grant requests to 404;
subsequent claims and sign-ins never reopen it. Key revocations persist. Restored
portable data starts with Business imports disabled and retains consumed grant nonces only as replay fences.
The existing owner/admin Move in upload, review, apply and undo doors remain.
The doors record nothing in Cutover: recording each switch of a source is a separate step by an owner or admin, in [Cutover](#cutover).

Well-formed Zendesk articles with boolean `draft` and an explicit restricted
`user_segment_id` or non-empty array `user_segment_ids` are **held back** with a
source-located reason. They count as unmapped/explained, never rejected or native
successes, and create no article, category, link, redirect, search or retrieval
content. Drafts remain drafts. Unknown/malformed audiences and all other existing
refusals remain rejections. A later public-to-restricted change is a conflict;
public content is never silently replaced. Live Help Center import is separate
and remains under KNOWLEDGE-002/MOVE-IN-002 custody.

Inbox search accepts the exact original Zendesk ticket ID, with or without `#`,
under the same workspace and ticket permissions as every other inbox query.
Erasure withdraws door upload, snapshot and archive custody and fences same or
corrected source identities. Workspace deletion also withdraws opaque door
custody. These are documented-format, synthetic-only behaviors; real exports,
Business stage rehearsal, signed receipts, catch-ups and live cutover remain
unqualified dependencies. `importers.json` therefore remains `importer_unverified`.

## Import a mailbox's history before switching live mail on

Run Edit Run fleet, 2026-11-17.

**Settings → Email → Add mailbox → Import history only** supports Gmail, Microsoft and IMAP without requesting send access or SMTP configuration. Select folders there and read them into an ordinary Move in review. Approve and undo here using the same current-owner authority, immutable custody and protection for later edits as other imports. Customers are unverified contacts, and replies from the mailbox’s own address or a teammate’s address appear as team replies from **Unknown source author**. Messages retain their source dates, grouped threads and supported attachment bytes. Mailbox history is tagged by provider and with its folder or label names, privately attributed to its mailbox, hidden from customers and excluded from Reports. Importing and undoing do not send notifications, run AI, create tasks, trigger workflows or start SLA clocks. Provider mail is only read, and the reader never schedules live inbound or later polls.

Overlapping folders and repeating the same selection add no duplicate messages. A changed copy of an already-held thread is preserved as imported and shown as a source conflict; this reader does not merge later replies into an imported thread. The current bounded reader can refuse large selections before custody, and Move in can refuse unsupported threads or attachments in the review. [Email setup](email.md#import-history-only) lists the actual bounds and permissions. This is synthetic fake-provider qualification, not a live account migration receipt.

When you are ready to receive and answer mail, **Turn on live mail** in the mailbox settings is a separate permission/configuration step. It does not change historical records into live conversations. Existing Inbox mail may then arrive as live tickets and start enabled rules, so inspect the Inbox before cutover. A technical person may need to update the OAuth app or SMTP installation settings; [the live-mail hand-off](email.md#turn-on-live-mail-later) explains what is needed.
