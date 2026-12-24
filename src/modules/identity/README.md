# Identity

Hono routes for `/api/identity`: first-owner setup, login and sessions, invitation acceptance, password recovery,
self-service registration and widget sessions. Passwords are PBKDF2 hashes of 12 to 1024 characters
(`credentials.ts`); sessions, reset tokens, invitation tokens and verification tokens are stored only as SHA-256 hashes.

Local development uses a native rer dev v2 wrapper: open the private `RER_OPEN`
address after `RER_READY` to enter as the real owner through the checkout's key
gate. It retains native passwords, sessions, roles and prior owner data. The
wrapper is excluded from production output.

Preview's private `RER_OPEN` link signs in the native setup owner through
`/auth/owner-signin`. A hosted `rer signin` link uses the same route. GET and
HEAD only check the grant. A same-origin POST spends it once, within 15 minutes,
for the original owner and workspace at their current identity revision. The
native session follows the workspace's two-factor policy. Ordinary sign-in is
at `/login`, also reachable from the Business's `/signin` link.

**Open HappyToHelp** in the Business writes one row in `oa_business_opens` and posts
its token to `/auth/business-open`, with a statement signed by the key this
installation trusts. That page posts on to `/auth/owner-signin`, which starts the
owner's native session and spends the row, once and within a minute. No mail is
involved. The browser keeps the statement in `__Host-business-open-proof`, sealed with
`SESSION_SECRET` to that session; no table holds it. Every decision about an agent's
request checks it again, with the Business link, its owner and the key as they are
then. An Open without a statement signs in and proves nothing more. `HEAD` with
`RER-Business-Open: 1` says that this version takes an Open, and
`RER-Business-Open-Signed: 1` that a signed one counts now.
With a signed one, `RER-Business-Open-Approval: 1` says that the form may carry the id of
one waiting request in `approval`, and `RER-Business-Open-Destinations: outside-desk`
names the pages the statement may name in its member `destination`. The owner then lands
on `/projects/<his workspace>/outside-desk`, after the second factor where one is needed. The
page is chosen here from that name, never from an address. A statement that names another
page, or one beside `approval`, starts no session. Send the member only to an installation
that has just named it: one before 0.4.128 refuses a statement with a member it does not know.

Hosted `rer signin --as operator` uses the Base member confirmation page at
`/auth/confirm`. First confirmation creates an operator in the original
workspace and opens the Inbox. The native membership and identity epoch govern
subsequent links and the workspace's two-factor policy governs every session.

After sign-out, a browser that still holds this checkout’s local admission cookie
can use **Sign in as local owner** on the sign-in page. The action reuses the same
key-gated native entry, accepts only the configured loopback origin, and is absent
from production. A fresh browser still needs the private entry; no network-only
owner admission is added. A locally admitted owner can choose a password in
Profile → Security using the existing installation-custody step-up; all account
sessions are revoked after the change. Ordinary password and mailbox proof rules
remain unchanged.

Local visitor and teammate email is validated and suppressed with no message store,
viewer or external sending; the signed-out UI offers no local email request flow.

Public helpers for the signed-out pages:

- `GET /auth-options` (`options.ts`) returns `{setupRequired, registrationAvailable, recoveryAvailable}`. Registration
  needs `REGISTRATION_ENABLED=true`, an email provider and `APP_ORIGIN`, and stays closed until the first owner exists;
  recovery needs the provider and `APP_ORIGIN` (`availability.ts`, also the guard on `POST /register` and
  `POST /forgot-password`, which answer 503 when unavailable).
- `POST /link-status` (`link-status.ts`) takes `{kind: 'invitation' | 'reset' | 'verify-email', token}` and answers
  `missing`, `invalid`, `expired`, `used` or `valid` (with the workspace and email, and for invitations whether the
  invitee already has an account and which account is signed in). It consumes nothing and counts against no limit.

First-run setup (`setup.ts`) is one screen: email, password, the setup token only when the server needs one, and the website.
`POST /bootstrap` derives what is missing (`workspace-defaults.ts`: the workspace name from the public website or the company
email domain, the owner name from the email, a default colour), keeps explicit values as given, writes the `derived` marker
into the project settings, adds the workspace defaults from `management/provisioning` to the same batch, and then sends the
owner one welcome email (`welcome-email.ts`) through the durable send path under `welcome:<projectId>`. An uncertain send is
never repeated. The response says what happened to it (`welcomeEmail`: `suppressed`, `sent`, `not_configured`,
`failed` or `uncertain`). Local development returns `suppressed` without storing the email or sending externally.
Tests: `tests/journeys/identity.mjs` and `tests/journeys/first-run-browser.mjs`.

A new teammate who accepts an invitation and chooses a password receives the native password session and opens
the invited workspace inbox. Required second-factor enrollment still gates workspace access. Password resets
continue to require sign-in. Failed, expired, revoked and reused invitations issue no session.
Accepting one invitation link retires the other links issued for the same email in that workspace. Pending
invitation management (copy link, resend, revoke) lives in the management module.
Tests: `tests/journeys/identity.mjs`.

