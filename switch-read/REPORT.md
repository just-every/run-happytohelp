**No, an owner cannot decide on this dry run alone, also after the cures.** The worst untrue thing it said: it showed the owner a friendly answer to a customer who had written below the quoted mail. HappyToHelp refuses that mail and tells nobody, so no answer would ever have been written.

All people and companies here are invented. "Truth" is what the built Worker did. Who served better is a reading of it, made by an agent and not by a customer.

## Right and wrong, by verdict

| Truth | First run | After the cures | Eight new cases |
|---|---|---|---|
| Old service better | 5 of 6 | 4 of 6 | 2 of 2 |
| HappyToHelp better | 1 of 5 | 3 of 5 | 2 of 2 |
| Same | 10 of 14 | 12 of 14 | 2 of 3 |
| Nobody can tell | 1 of 5 | 4 of 5 | 1 of 1 |
| **All** | **17 of 30** | **23 of 30** | **7 of 8** |
| Where a message goes | 36 of 38 | 38 of 40 | 12 of 12 |
| Mails to the customer | 22 of 28 | 28 of 30 | 7 of 8 |

Another agent made each of the first two runs and saw neither the truth nor the other run. The second agent also took the eight cases, once.

Read the middle column with care. The rules were checked against the examination while they were written, and the guide's words on judging were written after its answers were known. The eight cases are the fairer test, but whoever made the cures also chose them and judged them. Their truth was fixed before the agent saw them.

"Old better" fell from 5 to 4. The first run had at least three of its five without the real reason: two lost answers and a missing receipt. The two missed now are spam cases.

The seven wrong verdicts after the cures:

- Three hang on spam. The export has no mail headers, so the agent could not know what is stopped.
- Two hang on what the dry run does not work out: the away message in a chat, and the mail to the team when nobody is free.
- Two are the agent's own reading: its answer instead of a teammate's wrong one, and an automatic reply that no longer opens a ticket.

## Causes and cures

| Cause | Place | Commit |
|---|---|---|
| "Nobody can tell" could not be said, so a winner was picked | `dry-run/cases.ts`, `report.ts` | 35c9c4df |
| A message handed to a person counted as an own answer that waits | `dry-run/report.ts` | eda41297 |
| Writing time stood beside the customer's real wait | `dry-run/report.ts` | e9f221f5 |
| Channel, and replies that always need the owner's yes, were unknown | `agent-door/switch-on-dry-run.ts` | 40ab5419 |
| **It never said what HappyToHelp itself does:** joins, sets aside, refuses, mails, warns | `dry-run/filing*.ts` | c07ae8e4 |
| It asked who had the better words, not who served better | guide, tool text, headline | 7fd464a7 |
| A mail with only a subject could not be given; "nobody can tell" counted as compared | `filing.ts`, `report.ts` | 219c7aec |

The main cure uses the live rules themselves. The spam mark and the due time of a time rule became functions that both sides call. The last cure came from the eight cases, after their one run, so it is not in their score.

In every run, all stored tables but the agent door's own books and the kept run were the same before and after, and nothing left the Worker.

## What an owner still cannot learn from it

- Whether real mail would be stopped as spam. A Zendesk export has no mail headers. Two of 41 messages came out wrong for this. The page says that nobody can tell.
- That a chat outside office hours gets an away message at once.
- Whether a warning or a reminder would have brought an answer sooner, or whether somebody was free that day.
- How soon the agent would really have answered, and what customers would have written back.
- Which copies go to people in copy. It says that there are some and does not list them.
- Whether a mail joins an open chat of the same address.
- What it costs.
- How much one verdict weighs. It counts messages, so one mishap can count twice.

HappyToHelp's own faults that this shows are reported and not mended here: answers below a quote are cut away, mail set aside tells nobody, a second matter is solved with the first, "Invoice from…" is taken for a program's mail.

## Not tried

- A real company's history, a real mail provider, a model key.
- Tickets imported first and then judged. Only events were given.
- Event rules that mail customers, and other channels than mail and chat. They are named as open, not worked out.
- A look at the page in a browser. The eight cases were rendered, and the text of four was read.
- The October history once more after the last cure. Its journey, and the eight cases, ran on it.
