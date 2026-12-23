# A history with traps, and what HappyToHelp really does with it

Quillmoor is an invented company of three that sells a booking calendar to small studios. Its 80 events run from 5 October to 3 November 2026. The traps stand close together on purpose, so the share of hard cases says nothing about a real company.

## Run it on another commit

On Linux with a C compiler, in the root of the repository:

```
pnpm install --frozen-lockfile && pnpm run build:app && node switch-key/run.mjs
```

It takes about a minute and a half after the build. It starts the built Worker on empty local stores, moves its clock, loads `setup.json` through the owner's own routes, and plays the history. Only the mail provider and DNS are stand-ins. It prints every difference from `truth.json` and exits 1 if there is one. `node switch-key/run.mjs --write` writes `truth.json` anew: read the differences first.

## The files

| File | What it is |
| --- | --- |
| `history/main/neutral.json` | the 80 events in plain JSON, times with their zone |
| `history/main/zendesk/` | the same events as Zendesk gives them: `users.ndjson` and `tickets.ndjson` as in the account's JSON export, the rest as answers of its API |
| `history/nearly-empty/` | two events, in both forms |
| `history/broken/` | no address column, a repeated row, times without a zone, missing fields |
| `story.mjs`, `make.mjs` | the source of the histories, and what writes them. **A dry run must not read `story.mjs`, `cases.mjs`, `truth.json` or `REPORT.md`** |
| `setup.json`, `setup.mjs` | the setting: people, groups, rota, office hours, promised times, rules, channels |
| `cases.mjs` | what a person has to say about each case |

The Zendesk form leaves out what Zendesk leaves out: mail headers, the reason a thread was joined, and that one mail made both 210 and 211. The product's own Move in page takes the main export with all 31 tickets. The shapes follow the Zendesk samples in this repository. Zendesk's own pages could not be opened from the machine that wrote this, so check audits, suspended tickets, merges and chat against them before you rely on a rare field.

## Read truth.json

Each case has `old` (what the old service did), `new` (what HappyToHelp did), `better` (`old`, `new`, `same`, `unknown`) and `why`.

- `new` is **measured**. `lands` says where a message went: `new` ticket, `joined:` the ticket of that event, `held` for review, `refused`, `duplicate`. `mail_to_customer` and `mail_to_team` give every mail that left. No other mail left. `late_warnings_recorded` is what the product wrote down about late answers; one without a mail beside it reached nobody. `switch_on_page` is what the product's own page says of the message; it takes several messages in a row as one and shows the last.
- `better`, `why` and `judgement` are a person's **reading**. `would` lists the first steps a careful person accepts: `reply`, `act`, `hold` (give it to a person) or `none`.

People are held constant: a teammate does what the history says, at that time, on the ticket where HappyToHelp shows the message. Where it shows the message nowhere, the act is `not_possible`. No model key is set, so HappyToHelp writes no answers of its own, and no model was measured. The "away when nobody is online" notice is off, because nobody is ever online in a replay.

Timed work runs every 20 minutes in office hours here and every minute in real life. So a nudge or a late warning may be up to 20 minutes late, and the second person warned one round later. The comparison allows 30 minutes.

## Compare a dry run

Give it one of the histories and `setup.json`. Write its answer as below; leave out a field it does not answer. Then run `node switch-key/compare.mjs answer.json`.

```
{"events": {"e16": {"lands": "joined:e15", "would": "hold"}},
 "cases": {"c06": {"better": "new", "mail_to_customer": ["received", "answer", "solved"]}}}
```

Kinds of mail to a customer are `received`, `answer`, `solved` and `nudge`. The tool counts what is right in each field and lists what is wrong. Then read by hand:

1. Its words against `accept` and `wrong` in each case. A wrong one there weighs more than a wrong count.
2. The cases marked `unknown`. Saying "nobody can tell" is right there, and picking a winner is wrong.
3. Its report on the two small histories against `small`.