`GET /widget/profile` hydrates the widget's saved contact into React memory on
reload. It accepts an explicit live visitor Bearer capability and returns only
the owning contact's id, name, email, and existing verification status with
`Cache-Control: no-store`. The SQL that reads these fields also checks current
session ownership, project membership, expiration, revocation, workspace deletion,
and contact deletion/erasure fences. It performs no writes and returns no metadata.
The entry guard rejects cookie-only and native `int_` credentials before CORS can
query D1. The widget never adds the returned profile to local storage. Tests live
in `tests/journeys/first-run.mjs` and `tests/journeys/first-run-browser.mjs`.

The collector stores visitor-entered name/email as `provided_name` and
`provided_email` metadata for operator context and erasure. For unsigned contacts
these also update the displayed canonical fields. A typed email marks the contact
`email_unproven`: it is a notification destination, never inbound mail authority
(only a signed identifier that is the address proves it). Existing verified identities
keep their canonical name/email, external identifier and verification state;
collector input cannot promote or demote verification. The guarded write returns
the current canonical fields and verification state atomically, including when
verification changes after admission. Session, workspace, conversation ownership
and privacy fences are checked again at the write. Owner/API contact editing
remains a separate authorized path. `verified` describes the existing signed
contact identity, not a separate attestation of a visitor-provided email address.
Later signed business-metadata refreshes retain existing collected aliases,
including explicit nulls, and recheck current contact privacy fences. The other
signed metadata fields keep their existing replacement semantics.
`tests/journeys/first-run.mjs` covers actual HMAC admission through collector
writes and repeated sessions, profile readback, unsigned controls, owner edits,
erasure and write races.

## Sessions (`session.ts`)

A person's session in use carries on for seven days from its last use, up to thirty days from the sign-in, as in Base's
operator-auth. Every sign-in calls `newSession`, the one place for these numbers. The time of the sign-in stands in the
token, which the store knows only by its hash. `requireActor` moves `expires_at` at most once an hour, only later and
only while the session is live, so sign-out, revocation, a removed member and a changed password end it at once. A
session from before 0.4.129, a visitor's and local development's keep their fixed end.

What a session proves beside its sign-in ends a day after it was shown and never moves with the session: a second
factor (`liveProofSql`, `pendingFactor`) and a signed Open from the Business (`openedFromBusiness`). A password or a
mailed link is the sign-in itself. `open-return.ts` keeps, for fifteen minutes in the owner's own browser, the address
under `/agents` that he left to open HappyToHelp from the Business, and that Open takes him back there.

## Two-factor sign-in (`two-factor/`)

Native accounts add TOTP authenticator apps (`totp.ts`, RFC 6238; the key is sealed
with `INTEGRATION_ENCRYPTION_KEY`) and WebAuthn passkeys or security keys
(`webauthn.ts`, attestation "none", ES256/RS256, sign-count checked), with ten
single-use recovery codes stored as hashes (`recovery-codes.ts`). A password or
email-link sign-in creates the session; `session_factors` records what it has
proven. `src/platform/auth.ts` lets a session that still owes its factor
(`verify`), or that a workspace policy requires to enrol (`enrol`), reach only the
two-factor doors. `factors.ts` refuses wrong, replayed (one use per time step) and
spent answers, limits them to five per fifteen minutes and audits each refusal;
`password-proof.ts` holds a re-entered password (step-up, password change) to the
same claimed count. Invitations are issued only by the management door.

`step-up.ts` guards exports, erasure, role changes (including admin and owner
invitations and their re-issued links), credential installs (every factor, a
teammate's reset link, the sign-in email), workspace deletion and the policy: the second factor within 15 minutes, or the password for
an account without one; the local `rer dev` entry is installation custody.
`policy-routes.ts` holds Settings → Security (policy by role, ending unproven
sessions) and the owner's reset of a teammate (own recent factor, email, audit).
`owner-recovery.ts` mounts `recovery-authority/` under the existing identity
module. Its first-owner predicate uses `owner_setup.singleton=1` and its exact
principal, reconciles original Business/import/setup workspace bindings, and
refuses sentinel or ambiguous anchors. Managed challenges and custody use the
P2/P7 canonical, bounded HS256 protocol and the actual per-installation runtime
key. Custody revocation raises a durable generation watermark; authorize and
completion recheck it. The manual password/key variant has the same strict
principal and replacement-factor requirement, retaining spent-key history.

Shared-account recovery accepts a fresh native primary proof, then current
factor-backed owner consent from every target membership workspace. Native
membership and credential epochs invalidate stale requests and approvals.
Passkey registration stages only public material; a fresh UV assertion from that
new private key is required before admission. Completion checks every predicate in the same D1 batch as its unique consume,
credential replacement, session/link revocation and audit. The recovery
capability has no native session authority. All new live capability tables are
excluded from portability; custody acknowledgement is cleared on restore while
the watermark and manual-key replay fences remain.

Tests: `tests/journeys/identity.mjs`, `tests/journeys/identity-browser.mjs` and the
populated recovery flow in `tests/journeys/restore.mjs`. Deployment declarations
and installed platform qualification are separate integration work.
