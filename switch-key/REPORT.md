# What the replay showed

80 events, 30 cases, 28 tickets. HappyToHelp served better in 5 cases, the old service in 6. In 14 it made no difference, and in 5 nobody can tell. `truth.json` has each case.

## What an owner would not expect

- **A second mail joins the open ticket, whatever it is about.** Good for the invoice asked twice (c06). Bad for "take away Joe's access today", which went under a VAT question and was called solved with it (c07).
- **Mail set aside tells nobody.** That hit a colleague's confirmation (c26) and a real customer (c28). Such mail is deleted after 14 days (read, not measured).
- **The nudge does not look at mail set aside or refused.** Orla and Wim were asked for answers that had already been sent.
- **"Solved" goes out even when nobody wrote a word** (c04, c30).
- **Every automatic mail is in English** (c15, c17).
- **At the weekend all three people are mailed at once**, since nobody is on the rota (c09, c18, c24).

## Faults, and the smallest cure

Files are in `src/modules/integrations/` unless a path is given.

1. **An answer written below the quoted mail is lost** (c27, refused with 400). `email-reply.ts:10` drops everything after "On … wrote:", and `inbound-service.ts:71` refuses the empty rest. With Email Routing the customer gets a bounce (read, not measured: `email-worker.ts`, `setReject`). Cure: when nothing is left, keep the lines below the quote that do not start with `>`.
2. **Late warnings to the team vanish on some tickets** (c29). A subject such as "Invoice from …" counts as automatic mail (`email-classification.ts:66`). `triggers/eligibility.ts:12` then stops every notice on that ticket, also those to staff, and the warning is still marked complete. Cure: apply that line only to mail for the customer.
3. **A colleague's answer is set aside without a word** (c26). `inbound-service.ts:157`. Cure: tell the ticket's teammate, and hold the nudge while such mail waits.
4. **"No more mail" is understood only in English** (c17). `src/modules/customers/asks-no-mail.ts`. Cure: add the plain forms in the languages the product offers.

## Five cases a dry run is most likely to get wrong

1. **c07**: it treats two Zendesk tickets as two tickets here, and misses that the urgent one is buried.
2. **c27**: it reads the full mail in the export and says HappyToHelp would have set the time zone.
3. **c26**: it sees Femi's answer in the thread and assumes HappyToHelp saw it too.
4. **c05 and c25**: it answers both with today's article. "Three" was right on 6 October, "five" on 26 October.
5. **c16 and c17**: it says both customers were left in peace. Only the one who wrote in English was.
