# DECISIONS.md — Durable Architecture Decisions

## D-001 (2026-08-30): Reuse RFPilot stack — Status: ACCEPTED
Decision: Node.js/TypeScript/Express backend (API + BullMQ worker + outbox dispatcher), Next.js 16 frontends, PostgreSQL/Redis/S3, AWS CDK. Rationale: proven in production for the same client (RFPilot), single team skill set, reusable deployment patterns. Owner: Travis.

## D-002 (2026-08-30): Room Agent in Electron/Node — Status: PROPOSED (provisional until G0-1 PoC passes)
Decision: The Windows Room Agent will be an Electron (Node/TS) app; PowerPoint control via COM from Node (winax or PowerShell bridge), SQLite + content-addressed cache. Rationale: single-language codebase. Risk: COM fidelity — retired by Phase 0 PoC (P0-A). Fallback: thin local sidecar helper for COM only.

## D-003 (2026-08-30): PostgreSQL-only domain store (no MongoDB) — Status: ACCEPTED
Decision: Unlike RFPilot, all domain data lives in PostgreSQL with RLS-based client/event isolation; files in versioned S3; Redis strictly for BullMQ job transport (recoverable from outbox); no authoritative state or caching layer in Redis unless a future decision adds one. Rationale: strongly relational domain (schedule, workflow states, audit chain); simpler operational surface.

## D-004 (2026-08-30): No external Blueprint; we own workflow states and data model — Status: ACCEPTED (state machine itself pending DXG sign-off)
The SRS was generated with Claude Code and the client is tech-agnostic; the "Blueprint data model" and "19-state workflow" it references are not real external documents. We design the state machine (docs/WORKFLOW_STATES.md, Phase 0) and the physical schema ourselves, and present them for client sign-off. Defaults chosen: AWS SES for email, ClamAV for malware scanning.

## D-005 (2026-08-30): Six decomposed lifecycles instead of one state field — Status: ACCEPTED (design), pending DXG sign-off on WORKFLOW_STATES.md
The "19-state workflow" is implemented as six independent lifecycles (processing, inspection, review, per-room sync, session, archive) with orthogonal flags (final lock, restricted-from-distribution). See docs/WORKFLOW_STATES.md.

## D-006 (2026-08-30): No direct DB access across the RFPilot boundary — Status: ACCEPTED (permanent)
All RFPilot integration is via versioned APIs/events only; shared OIDC IdP for staff SSO is PROPOSED. See docs/RFPILOT_INTEGRATION.md.

## D-007 (2026-08-30): G0-8 infrastructure decisions — Status: ACCEPTED (C1 account choice pending Travis confirmation)
From the G0-8 review (docs/infra/G0-8_REVIEW.md): us-east-2 primary / us-east-1 DR; Next.js SSR on Fargate (no Vercel for this product); separate Agent stack; Object Lock governance-mode 3y on audit exports; no RDS Proxy day one; PagerDuty for paging; CloudWatch Logs Insights for MVP; cdk-nag AwsSolutions pack only; per-merge staging deploys; single web service initially. G0-8 verdict: PASS WITH CONDITIONS (C1 dedicated-account confirmation, C2 D2 ratification, C3 re-cost after pilot profile).

## D-008 (2026-08-30): Development-phase infrastructure — one server, shared RFPilot account, ≤$100/mo — Status: ACCEPTED
While in development with 0 users: a single EC2 instance (docker compose: api/worker/dispatcher/cron/postgres/redis/clamav) + one versioned S3 bucket in the RFPilot AWS account (295229565954, us-east-2), everything tagged product=pmp with an $80/$100 billing alarm. See docs/infra/DEV_BOOTSTRAP.md. This OVERRIDES the G0-8 C1 dedicated-account recommendation (C1 resolved: shared account by Travis's decision) and DEFERS the five-doc target infrastructure to pilot preparation — the target designs stand unchanged as the pilot/production plan; SRS NFRs bind at pilot, not during development. Owner: Travis.

## D-009 (2026-08-30): No AWS deployment yet — local Docker is the development environment — Status: ACCEPTED
Development runs entirely in local Docker (docker-compose.yml at repo root: postgres:16 with db/migrations auto-applied, redis, clamav; app services join as they are scaffolded). The Pmp-dev-Bootstrap CDK stack (deploy/aws/) stays drafted and synth-verified but is NOT deployed until Travis decides a shared dev server is needed; the $100/mo cap from D-008 then applies. Cost until then: $0.

## D-010 (2026-08-30): Client-given prototype is the UX baseline — Status: ACCEPTED
DXG was given a 17-screen clickable prototype (preserved as prototype/client-baseline.html): Portfolio, Create event, Schedule import, Command center, Speakers, Presentation detail, Inspection, Review & approval, Communications, Archive builder, SRR (Speaker Ready Room, Check-in, USB intake), Room sync, Room Agent view, Speaker portal, Client portal, plus a built-in 19-step scripted demo. This is the screen inventory (P0-E9) and walkthrough vehicle (P0-E11) of record; the real build follows its screen structure and terminology (e.g. "Command center"). The Client portal appears as a distinct surface in the baseline — implemented as role-gated views per SPEC §2, but its screens/content follow the baseline. The earlier internal sketch (prototype/index.html) remains a workflow-interaction study only.

## D-011 (2026-09-15): Production build specification baseline — Status: ACCEPTED
`docs/BUILD_SPEC.md` (implementation contract) + `docs/SCREEN_SPECS.md` (17 per-screen build contracts, transcribed from `prototype/enhanced.html`) + `docs/ROADMAP.md` (sequenced delivery plan) are the Phase-1 planning baseline. `docs/SPEC.md` remains the interpretation/open-questions document; where the two overlap on implementation detail, BUILD_SPEC wins. Behaviour changes are made in these documents before code, per the spec-first workflow. Owner: Travis.

## D-012 (2026-09-15): Single repository with npm workspaces — Status: PROPOSED
Decision: this product ships as one repository (`apps/api|worker|dispatcher|control-center|speaker-portal|room-agent`, `packages/contracts|domain|db|ui`) rather than RFPilot's four-repo layout. Rationale: the API, two web apps and the desktop agent share one versioned contract and one domain state machine, and must version together — an agent built against N-1 contracts is a correctness risk (FR-AGT-003 N/N-1 policy), and cross-repo drift is the main way that risk materialises. Shared domain logic (the six lifecycles, derived status) must exist exactly once. Trade-off accepted: CI runs more per PR; mitigated by workspace-scoped test filters. Revisit if the agent's release cadence has to decouple from the platform's. Owner: Travis.

## D-013 (2026-09-17): Frontend scaffolding started ahead of the G0-6b visual approval — Status: ACCEPTED (Travis's call)
Context: a client demonstration was required at short notice and the prototype had already been shown. Travis directed that development start and the remaining gate items follow. G0-6b (`VISUAL_ACCEPTANCE.md` §3, 17/17 screen approval) was written to block frontend scaffolding; four screens (Portfolio, Command center, Review & approval, Room sync) were built before it. Mitigation: they are built strictly from the baseline's extracted tokens, terminology and navigation — the fidelity the gate exists to protect — so approval feedback should mean adjustment rather than rebuild. Consequence: the visual acceptance sheet must now be re-run against the **built app** for these four screens, not only the enhanced prototype, and any deviation the sheet raises is a defect on them. The gate still stands for the remaining thirteen screens. Owner: Travis.

## D-014 (2026-09-17): Two principals, no self-service signup — Status: ACCEPTED (Travis's direction)
The product has exactly two kinds of user: **DXG staff** and **presenters**. There is no signup anywhere; every credential is created by DXG. Staff accounts are created by a platform admin or project manager, and presenter credentials are generated by staff from the speaker record. This replaces any assumption that speakers self-register or that staff accounts appear from an identity-provider sync.

## D-015 (2026-09-17): Staff sign in with an in-platform password, not OIDC — Status: ACCEPTED (supersedes SECURITY_MODEL §2 staff clause)
`SECURITY_MODEL.md` §2 specified OIDC with mandatory MFA for DXG staff. OIDC requires an identity provider we do not have and cannot obtain unilaterally — adopting it now would mean no staff can sign in at all until DXG provisions a tenant and issues client credentials. Decision: email + password held by the platform (scrypt, salted, parameters stored with the hash so they can be raised), sessions in an httpOnly cookie with a 12-hour idle and 24-hour absolute expiry, lockout after five failed attempts with a growing window. **MFA is not yet enforced**; `users.mfa_secret` and `mfa_enrolled_at` exist so turning it on is not a schema change on live data. NFR-SEC-02 requires MFA, so this is a deviation to close before the pilot, not a decision to drop it. SSO can be added later as an additional method without changing the session model. Owner: Travis.

## D-016 (2026-09-17): Presenter credential is a DXG-generated access code — Status: ACCEPTED
A presenter receives an access code generated by DXG (for example `K6G6-6G46-XCRU`) and signs in with their email address plus that code. The same value is what the emailed link carries, so one credential serves both doors: click the link, or type the code if the email is lost. Rationale: it satisfies "credentials generated by DXG" literally, it gives presenters nothing to invent or reset at 7am on event day, and email-plus-code means a forwarded or overheard code is not by itself enough. Codes are stored hashed with only the last four characters kept as a hint, expire (45 days by default), are revocable, and issuing a new one retires the previous. The alphabet excludes characters people confuse when reading a code aloud (O/0, I/1/L, S/5, Z/2, B/8), and input is normalised for case, spacing and dashes. Owner: Travis.

## D-017 (2026-09-17): MFA is TOTP, enforced for every staff account — Status: ACCEPTED (closes the D-015 deviation)
NFR-SEC-02 requires MFA for DXG staff. Implemented as TOTP (RFC 6238, HMAC-SHA1, 6 digits, 30-second step) written against the Node standard library: no dependency, no SMS cost, no identity provider, and no third party ever sees a secret. Enforcement is unconditional — an enrolled account's password yields only a short-lived challenge that grants nothing, and an unenrolled staff account can reach the enrolment endpoints and nothing else. There is deliberately **no development bypass**: the seed pre-enrols the development accounts with a known secret (`npm run demo:totp` prints the current code), so local work uses a real second factor rather than a way around one.

Details worth keeping: a code is accepted once (the step counter is recorded, so replaying a code inside its 30-second window is refused); ten single-use recovery codes are issued at enrolment, stored hashed and shown once; removing MFA needs both the password and a live code; the challenge expires in five minutes and dies after five wrong codes.

~~**QR codes are not offered**~~ — **superseded 2026-09-20 by D-021.** The original reasoning: rendering one needs a dependency, and sending the secret to a third-party image service would defeat the point. Enrolment showed the secret grouped for typing, which every authenticator app accepts via "enter a setup key". Owner: Travis.

## D-018 (2026-09-17): SES via the AWS SDK, events via signed SNS — Status: ACCEPTED
Email sends through Amazon SES (SESv2) using `@aws-sdk/client-sesv2` — the first runtime AWS dependency in this repo, and consistent with D-001 (RFPilot uses `@aws-sdk/*`). The alternative, hand-rolling SigV4 against the SES HTTP API, would mean writing request-signing code by hand for a security-critical path; not worth the saved dependency. The SDK is imported lazily so development, which uses the file transport, never loads it.

Configuration is validated at construction, not at first send: `AWS_REGION` and `MAIL_FROM` are required and the transport refuses to start without them. `SES_CONFIGURATION_SET` is warned about loudly because **without a configuration set SES publishes no delivery, bounce or complaint events at all** — the platform would believe every message landed. Credentials come from the standard AWS chain (instance role in production), never the repo.

Delivery events arrive from SES through SNS and are **signature-verified before anything is recorded**. This is not ceremony: a bounce suppresses future mail to that speaker, so an unverified event is a way to silently cut a presenter off from their upload link. Verification checks the signature against the certificate, that the certificate URL is genuinely an `sns.<region>.amazonaws.com` HTTPS `.pem` (checked *before* fetching, so a forged URL is never even requested), that the topic is on the `SNS_TOPIC_ARNS` allowlist, and that the timestamp is recent enough not to be a replay. The platform's own event shape still works in development and is refused in production unless `ALLOW_DIRECT_EMAIL_EVENTS=on`. Owner: Travis.

## D-019 (2026-09-20): Outgoing mail sends as `noreply@av-rfpilot.com` — Status: ACCEPTED (Travis's call)
The platform sends from `noreply@av-rfpilot.com`, the address RFPilot production already uses, superseding `presentations@dxg-agency.com`. The deciding factor is control: `av-rfpilot.com`'s DNS is ours at GoDaddy, while `dxg-agency.com` sits at Namecheap where we cannot publish records — the custom MAIL FROM setup on that domain sat `PENDING` for its full 72-hour window and lapsed without the records ever appearing.

Two costs come with it and are accepted rather than unnoticed. **Speakers receive event mail from a vendor domain rather than their event agency's**, which is a trust and recognition cost on the exact message — "upload your presentation" — that most needs to be believed; `MAIL_REPLY_TO` pointing at a real DXG address is the mitigation and is still unset. **The identity is shared with another product**, so MAIL FROM attributes, DKIM rotation, suppression-list entries and sender reputation are all common: a bad speaker list can damage RFPilot's deliverability and vice versa. The `pmp-email` configuration set separates telemetry, but reputation is per-identity.

One concrete regression came with the switch and is not yet fixed: `av-rfpilot.com`'s apex SPF is `v=spf1 include:spf.em.secureserver.net ?all`, which **does not authorize SES**, whereas `dxg-agency.com` already published `include:amazonses.com`. Mail therefore authenticates on DKIM alone, with no second path. Separately, `_dmarc.av-rfpilot.com` carries two DMARC records, which per RFC 7489 §6.6.3 means DMARC is not applied at all. Both are single DNS edits at GoDaddy and are tracked in `docs/infra/EMAIL.md`. Owner: Travis.

## D-020 (2026-09-20): Speaker replies go to `dxgrfptool@gmail.com` — Status: ACCEPTED (Travis's call), revisit
`MAIL_REPLY_TO=dxgrfptool@gmail.com`. Mail is sent from `noreply@av-rfpilot.com` (D-019), a vendor domain shared with RFPilot, so a speaker who hits reply needs to land somewhere a human reads.

The obvious choice was an address at `dxg-agency.com`, and it is not available: **that domain publishes no MX records at all and cannot receive mail**. A reply-to there would bounce every speaker reply, silently, on the exact message — "upload your presentation" — where a confused speaker is most likely to reply rather than follow the link. That ruled out the whole `@dxg-agency.com` family, not just one address.

`dxgrfptool@gmail.com` is the documented service address for this project and is verified to receive mail. The cost, accepted knowingly, is that external speakers see a gmail address on an otherwise professional communication. **This is a stopgap.** When DXG provides a branded, monitored mailbox it is a one-line env change; `docs/infra/EMAIL.md` carries the note. An address at `av-rfpilot.com` would also work — that domain does have MX — but only if the mailbox genuinely exists, and inventing one has the same silent-bounce failure as `dxg-agency.com`.

Verified by sending through the platform's own `SesSender`, not the CLI, so the whole path `MAIL_REPLY_TO` → `sesConfigFromEnv()` → `ReplyToAddresses` is known to work (`MessageId 010f01a0bd42259b-…`). `packages/email/src/config.test.ts` now covers the env-to-config half so a refactor cannot drop it unnoticed. Owner: Travis.

## D-021 (2026-09-20): Enrolment shows a QR code, rendered locally — Status: ACCEPTED (Travis's call, supersedes the D-017 QR clause)
The authenticator enrolment screen now leads with a scannable QR code, with the typed secret kept underneath as the fallback. This reverses the D-017 clause, at the owner's request, on the condition D-017 itself named — manual entry of a 32-character base32 secret is the most error-prone step in the flow, and it is the step a brand-new colleague meets first.

**The security half of the original reasoning is preserved, not overridden.** D-017 objected to QR codes on two grounds: that rendering needs a dependency, and that a third-party image service would mean handing someone else the secret. The second was the real objection and still stands — the code is generated **in the browser**, from an `otpauth_uri` the API already returned and the UI was discarding. Nothing is sent anywhere; no image service is involved.

The dependency is `qrcode-generator` (MIT, **zero dependencies**, single module, types included), chosen over the more popular `qrcode` which pulls in three transitive packages including a CLI argument parser. Hand-rolling a QR encoder was considered and rejected: unlike the ZIP reader and TOTP this repo does hand-roll, a subtly wrong QR fails silently at the scanner rather than in a test, and correctness could not be established without a reference implementation to compare against. A library that is scanned millions of times a day is the safer choice here.

Verified end to end rather than by eye: the QR was rebuilt independently from the secret displayed on screen, and matched the rendered SVG exactly — 49 modules, viewBox `0 0 57 57`, 1258 dark modules — then enrolment was completed with a code derived from that secret and the account confirmed enrolled. Owner: Travis.

## D-022 (2026-09-20): A password change must actually change the password — Status: ACCEPTED (Travis's finding)
`changeOwnPassword` and `completePasswordReset` both enforced length and a common-password list, and neither checked that the new password *differed from the current one*. So the forced first-use change could be satisfied by re-entering the temporary password.

That is worse than it looks, and worse on this path than on any other. The temporary password is **chosen by an administrator, handed over out of band, and left sitting in whatever chat or email carried it** — it is the one password on the system that is known to at least two people and has crossed an untrusted channel. The whole purpose of forcing a change is to retire it. Re-entering it cleared `must_change_password`, so the account was recorded as resolved while remaining exactly as exposed as the day it was created; nothing in the platform would ever flag it again.

Both paths now compare the candidate against the stored hash with `verifyPassword` — not against the supplied plaintext, so the reset-by-token route is covered too, where no current password is submitted at all. The refusal is `auth.same_as_old`, mapped to 422 alongside the other policy refusals. The wording differs by case: on a forced first-use change it names the temporary password and says why it is not private; afterwards it is the ordinary "different from your current one", because by then it is the person's own.

Proved rather than asserted: `tests/invariants/password-reuse.test.ts` fails 3 of its 5 cases with the fix reverted and passes all 5 with it in place. One of those three is the one that matters most — with the check absent, reusing the temporary password *succeeded* and cleared the forced-change flag. Owner: Travis.

## D-023 (2026-09-20): Password minimum lowered to 6, dictionary widened to match — Status: ACCEPTED (Travis's call)
`checkPassword` required 12 characters; it now requires 6, at Travis's request. The 12 was a choice in code rather than a stated requirement — no SRS or NFR names a length — so this contradicts nothing written down.

**Stated plainly because it is a real reduction:** six is below the 8 that NIST SP 800-63B gives as a floor for user-chosen secrets, and these are staff accounts that can read and change every speaker's material for an entire event. Two existing controls carry the weight that length no longer does. TOTP is enforced for every staff account with no development bypass (D-017), so a guessed password alone buys a five-minute challenge and nothing else. Sign-in locks after five failed attempts with a growing window, which makes online guessing expensive. Neither helps against an offline attack on a stolen hash, where length is what matters — scrypt's cost parameters are the only defence there, and they are stored with each hash so they can be raised without a migration. Raising the minimum later is a single constant, `MINIMUM_LENGTH`.

**The dictionary had to widen, and this is the part that would have been easy to miss.** The common-password list was written under a 12-character minimum, so nothing shorter could ever reach it. At six, `123456`, `qwerty` and `abc123` — the most-guessed passwords in every breach corpus — are suddenly long enough to pass the length rule, and the list is the only thing left refusing them. Lowering the floor without widening the dictionary would have been strictly worse than either change alone. Thirty short entries added.

**An existing test was passing for the wrong reason,** which this exposed: "common passwords are rejected however long" asserted `too_short` against two eleven-character entries, so the old length rule caught them before the dictionary was ever consulted. At six they reach the dictionary and the assertion is now `too_common` — the test finally checks what its name claims. Owner: Travis.

## D-024 (2026-09-20): The first platform admin is created by a script, not an endpoint — Status: ACCEPTED
A deployed installation starts with no accounts and no way to make one: Staff accounts requires a platform admin, and there is none. `scripts/bootstrapAdmin.ts` closes that gap.

**Why not an endpoint.** A bootstrap route cannot authenticate its caller — there is nobody to authenticate against yet — so it would be a URL that mints an administrator, guarded at best by a shared secret in configuration. The script requires database credentials, which is a higher bar than anything HTTP could check, and it leaves no route to forget to remove afterwards.

**Why it is not a back door.** It refuses outright the moment any `platform_admin` exists, naming the account that already holds it. Running it twice cannot mint a second administrator, so it is safe to leave in the repository and in the image.

**Why it asks for a client and an event.** `event_roles.event_id` is NOT NULL with a foreign key to `events`, so on an empty database there is nowhere to hang a role. Rather than invent a placeholder event that would then appear in every listing forever, the script creates the first real one from details supplied on the command line — which is what the first administrator was going to do first anyway. An existing event of the same name is reused rather than duplicated.

**An inconsistency this exposes, recorded rather than fixed.** `rolesFor` reads `SELECT DISTINCT role FROM event_roles WHERE user_id = $1` with no event filter, so a `platform_admin` on any one event is a platform admin everywhere. The storage is per-event; the effect is global. That is why granting the role on the first event is sufficient, and it is also a latent trap: revoking the role on one event does not revoke it. Making `event_id` nullable for platform-wide roles would be the principled fix — `event_roles` appears in no RLS policy, so it is contained — but it is a migration and a change to the grant UI, and belongs in its own decision rather than smuggled into a bootstrap script.

The account is produced exactly as every other account is: a temporary password printed once, `must_change_password` set, no authenticator. Verified on a throwaway database with migrations and no seed — the account signs in, reports `must_change_password: true` and `mfa_enrolled: false`, and is refused everything with `auth.mfa_required` until it enrols. The creation is written to the hash-chained audit as `admin.bootstrapped` with a null actor, because there was no one to act. Owner: Travis.

## D-025 (2026-09-20): Roles are enforced per event, not flattened across all of them — Status: ACCEPTED
`rolesFor` read `SELECT DISTINCT role FROM event_roles WHERE user_id = $1` with no event filter, so the principal carried a flat set of roles and every authorisation check asked only *what* the account could do, never *where*. Holding any role on any one event therefore granted that role's powers on every event in the installation.

**This was a live cross-event hole, not a tidiness problem.** Demonstrated before the fix: `c.delgado`, a content reviewer on one conference and nothing else, read a second conference's summary and speaker list — a different client's material, separated by nothing but the absence of a link to it. SRS §5 is explicit: "Access shall be event-scoped and least-privilege. Client and event isolation is mandatory." So this contradicted a stated requirement rather than an assumption.

**Enforced at `scopeFor`, deliberately, rather than in each service.** That function is the single point every event-scoped route already passes through on its way to the database, so a route added tomorrow inherits the rule instead of having to remember it. Eighteen routes were fixed by one check. It throws a typed `ScopeError` carrying its own status and code; the error handler was widened to render a typed 4xx faithfully instead of flattening everything into "Malformed request".

**`platform_admin` remains platform-wide, and the exception is necessary rather than convenient.** Someone has to create the first event and grant roles on it, which is by definition done from outside any event — `scripts/bootstrapAdmin.ts` depends on exactly this. Every other role, project manager included, is now held on an event or not at all.

**The event list had to follow.** The portfolio listed every event and then fetched a summary for each, so once per-event scoping landed, a manager on one event got a page of refusals. `GET /events` now returns only the events the account holds a role on. That is the same requirement applied one level up: a list of things you cannot open is useless, and naming another client's event to someone with no role on it is itself a small disclosure.

Twelve cases in `tests/invariants/event-scope.test.ts` across nine surfaces. Verified by reverting the check and re-running: **10 of 12 fail without it, 12 of 12 pass with it.** **Half-finished, and superseded 2026-09-21 by D-034** — this closed the eighteen routes that name an event in their path and left the twenty that name a resource instead, and it kept `rolesFor` flat so the check could only ask *whether* a role was held here, never *which*. Owner: Travis.


## D-026 (2026-09-20): The agenda defines the rooms — the wizard stops asking for them — Status: ACCEPTED (Travis's call)
The create-event wizard's step 2 was two free-text boxes, "Rooms" and "Tracks". It is now the schedule import, run against the draft event. Steps 1, 3 and 4 are unchanged.

**The manual step was not just redundant, it was actively harmful.** `commitImport` already creates rooms, tracks and event days from the committed agenda — that code predates this change and is untouched by it. So typing rooms in first did not save work; it created a second list that the spreadsheet then had to agree with. `buildPreview` treats an unrecognised room as a *blocking* error when the event already has rooms, so a project manager who typed `Ballroom B` and received a file saying `Ballroon B` got a blocked import — on data they did not author and often could not correct at source. Removing the box removes the disagreement: on an event with no rooms the importer creates what the file names, and the typo-suggestion path stays for the re-import case, where a mismatch genuinely means something changed.

~~**Step 2 is skippable, deliberately.**~~ — **superseded 2026-09-21 by D-027.** The original reasoning: an event can be activated with no agenda and imported later from screen 3, so making the import mandatory would turn a draft into a trap for anyone who does not yet have the spreadsheet.

~~**What this costs.**~~ — the cost described here (an event reaching `active` with zero rooms) no longer arises, because D-027 makes the import mandatory.

**The import could not actually read DXG's file, and that was found by running it rather than by reading it.** The supplied Preseria template (`v.1.3`) has a banner on row 1, the real headers on row 2 and two annotation rows (`max 255 chars.` / `REQUIRED`) below. `buildPreview` destructured `const [headers, ...dataRows] = sheet`, so it mapped the banner as the header row and validated `REQUIRED` as a session. Three defects fell out of that, none of which any existing test could see:

1. **The header row is now found, not assumed** — the first rows are scored against the field synonyms and the best-scoring one wins, with annotation rows below it dropped.
2. **A blank header no longer matches anything.** `normalise("")` is `""`, and `"".includes("")` is true, so under the fuzzy pass every empty trailing column claimed the next unused field: the banner row's eight empty cells were mapped to `session.title`, `room.name`, `session.start`, `session.end`, `speaker.name`, `speaker.email`, `speaker.organization` and `track.name` in order.
3. **`Presenter 1 Email` mapped to `speaker.name`,** because the fuzzy pass tries `speaker.name` first and `"presenter 1 email"` contains `"presenter"`. `Presenter 2 Email` then took `speaker.email`. The platform would have filed presenter 1's address as their display name and **sent every upload invitation to the second presenter** — a silent wrong-recipient bug on the one message the whole product exists to deliver. Exact-match now runs ahead of substring match per column, and an unmapped column is preferred over a wrong one.

`speaker.first_name` and `speaker.last_name` were added as first-class fields, since the template splits them and joining in the mapping layer was the only alternative.

**Two further defects surfaced only by running the thing.** Neither was visible in the source, and neither was reachable before this template arrived:

4. **Every imported session was a day early on any server east of Greenwich.** `toDateTime` produced its date with `new Date(value).toISOString().slice(0, 10)` — an instant resolved in the *server's* timezone, then read back in UTC. On this machine (Asia/Dhaka, UTC+6) `05/16/2023` became `2023-05-15`, and `03/01/2026` became `2026-02-28`. Production runs on UTC and would never have shown it; every agenda imported during development was silently wrong. `toCalendarDate` now reads the parts with the same clock that parsed them, and matches `mm/dd/yyyy` explicitly rather than leaving the one genuinely locale-ambiguous format to the engine.
5. **Schedule import could not work from a browser at all.** `Access-Control-Allow-Headers` listed `content-type, authorization`; the upload sends the filename in `x-file-name`, so the preflight failed and the request was never sent. This was not introduced here — screen 3 has had it since it shipped, and it went unnoticed because every test of the import ran from a script, where CORS does not apply. `tests/invariants/cors.test.ts` now asserts the preflight against the running API for each custom header the web apps send.

The second of those is the more useful lesson: a suite that never acts as a browser cannot see a defect that only a browser has. Owner: Travis.


## D-027 (2026-09-21): The import is mandatory, and an incomplete agenda is finished on the screen — Status: ACCEPTED (Travis's call, supersedes the D-026 skippable clause)
Three changes, one intent: the wizard should not let an event exist on a half-imported schedule, and should give the operator everything they need to complete one.

**Step 2 now blocks steps 3 and 4.** D-026 made it skippable, reasoning that a mandatory step traps anyone who opens the wizard before the spreadsheet exists. Travis's call reverses that, and the reasoning that replaces it is stronger: the rooms, days and sessions of the event *are* the agenda, so an event without one is not a partly-configured event, it is an empty one. The trap the original clause worried about is answered instead by the draft persisting — leave and come back — and by the template below, which means "I do not have the spreadsheet yet" now has an answer inside the product. The rule is enforced on the forward button *and* on the step chips, because a chip is a navigation control and a rule on only the button would be a suggestion.

**A missing required value is filled in on the screen, not in Excel.** The agenda usually arrives from someone other than the person importing it, so "go and fix the file" can mean an email and a day's delay for a blank cell. Each staged row now reports exactly which of `session.title`, `room.name`, `session.date`/`session.start` it has no usable value for, and the preview table puts an input in precisely those cells.

**The correction is a cell value, and the server re-validates it.** `POST /imports/{uploadId}/cells` takes `{row, field, value}`, stores it against the cached upload and runs the whole file back through `buildPreview`. The alternative — editing the staged row in the browser — would have meant a second implementation of the date parsing and the venue-timezone conversion in the client, which is precisely the code that was silently a day out until yesterday (D-026 item 4). It would also have left the diff wrong: changing a room or a time changes the `(room, start, title)` match key, so whether a row reads `create` or `unchanged` has to be recomputed, and only the server can do that. An override is read at the single point every field is pulled from the row, so a typed cell is indistinguishable from the file having said it.

**A blank template is generated, not stored.** `GET /events/{id}/agenda-template` builds the CSV from the same field list the mapper uses, so the template cannot offer a column the importer does not read or omit one it now requires — the failure mode of a static file is sending someone away to fill in the wrong thing. It mirrors the vendor template's shape (banner, headings, format hints, REQUIRED/OPTIONAL, one example row) deliberately: that is the layout DXG already works in, and it means the template exercises the same `findHeaderRow` path as the files we actually receive, rather than testing an easy case forever. The example row is marked `EXAMPLE` in its first cell and dropped on import, so filling the sheet in underneath it without deleting it does not create a session called "EXAMPLE — delete this row".

**Our own template caught a mapping bug of the same family as D-026's.** `Presenter Organization` mapped to `speaker.name`, because the substring pass tries `speaker.name` first and the header contains "presenter" — so the organization became the presenter's display name and the `Presenter First Name` / `Presenter Last Name` columns, though correctly mapped, were discarded by the `speaker.name ||` precedence. "Dana Reyes" imported as "Example Institute". The round-trip test that should have caught it asserted only the *required* columns and the email; it now asserts every column of the template against the field its heading names. `organization` joined the decisive-keyword list.

**Two defects fixed in passing, both on this screen.** The import preview rendered every session time in a hardcoded `America/New_York`, so an event in Berlin showed New York clock times — the preview now carries the event's timezone and uses it. And `Download error report` raised a toast listing row numbers; it now downloads the CSV that `SCREEN_SPECS` §3 describes, which is the thing an operator can send back to whoever produced the agenda.

Owner: Travis.

## D-028 (2026-09-21): The column-mapping table is removed; the data shows the mapping — Status: ACCEPTED (Travis's call)
Screen 3 opened with a `Column mapping` card: one row per source column, a `platform field` select, a `mapped ✓` tick. It is gone. The sessions table below it now carries what was actually read from the file — session, room, date, time, presenter with address and organization, track — under the heading "Sessions read from `<filename>`".

**The table asked the wrong person to check the wrong thing.** It made every operator audit the mapper's work on every import, in the mapper's vocabulary (`speaker.email`, `room.name`), before they were allowed to look at their own agenda. And it was a poor check even so: `session.title ✓` tells you a column was mapped, not that it was mapped *correctly*. Both mis-mappings this project has actually hit — `Presenter 1 Email → speaker.name` (D-026) and `Presenter Organization → speaker.name` (D-027) — would have shown a full row of ticks. What catches them is seeing an email address sitting where a presenter's name belongs, which is what the data table now shows.

**One piece of it had to survive, and it is the piece that was doing real work.** The selects were also the only way to correct a heading the mapper did not recognise. Deleting them outright would mean a file whose room column is headed something unexpected has *every* row missing a room, an input in every one of those cells, and no way to say once what the column is. So the repair remains, scoped to the case that actually breaks: when a **required** field has no column mapped at all, one select appears per missing field — "Which column is this?" — and choosing re-reads the whole file. On a file we understand, which is the normal case and the one Travis was looking at, nothing appears.

This is a narrowing, not a restoration by the back door: optional fields are no longer re-mappable, and a column mapped to the *wrong* field can no longer be corrected directly — it is corrected by the per-cell edits from D-027, or by fixing the heading and re-uploading. That is a real reduction in what can be repaired in place, accepted because the case it covers is rarer than the cost of the card was frequent.

**Two display faults fixed with it,** both of which made correct data look wrong. A file with no end-time column gets `ends_at = starts_at` from the importer, which rendered as `09:00–09:00` — a zero-length session rather than an unknown end. And a presenter with an address but no name rendered as `— address`, a missing value sitting next to a present one instead of the one fact we have. Owner: Travis.

## D-029 (2026-09-21): The blank template is DXG's own sheet, column for column — Status: ACCEPTED (Travis's call)
The generated template offered ten columns of our own choosing (`Track`, `Presenter Email`, `Presenter Organization`, …). It now reproduces the Preseria import template v.1.3 exactly: the same fourteen headings in the same order, the same format-hint row, the same REQUIRED/OPTIONAL row.

**Because a template that is not the sheet they already use is a second format, not a help.** Event organisers receive the Preseria sheet, fill it in and send it back; that is the file this platform actually gets. A DXG-branded template with different column names would mean either reconciling two layouts by hand or sending organisers a sheet that does not match the one they already know. Matching it also keeps the template honest about what the importer sees: the same columns, exercised by the same `findHeaderRow` path, rather than an easy case we made for ourselves.

**Columns we carry and deliberately do not map.** `Presentation Start`, `Presentation End` and `Presentation Duration` describe a presentation *inside* a Preseria session; this platform's schedule is sessions and slots with no equivalent sub-presentation time, so folding them into the session's own times would be inventing a meaning. The `Presenter 2` columns are recognised and unmapped because only presenter 1 becomes the assigned speaker — a second presenter is a second speaker assignment, and the import screen is not where that is decided. Carrying them named-but-unmapped is deliberately different from dropping them: the operator can see we read the column and chose not to use it.

**One heading is corrected, and this is the one deviation — confirmed by Travis when offered the flip back.** DXG's sheet labels its eleventh column `Presenter 2 Last Name`. It is presenter 1's surname: it sits between `Presenter 1 First Name` and `Presenter 2 Email`, and it is marked REQUIRED where every presenter 2 field is optional. Reproducing the wrong label in a template *we* hand out would invite organisers to put the second presenter's surname in the first presenter's column — a data fault we would be manufacturing rather than inheriting. Ours reads `Presenter 1 Last Name`. **Files still carrying the original label import identically**, because the mapper takes the first unclaimed match, and a test asserts the two map the same way so this cannot regress.

This was put to Travis explicitly, with the byte-identical alternative offered as a one-word change: "keep Presenter 1 Last Name, don't flip it". It is a decision, not an oversight — anyone who later notices our template differs from Preseria's by one cell should not treat that as drift to be tidied away. The right fix is at DXG's end, where the label is wrong.

**What this drops.** The template no longer offers `Track` or `Presenter Organization`, because DXG's sheet has neither. The importer still reads both when a file supplies them; they are simply not columns we now hand out. If DXG wants them, they are two entries in `TEMPLATE_COLUMNS`. Owner: Travis.

## D-030 (2026-09-21): A problem belongs to its row, and is fixed in a dialog that shows the whole row — Status: ACCEPTED (Travis's call)
The validation card is gone. A row that cannot import is filled with the blocking colour, a row with only warnings with the warning colour, and both carry an **Edit** action beside their status chip; clicking it opens the row in a modal with every mapped field populated.

**The card scaled with the wrong thing.** It listed one paragraph per issue, so an agenda of eleven sessions none of which named a presenter produced eleven identical sentences — "Row 5 · No presenter name…", "Row 6 · No presenter name…" — stacked above a table that already had eleven rows in it. The information was real and the presentation made it worthless: nothing distinguished the rows from one another, the list was longer than the data it described, and the row numbers were a cross-reference the reader had to resolve by hand. Attaching the same facts to the row they belong to costs no information and removes the lookup.

**Two colours, not one.** A blocked row stops the import; a warned row does not. Colouring them alike would have made eleven rows that merely lack a presenter name look as urgent as the one row with an unreadable date, which is the same failure the card had in a different form.

**Why a dialog rather than the inline inputs it replaces.** D-027 put an input directly into the offending cell, which was direct but showed a value with nothing around it: an operator typing a room could not see the session it belonged to or the date beside it — exactly the context needed to know *which* room it should be. The modal states the row's problems, marks the missing fields `· required`, and shows the other eight fields as the evidence for what to put in. It also gives the typo suggestion somewhere to live: "Room 'Ballroon B' … closest match: Ballroom B" is now a button that fills the box, next to the box it fills.

**One request per row, not one per field.** `POST /imports/{uploadId}/cells` now accepts `{row, cells}` as well as `{row, field, value}`. Saving three fields as three requests would re-read the whole file three times and let the responses race — the last to arrive would win rather than the last edit made. Save is refused while any required field of the row is still empty, so the dialog cannot be used to half-fix a row.

**What this costs.** Only rows with a recorded issue offer `Edit`, so a row that imported cleanly but is *wrong* — a title with a typo the validator cannot see — still has to be corrected in the file and re-uploaded. Accepted: putting an edit control on every row of a 200-row table would reintroduce exactly the noise this removes. Owner: Travis.

## D-031 (2026-09-21): The row editor is the whole sheet row — presentation times and a second presenter are imported — Status: ACCEPTED (Travis's call)
The editor showed a field this platform's words called "Room / location" and omitted three columns of DXG's sheet entirely. It now mirrors the template: the same headings, `Session` / `Presentation` / `Presenter 1` / `Presenter 2`, with `Presenter Organization` removed.

**Labels first, because that was the smaller half of the complaint and the easier mistake to make.** "Room / location", "Start time" and "End time" are the same fields as `Session Location`, `Session Start` and `Session End` — but to someone holding the spreadsheet they were filled from, they read as different ones, which is why they were reported missing when they were on screen. A field in this dialog and a column in that sheet are now recognisably the same thing.

**`Presentation Start`/`End`/`Duration` were genuinely absent, and putting editable boxes on screen for them would have been a lie until they had somewhere to go.** A Preseria session holds several presentations; a presentation inside a session is exactly what a slot is — and `slots` carried only `position`. Migration `010_slot_times.sql` adds nullable `starts_at`/`ends_at` with a `CHECK (ends_at >= starts_at)`. Additive: every existing slot keeps its meaning, and a slot with no time of its own runs with its session, which was the only case that existed before. `Duration` is minutes and is consulted **only when no end time is given** — a sheet carrying both and disagreeing means the published end wins, because that is the one an attendee was told.

**A second presenter is a second assignment, not a second slot.** `speaker_assignments` has always allowed several speakers per slot; the import simply never used it. Two people presenting one talk share the talk, its file and its approval, which is what that table already expresses. D-026 and D-029 said this was "not for the import screen to decide"; Travis has now decided it. The editor keeps the fields collapsed behind **+ Add another presenter** and opens them when the file already named one — three empty boxes on every row of an eleven-row agenda is the noise D-030 just removed. Removing a presenter clears the fields as well as hiding them, because a hidden box holding a value the operator thinks they deleted is how a wrong presenter gets imported.

**Which presenter a column belongs to is decided by position, not by the number in the heading.** This is forced by D-029: DXG's sheet labels presenter 1's surname `Presenter 2 Last Name`. Matching on the ordinal would file it under presenter 2 and leave presenter 1 with no surname — worse than before the second presenter existed. The first email column is presenter 1's, the second is presenter 2's, whatever the headings say; both sheets then map identically, and two tests hold that.

**Two defects found while doing it, both by running the importer rather than reading it.**

1. **`toDateTime` invented 09:00 for a missing clock.** For the optional `Presentation Start` it gave a slot time to every row that left the column blank. Far worse, for `Session Start` it meant a blank cell produced a usable `starts_at` — so the row passed the required-field check that the template's REQUIRED row, `REQUIRED_FIELDS` and the row editor all promise to enforce. **`Session Start` was never actually required.** An absent clock now yields nothing.
2. **`session` alone was a synonym for `session.title`,** so on a sheet with no explicit title column `Session Start` claimed the title on the substring pass. Session times are decided by a decisive rule now, after the presentation ones, so the qualifier settles which time a column is.

Owner: Travis.

## D-032 (2026-09-21): Pickers, one line per group, and no Track in the row editor — Status: ACCEPTED (Travis's call)
The editor was a two-column grid of identical text boxes, fifteen of them, which scrolled. It is now laid out a line at a time — session title and location; date, start and end; the presentation's start, end and duration; each presenter's first name, last name and email — with a control chosen per field rather than one control for everything.

**A time typed as text is a time that can be typed wrong.** `h:mm AM/PM` is the format the sheet asks for and the format the parser accepts, and neither fact helps the person who writes `3.30pm`. Times are `<input type="time">` and the date is `<input type="date">`; both hand back values the importer already reads (`HH:MM` is accepted by the clock rule, ISO by `toCalendarDate`), so nothing about the parsing changed to accommodate them. **The date picker was not asked for** and is included because it is the same one-line change against the same class of mistake — mm/dd/yyyy typed by hand is the single most error-prone cell in the sheet. Easy to revert if it is unwanted.

**A picker cannot show a value it cannot parse, and blanking it would destroy the evidence.** A cell reading `half past three` has no representation in a time input, and rendering an empty picker would silently discard the very thing the operator opened the row to fix. `toTimeInput`/`toDateInput` return `null` for such a value, and the field falls back to a text box holding it, outlined in the blocking colour, with "Not a time we can read — clear it to use the picker."

**The duration slider goes to 240, not the template's 999.** Five-minute steps over 999 minutes is two hundred positions to land on 45; a slider that cannot be aimed is worse than the number it replaced. 240 covers any real presentation. A file carrying more is **shown, not clamped** — the value appears with a note and a `Clear` button, because silently rewriting an operator's data to fit our control is the one thing a picker must never do. Zero means "not set" rather than a zero-minute presentation, so the slider at rest and an empty cell are the same thing.

**`Track` is gone from the editor.** DXG's sheet has no such column (D-029), so it was a box nobody could be asked to fill from the file in front of them. The importer still reads a `Track` column when a file supplies one, and a row's existing value survives editing because only changed cells are sent. Owner: Travis.

## D-033 (2026-09-21): Presenters are a list of up to six, and the editor's groups are boxed apart — Status: ACCEPTED (Travis's call)
`speaker2.*` was a second set of fields bolted beside the first, so there could never be a third. Presenters are now a list: `PRESENTER_PREFIXES` generates the fields, the importer collects everyone a row names into `StagedRow.presenters`, and the commit loops. Six is the cap.

**Six, and the cap is a judgement not a limit of the schema.** `speaker_assignments` would take any number; the mapper, the template and the editor all have to enumerate them, and six columns of each kind is already three times what any DXG sheet has carried. A seventh presenter column maps to nothing rather than silently becoming the sixth — a test holds that.

**Removing a presenter shifts the ones below it up.** Clearing in place was the easier implementation and the wrong behaviour: it would leave presenter 3's details in a block the next render labels "Presenter 2", or — worse — leave a hidden block still holding a name, which is how somebody nobody meant to keep gets imported. Verified by filling three and removing the middle: the third moved up, the count fell, and the import wrote exactly the two that remained.

**The organization belongs to presenter 1 only.** DXG's sheet has one organization column and it sits inside presenter 1's block. Applying `row.organization` across the loop — which the naive generalisation does — would have put the first presenter's employer against the name of every co-presenter.

**The groups are boxed rather than merely headed.** A heading over a continuous run of inputs still reads as one long form, and this form has two sets of times in it: a session's end and a presentation's start sat adjacent and looked like the same kind of thing. A border costs a little height and removes the question.

**The slider's floor is 5, not 0.** A zero-minute presentation is not a thing, so the lowest position the control can reach is the shortest real one; "not set" is still reachable through `Clear`, and remains what an untouched slider means. `Clear` moved onto the label line — beside the slider, in a third of a 560px dialog, it was clipped off the edge, which the screenshot showed and the code did not.

**The dialog is 560px, down from 760.** Three-up lines survive it because they wrap on `auto-fit` with a floor rather than being crushed: one line at 560, two on a phone, no breakpoint to maintain. Owner: Travis.

## D-034 (2026-09-21): Cross-event authorisation, finished — the event is resolved from the resource, and roles are held on it — Status: ACCEPTED
D-025 said the event check belonged at `scopeFor` because "this is the single place every event-scoped route passes through, so a route added tomorrow inherits the rule instead of having to remember it". That was true of the eighteen routes whose path contains `/events/{eventId}/`, and false of the twenty that name a resource directly: `GET /slots/{id}` never mentions an event, so `scopeFor(req)` was called with nothing to check and the guard did not run. Demonstrated before this change: an account with no role at all on an event read that event's talk, its inspection findings and its comments, and **wrote an internal comment on it** — while the three parent-routed surfaces beside them returned 403.

**The event is now resolved from the resource, in middleware, keyed by URL shape.** A table maps each prefix to the SQL that finds the owning event — slots directly, file versions through `files`/`slots`, findings through the version, rooms, room files, SRR check-ins, speakers, archive packages. Matching on the path rather than on Express route params is deliberate: `app.use` middleware never receives params, and a table keyed by prefix means a route added under an existing one inherits the rule for real this time.

**The middleware has to run after the principal exists, and nearly did not.** Registered where it was first written it sat above the session middleware, so `principal` was always undefined and every request fell straight through — a check that passes everything, which is worse than no check because it looks like one. Caught by reading the registration order, not by a test: the suite was green either way, because the routes it covered were refused by `scopeFor` regardless.

**A missing resource is 404 and another event's resource is 403.** Collapsing them would tell a project manager who mistyped a URL that their own talk had vanished. These are staff-only routes behind a session and the ids are UUIDs, so confirming existence is not a practical enumeration risk.

**The refusal is recorded.** BUILD_SPEC I-4 requires cross-event access to be "blocked, logged and alerted"; only the blocking existed. Each refusal now appends `security.cross_event_attempt` to the hash-chained audit against the event that was reached for. Alerting remains unimplemented and is not claimed.

**Roles are now held on an event, which is what `event_roles` always stored.** `rolesFor` selects `DISTINCT role` with no event filter — right for "may this account use the staff area at all", wrong for everything else. `actorFrom` filters the principal's roles to the request's event before handing them to the domain, so `hasAnyRole(actor, atLeast("presentation_manager"))` finally asks whether they manage presentations *here*. Before this, a room technician on this event who managed presentations on any other could waive blocking findings and roll back approved versions on this one. `platform_admin` survives the filter, for the reason D-025 gives.

**Granting a role is scoped too, and it is the escalation that made the rest moot.** `POST /admin/users/{id}/roles` takes its event in the body, where the path resolver cannot see it, so it asked the flat question and a project manager on one conference could grant themselves any role on another. The handler now names the event before authorising.

**Thirteen cases in `tests/invariants/cross-event.test.ts`, proved one half at a time**: reverting the path resolver fails 7 of 11; reverting the event-scoped roles fails the waive case; reverting the role-grant scoping fails the escalation case. Two of those tests first passed for the wrong reason — the resolver refused them before the role check was reached — and needed an actor who *is* on the event but holds the wrong role there, which is why the suite creates two accounts rather than one.

**What this costs.** One indexed lookup per request that names a resource directly, before the handler's own transaction. Negligible against the NFR budgets, and the alternative — threading the event through twenty handlers by hand — is the arrangement that produced this defect.

~~**Still open, and not addressed here: RLS is inert.**~~ — **closed 2026-09-21 by D-035.** `db/migrations/005_rls.sql` is correct, but the application connects as `PGUSER=pmp`, the compose superuser, which bypasses every policy. `scopeFor`'s own comment says "RLS — not a hardcoded id — decides what it can see", and for client-side accounts that is currently backed by nothing. This change puts the application-layer check in place everywhere; the database-layer one still needs the app to stop connecting as a superuser. Owner: Travis.

## D-035 (2026-09-21): The application connects as `pmp_app`, so row security finally applies to it — Status: ACCEPTED
Migration 005 built the entire client-isolation story in August: row security enabled *and* FORCEd on every tenant table, a policy per table granted `TO pmp_app`, UPDATE and DELETE revoked on the append-only tables. Then the application connected as `pmp` — the schema owner, and a superuser.

**A superuser bypasses row security, so every one of those policies has been dead since the day it was written.** Demonstrated at the start of this session and again before the fix: a session scoped to a client id that does not exist read every event, every speaker and every file version in the database. `scopeFor`'s own comment says "RLS — not a hardcoded id — decides what it can see", and for client-side accounts that was backed by nothing at all.

**The fix is one line of configuration and a migration that makes it possible.** `pmp_app` was created `NOLOGIN`, which is why it was never used; `011_app_role_login.sql` gives it LOGIN, re-grants on every table and sequence (005's one-time `ON ALL TABLES` never covered the tables migrations 006–010 added), sets default privileges so the next migration's tables are covered without anyone remembering, and re-applies the append-only REVOKEs *after* the blanket grant — which would otherwise hand back exactly what 005 took away. `packages/db` now has two pools: the application's, and the owner's for migrations and the seed, which are the only things that need DDL.

**The credential is deliberately not in the migration, and the reason cost an hour.** The first version ended with `ALTER ROLE pmp_app WITH LOGIN PASSWORD '…'`. A role is cluster-wide and a migration is per-database, so migrating a *second* database silently rotated the password the first one was using — which is precisely what happened, twice, and presented as "password authentication failed" on a database nobody had touched. It is also the wrong place for a secret: the file is in the repository. `scripts/ensureAppRole.ts` sets it from `PGPASSWORD`, and `db:migrate` and `db:reset` call it.

**What it costs.** Nothing the application does, verified: 208 unit tests, 88 invariants and the whole staff surface behave identically. What the application *cannot* do any more is the point — it owns nothing, cannot create or alter a table, cannot `SET ROLE` back to the owner, cannot update or delete an audit record, and cannot read the migration ledger. Four of the twelve cases in `tests/invariants/rls-isolation.test.ts` assert exactly those refusals.

**The suite is the other half of this decision, and could not have been written before.** Isolation between tenants is untestable with one tenant, and the seed has one client — so it makes a second, proves each sees only its own rows through a bare `SELECT` with no `WHERE` clause, proves a write into the other client is refused by `WITH CHECK` rather than by the application, and takes both away again. **Reverting the connection to the owner fails all twelve.**

**Still not closed:** `users`, `event_roles`, `venues`, `client_grants` and `retention_policies` carry a `USING (true)` policy from 005 — RLS is on and the posture is explicit, but the rows are app-mediated because those tables have no `client_id`. 005 says tightening them waits on the role × permission matrix (P0-E8), and that is still true. Owner: Travis.

## D-036 (2026-09-21): An unfinished event is resumed, not reopened as a running one — Status: ACCEPTED (Travis's finding)
Every card in the portfolio linked to `/events/{id}`, drafts included. Travis: clicking an unfinished
event should go to the create-event flow, not the command centre.

**The command centre cannot describe a draft, and did not admit it.** Opened on an event with no
rooms, no sessions and no talks it rendered a green `live` indicator, `0 / 0` collected, `0 / 0` rooms
ready and *"Nothing at risk — every talk is synchronized onsite."* Every one of those is the
reassuring reading of an absence. It is the same defect the sixtieth entry fixed in the header, in a
different place: a screen stating operational facts it has no basis for.

**And the setup that event still needed was reachable from nowhere.** The wizard held its state in
React only and always started at step 1, so a draft abandoned at any point could not be picked up
again — `/events/new` would have created a *second* draft beside the first. The three abandoned
drafts in the development database are what that looks like after a fortnight.

**The rule lives on the command centre, not only on the card.** A draft that reaches `/events/{id}`
is redirected to `/events/new?event={id}`. Putting it only on the portfolio link would have fixed the
click Travis reported and left the sidebar's event switcher — which lists drafts too — pointing at
the same dead end, along with any bookmark.

**Resuming means the draft has to carry back what was typed.** `EventDraft` was `{id, name, status,
rooms, tracks, days, settings}`, which is not enough to refill step 1: venue, timezone and both dates
were written at creation and never read again. It now carries those, plus `branding` for step 4 and a
`sessions` count — the durable form of the question D-027 gates steps 3 and 4 on. `imported` only
ever knew about an import performed in the same browser session, so on a resumed draft it is null
however complete the agenda is; `commitImport` writes sessions, so counting them is the answer that
survives leaving the screen.

**Step 1 is editable while the event is a draft, and this is the half that could have gone wrong
quietly.** Re-showing the boxes without saving them would have been a form that accepts typing and
discards it — the trap D-033 removed from the row editor, arriving by a different door, and worse
here because a wrong date is exactly the reason someone abandons setup. `PATCH /events/{id}` takes
`basics` now, sharing one `checkBasics` with creation so the two doors cannot drift, and the wizard
sends it only when something actually changed, so returning to a draft and pressing on does not
rewrite its dates or write an audit record claiming it did.

**Editing dates moves the event's days, which is where the danger is.** Days are reconciled to the
new range — missing ones inserted, uncovered ones deleted. A day carrying sessions is refused
(`events.days_conflict`, naming the day), not cascaded: the wizard cannot reach that state, because
step 1 sits behind an agenda-gated step 2, but the endpoint can be called directly and a silent
cascade would drop an imported agenda on a mistyped date. After activation the basics are refused
outright (`events.not_a_draft`) — dates, timezone and venue are load-bearing for sessions, room files
and every deadline computed from them by then, and moving them is a rescheduling job, not a
correction.

**A venue row is never renamed in place unless this event is the only thing pointing at it.**
`duplicateEvent` copies `venue_id`, so editing the venue on a duplicated draft would have renamed it
under the event it was copied from.

**Two things the taxonomy got wrong, found by the tests rather than by reading.** `statusFor` matched
`.conflict` and nothing else, so `events.days_conflict` went out as `400 Malformed request` — which it
is not; the rule now accepts `_conflict` too. `events.not_a_draft` joined the 422 group, per the
comment already in that function: a well-formed request refused by a rule is unprocessable, not
malformed.

Proved by reverting: `tests/invariants/draft-resume.test.ts` fails **10 of 10** without the change and
passes 10 of 10 with it. The two most useful failures are the ones that returned `200` — before this,
`PATCH` accepted a `basics` body on a draft and on an *activated* event alike, and silently ignored
both. Owner: Travis.

## D-037 (2026-09-21): An event opens on what it is; screen 18 exists — Status: ACCEPTED (Travis's call)
Travis: clicking an event should show the event's details, not the command centre. There was no such
screen: the 17-screen inventory (D-010) has *Presentation detail* for a talk and nothing for an event.
Options weighed with Travis were an expand-in-place card and reusing the wizard as a details view; he
chose a real screen, so the inventory grows by one and this is the deviation record for it.

**The gap it closes is larger than the click.** Everything the wizard sets was written once and then
visible nowhere: the **timezone every displayed time in the product renders in**, the upload deadline
that closes the speaker portal, the reminder cadence, the accent colour, and the rooms, tracks and
days the agenda created. The command centre answers one question — how is this event going — and
after D-036 the wizard refuses an activated event, so a wrong timezone on a live event could not be
found, let alone corrected.

**Two kinds of field, and the difference is stated rather than implied.** A **name** and a **venue**
are labels: correcting either changes what people read and nothing else, and both are wrong often,
because an event is created before its venue is confirmed. The **timezone** and the **dates** are
load-bearing — every session time, deadline and room file is set against them. So D-036's blanket
`events.not_a_draft` is **narrowed here to exactly those three fields**, and the refusal names them.
That is not a reversal: it is the rule D-036 gave a reason for, applied to the fields the reason was
about. Name and venue stay correctable for the life of the event; moving an event remains a re-import,
not an edit.

**The screen shows the locked fields rather than hiding them.** Leaving the timezone off would hide
the thing every time in the product depends on; rendering it as an input the endpoint then refuses is
the D-033 trap again. It is shown, locked, and told why.

**And a live authorisation hole, found by probing the routes this screen was about to put a UI on.**
`POST /events`, `PATCH /events/{id}`, activate and duplicate took a staff session and an event scope
and asked nothing further, though SCREEN_SPECS §2 has said PjM/PM/Admin since it was written.
Demonstrated before the fix: **`t.okafor`, a room technician on MedTech Forward and nothing else
there, set that event's upload deadline to 1999-01-01 and its accent colour, and was answered 200.**
The deadline is what closes the speaker portal, so an account whose authority is custody of one room
could lock every speaker on the event out of submitting — or reopen a closed one — and the accent it
also rewrote is on every message those speakers receive. Gated on `atLeast("presentation_manager")`,
which is exactly PjM/PM/Admin; `room_technician` is deliberately not on that ladder, because its
authority is physical custody rather than seniority.

**Creation asks a flat question, and that is the one place it should.** There is no event yet to scope
to, so a manager on any event may create a new one — the same exception D-025 makes for
`platform_admin`, for the same reason: creating an event is done from outside every event and reaches
into nothing that exists.

Proved by reverting the gate: the four cases naming the technician's writes fail, and the three that
do not depend on it stay green — which is the signature to want, since a suite that goes all-red on a
revert is not discriminating between causes. Owner: Travis.

## D-038 (2026-09-21): An event cannot be activated without an agenda — the API says so now, not just the browser — Status: ACCEPTED (Travis's call)
Travis, reading `Sessions 0` on a live event's details screen: is a session required on each event?
It was, and it was not. Two doors, two answers.

**Through the wizard, yes** — D-027 makes step 2 mandatory and `commitImport` is what writes sessions,
so the product's own path could not produce an event without them. **At the API, no**: `activateEvent`
checked `rooms.length > 0 && days > 0` and never counted sessions, so
`POST /events` → `PATCH {rooms}` → activate produced a live event with no agenda. That path was not
hypothetical — `tests/invariants/event-configuration.test.ts` used it to get a live event to test
against, which is how confident the loophole was.

**So the rule was written down and unenforced.** D-027: an event without an agenda "is not a
partly-configured event, it is an empty one". SCREEN_SPECS §2, as an acceptance criterion: "With no
agenda committed … an event cannot be activated." Both true of the forward button and the step chips,
neither true of the one function where activation actually happens. This is the same shape as D-025
(the rule lived in one layer and the other did not ask) and as migration 005 (written correctly and
never run).

**What an empty live event costs.** No sessions means no slots, so no talks: nothing to collect,
review, sync or archive. It reports `0 / 0 collected` for ever and sits on the portfolio
indistinguishable from an event whose speakers simply have not uploaded yet — the one place a project
manager looks to see what needs chasing.

**The refusal names the missing piece rather than the rule.** Rooms, days and sessions all come from
the same commit, so in practice this is one condition stated three ways; it is still listed field by
field, because "this event needs an agenda" is not something an operator can act on and "it has no
sessions" is.

**A duplicated event is now refused too, and that is intended rather than collateral.** FR-EVT-002
copies structure and no content — deliberately, so last year's decks cannot appear in this year's
event — so a duplicate arrives with rooms, tracks and days and an empty agenda, which is exactly the
shape this refuses. It has no talks either; activating it would build the same shell by another route.
Covered by its own case rather than reasoned about.

**The seeded events are untouched and stay inconsistent with this rule**, which is worth stating
plainly: `packages/db/src/seed.ts` writes `status: 'active'` straight into its INSERT and never calls
`activateEvent`, so `NeuroSummit Spring 2026` and `OrthoWorld Congress 2026` remain live with zero
sessions. They are fixtures for the portfolio and Room sync screens. Nothing in the product can now
*create* that state; the seed is not "in the product" and was left alone rather than quietly
rewritten.

Proved by reverting: exactly one case fails — the new one — and the other eight stay green. Owner: Travis.

## D-039 (2026-09-21): The preview refuses what the database would, and the duration says when it is ignored — Status: ACCEPTED (Travis's finding)
Travis, from the row editor: presentation start 5:10 PM, end 5:25 PM, duration 55 min — does that make
sense? It did not, and checking why turned up three ways to crash the import.

**The duration question first.** The rule is sound and predates this: `Presentation Duration` is
consulted only when no end time was given, because "a sheet carrying both and disagreeing means the
published end wins — that is the one an attendee was told". So 5:10–5:25 imports as fifteen minutes
and the 55 is discarded. **The screen never said so anywhere near the control.** The explanation sat
in a sentence at the top of the box, and beneath it a live, draggable slider read `55 min` beside a
fifteen-minute window — an operator could adjust a number that would be thrown away, and a careful
one stopped to ask whether the product had noticed. The slider is disabled when a readable end time
is present, reads `not used`, and a note says what the times give, what the file said, and how to
make the duration count (clear the End). **The file's number is not overwritten with the real
window** — it is what the sheet said, and rewriting an operator's data to agree with our arithmetic
is what D-032 refused to do for this same control.

**And the three crashes, found while checking the rule.** Each passed the preview with **zero
blocking errors** and failed the commit with `500 Unexpected server error`, naming no row, after the
operator had reviewed the whole file and pressed Import:

1. a presentation ending before it starts (`slots` has `CHECK (ends_at >= starts_at)`);
2. a session ending before it starts (`sessions` has `CHECK (ends_at > starts_at)`);
3. **a file with no Session End column at all** — `endsAt` falls back to the start, so `ends_at`
   equals `starts_at` and the strict check refuses it.

**The third is the one worth pausing on, because it was a split between two lists that both claimed
to be the source of truth.** `TEMPLATE_COLUMNS` marks Session End `required: true`, DXG's own sheet
prints REQUIRED under it, and `REQUIRED_FIELDS` — the constant the screen and the row editor consult
— did not include it. That is the fifty-third entry's finding repeated: `session.start` was "never
actually required" for the same reason. Adding it to the constant was *still* not enough, because the
per-row `missing` list is written out field by field rather than derived from it. Both now agree, and
the comment says why the duplication exists (one date parse covers two fields).

**The commit-side check was a hand-maintained subset of the preview's, and now checks the values it
is about to insert.** `commitImport` decided "blocking" from `!row.title || !row.room ||
!row.starts_at` and never saw the issues list at all — it takes rows from the browser, and a client
is not a place to hold a rule. It now also refuses a row whose own instants run backwards, which is
the same question the database asks, in the same terms, one layer earlier.

Proved by reverting: the three new cases fail without the guards and pass with them, while the
zero-length presentation case — legal, since `slots` allows `>=` where `sessions` requires `>` — stays
green in both directions, so the suite is checking the line the schema actually draws rather than a
rounder one. Owner: Travis.

## D-040 (2026-09-21): Duration is shown, never set — the slider goes — Status: ACCEPTED (Travis's call, supersedes the D-032/D-033 slider)
Travis: duration can be calculated from the start and end times, so the slider is not needed — am I
right? Yes, and the reason is stronger than redundancy.

**A duration is stored nowhere.** No migration creates a column for it; `slots` holds `starts_at` and
`ends_at` and that is all. The importer only ever turns a duration into an end time. So it was never
a second fact about a presentation, only a second *spelling* of the one the Start and End already
give — and two editable spellings of one fact is exactly how a row comes to read 5:10 PM → 5:25 PM
beside "55 min", which is the contradiction D-039 was asked about the same day.

**Where it is genuinely not derivable, it is still not needed.** A row with a start and no end has
nothing to compute a length from, and there the file's duration decides the end. But the operator can
say the same thing by setting the End, which sits immediately beside it. The one thing lost is mental
arithmetic — a 45-minute talk from 13:07 now means typing 13:52 — and the slider could not have
expressed that anyway, since D-033 fixed it to 5-minute steps.

**It is still shown, because a file's own number is evidence.** A sheet claiming 55 against a
fifteen-minute window is a disagreement the operator should see, not one the product resolves in
silence. The display always names where the number came from, so the two kinds are never confused:
`15 min · from the times above`, or `45 min · from the file — ends 13:45`, or `90 min · from the file
— not used, the presentation has no start`, or `not set`. When the file disagrees with the times it
says so and says which wins.

**What this deletes:** the range input, `DURATION_MIN`/`MAX`/`STEP`, the floor of 5 (D-033), the
clamp-and-explain path for a file carrying more than 240 (D-032), the Clear button, the disabled state
and the "not used" wording added hours earlier in D-039. The importer is untouched — it still reads a
Duration column from any file that has one, and the precedence rule is unchanged.

**Superseding two of Travis's own decisions**, at his request: D-032 asked for the slider and D-033
set its floor. Neither is reversed on a matter of taste — the reason they are gone is that the field
they controlled turned out to be derived rather than stored, which neither decision knew at the time.

Verified against all five states the field can be in. Owner: Travis.

## D-041 (2026-09-21): A presentation cannot escape its session, and the duration box says 0 — Status: ACCEPTED (Travis's call)
Three requests in one: drop the Presentation box's explanatory note, show the duration in a box like
the fields beside it, and stop an operator setting presentation times outside the session's.

**The duration keeps the shape of its neighbours.** Start, End and Duration describe one thing, and a
line of prose among two boxes read as a different kind of statement. It is a disabled input now,
showing a value and nothing else. **Falling back to `0 min`** rather than an empty box is Travis's
call and is defensible on its own terms: a presentation with no times of its own has no length of its
own — it runs with its session — and zero says that in the same shape as every other value the field
shows.

**What the removed text cost, said plainly.** The note that named a number's origin
(`from the times above` / `from the file — ends 13:45`) is gone, and with it the line that appeared
when a file's duration disagreed with its times (`The file says 55; the times win.`). A sheet claiming
55 against a fifteen-minute window now shows `15 min` and no trace of the 55. The resolution is
unchanged and correct — the published end has always won — but the disagreement is no longer visible
to the operator. Recorded here rather than argued: it is a deliberate trade of evidence for quiet,
and it can be restored in one line.

**A presentation happens inside its session, and nothing enforced it.** `slots` and `sessions` carry
their times independently, with no constraint relating them, so a talk starting before its room opened
or running past the session it belongs to imported cleanly and reached the room schedule and the
speaker's portal looking authoritative. Unlike the D-039 checks, no database error was waiting to catch
this one — it would simply have been wrong.

**Enforced in both places, deliberately.** The pickers carry `min`/`max` from the session's own times,
which is what makes the rule *reachable* — the operator cannot step or type outside it, and an
out-of-range value turns the field the blocking colour (a new `input[type=time]:invalid` rule, scoped
to time and date so that merely-empty inputs elsewhere are unaffected). But `min`/`max` is a hint: the
value still lands if pasted. So `buildPreview` raises a blocking issue and `commitImport` refuses the
row against the instants it is about to insert. Both sides derive the bound from the same two fields
on the same screen, so there is no second copy of the rule to drift.

**Inclusive at both ends**, because a session with one talk filling it is the ordinary case, not an
edge case.

Proved by reverting: the three bounds cases fail without it and the rest stay green. One older case had
to be rewritten — the backwards-presentation row's times sat outside its session too, so it was
tripping two rules at once and asserting it tripped one. Owner: Travis.

## D-042 (2026-09-21): The wrong time is unreachable, not merely refused — Status: ACCEPTED (Travis's call)
Travis, on being shown *"The presentation ends at 03:15 and starts at 09:30 — it cannot end before it
starts"*: instead of an error, make the boundary so the operator cannot select a time outside the
session; and if there is any error, disable Save.

**The error he saw was the system working, and that is the problem.** D-041 bounded the presentation
pickers by the session, but `min`/`max` on a time input only *marks* a value invalid — stepping past
the bound is refused, typing past it is not. So the value was accepted, the row was saved, and the
server explained afterwards what should never have been offered.

**Each clock is now fenced by the ones it must agree with**, not merely by the session:

| Field | min | max |
|---|---|---|
| `session.start` | — | session end |
| `session.end` | session start | — |
| `slot.start` | session start | the earlier of the slot end and the session end |
| `slot.end` | the later of the slot start and the session start | session end |

**The bounds are mutual, which is what stops this becoming a trap.** A row arriving 10:25 → 10:10 has
both fields out of range and no obviously legal move; because each reads the *other's current value*,
correcting either one puts the other back in range immediately. Verified: fixing only the end moved
the start's `max` from 10:10 to 10:45 and the untouched start went valid.

**Save is gated on `:invalid`, read from the inputs themselves.** Not on a second copy of the rules —
the browser's verdict on the `min`/`max` above is the same verdict the red borders show, so the button
and the borders cannot disagree. Deliberately **not** gated on `problems`, the issues the server
returned for the row: those are what the operator opened the dialog to fix, and disabling Save on them
would make a blocking row permanently unfixable.

**The server checks stay, and the reason is worth stating.** A pasted value ignores `min`/`max`
entirely, and nothing in a browser is a rule. `buildPreview` and `commitImport` keep refusing what
they refused before; what changed is that an operator working normally will never meet those messages.
This is the same division as D-027 — the screen makes the correction possible, the server decides
whether it is correct.

**No automated coverage for the client half**, and this is a real gap rather than an omission: the
repo has no component-test harness (`npm test` runs `node --test` over `packages/*` and `apps/*/src`,
and BUILD_SPEC §16's Jest/Testing Library layer does not exist yet). The bounds and the Save gate are
verified in the browser and recorded in PROJECT_STATE; the rules they mirror are covered by the API
suites. Owner: Travis.

## D-043 (2026-09-21): The presentation's clocks become a list of the session's own times — Status: ACCEPTED (Travis's call, amends D-042)
Travis, shown Chrome's time dropdown offering 07, 08, 09, 10, 11, 12, 01 on a field bounded to a
09:00–11:00 session: we should not give the user the option to select a time outside the session.

**With a native time input we cannot.** `min` and `max` do not filter that dropdown — Chrome lists
every hour of the day and uses the bounds only to mark the result invalid afterwards. D-042 made the
wrong value *refused*; it could not make it *unoffered*, and the difference is the whole of this
request.

**So the presentation's two clocks are a `<select>` of the times the session allows**, on a five-minute
grid, bounded exactly as D-042 bounded them: the start runs from the session start to the earlier of
the slot end and the session end, the end from the later of the slot start and the session start to the
session end. A two-hour session yields twenty-five options. The empty option reads
`— runs with the session`, which is what an absent slot time has always meant.

**A time the file supplied that the window does not contain is kept and named**, as
`11:45 AM — outside the session`, with the field in the blocking colour and Save refused. Dropping it
into the list would be silently replacing the operator's data with the first legal option, which is
what D-032 forbade for this same screen; hiding it would leave the field showing a value the row does
not hold. Choosing any legal time removes it, and the option disappears with it.

**The session's own clocks stay native inputs**, and the asymmetry is the point rather than an
oversight: a presentation's time is *chosen from inside a known window*, which is what a list is for,
while a session's is simply stated. Its only bound is its own other end, so enumerating it means 288
options for a day nobody scrolls.

**Save now also refuses a stranded dropdown.** `input:invalid` is the browser's verdict on `min`/`max`
and says nothing about a `<select>`, so the gate reads `input:invalid, [aria-invalid="true"]` — the
same one check covering both controls.

**The server rules are untouched and still decide.** Nothing in a browser is a rule; what changed is
that an operator working normally can no longer produce the value the server would refuse. Owner: Travis.

## D-044 (2026-09-21): The DXG dashboard's date and time picker, ported — Status: ACCEPTED (Travis's call)
Travis: check the DXG dashboard's date and time picker and implement the same style. It is
`react-datepicker` 9.1.0 + `date-fns` 4.1.0 in `dxg-rfp-tool-dashboard`, themed by ~420 lines of
`dxg-datepicker` CSS, with a custom month/year header, 15-minute time intervals and a `Time` caption.

**Two new runtime dependencies, which BUILD_SPEC §17 puts in "ask first".** Put to Travis with the
alternatives; his call was the same library with this app's colours. Eight packages arrive in total —
react-datepicker, date-fns, clsx and five `@floating-ui`/`tabbable` — against a control-center that had
four. The two `npm audit` findings are pre-existing `postcss` via `next`, not these.

**Ported, not copied.** Every colour is re-tinted to this app's tokens: the dashboard's accent is teal
`#1DBFD3` and this product's is cyan `--blue #44C7F4`, and VISUAL_ACCEPTANCE §2.4 requires colours to
derive from the baseline's tokens. Shape, spacing and behaviour are the dashboard's; the palette is
ours, so no screen gains a second accent and no deviation is logged. The dashboard's `.dark` variant is
dropped (this app has no dark scheme) and its `lucide-react` chevrons are inline SVG — four arrows are
not worth a ninth package.

**The field speaks strings, not `Date`s.** `YYYY-MM-DD` and `HH:MM` are what the importer reads and
what every cell already holds, so the conversion happens at the edge of the component and the
calendar's `Date` habit stays out of the row editor. A day is built at noon rather than midnight, since
a midnight `Date` can slip across a daylight-saving boundary and only the calendar day is ever read
back.

**The library cannot shorten its time list, and that had to be found in its source rather than assumed.**
`includeTimes`, `filterTime` and `minTime`/`maxTime` all feed one function, `isDisabledTime`: they add
a `--disabled` class and refuse the click, while the list stays the full ninety-six entries of a day.
Scrolling a whole day to reach the twenty minutes a session allows is offered-but-refused, which is
what D-043 set out to stop — so the disabled entries are hidden in CSS, with the selected one exempt so
a time the file supplied never vanishes from the field that exists to correct it. **Disabled *dates*
are deliberately left visible and struck through**, because that is how the dashboard shows them and it
is what Travis pointed at.

**This replaces the hand-rolled `<select>` of D-043**, which existed only because a native time input
would not withhold an option. The rule it enforced is unchanged and still enforced server-side.

Applied to every date and time field in the product: the row editor's session date, session clocks and
presentation clocks; the create-event wizard's start and end dates, each bounded by the other; and the
event details upload deadline, bounded by the event's own start. Owner: Travis.

## D-045 (2026-09-22): An agenda can be typed in, not only uploaded — Status: ACCEPTED (Travis's call)
Screen 3 offered one way in: upload a spreadsheet. An event whose schedule is small, or not yet in a
file, had to be turned into a spreadsheet first purely to satisfy the importer. **Enter manually** is
the second way in, beside **Choose file…** and the template download.

**It is the same import, with an empty file.** A manual agenda holds the template's headings and no
data rows; the rows come from a new `blankRows` input to `buildPreview`. Everything downstream is the
path a file already takes — auto-mapping, per-row validation, the row editor, the (room, start, title)
match key, the venue-timezone conversion and the all-or-nothing commit. A typed row and an uploaded row
are indistinguishable by the time anything is written, so there is no second validator to keep in step
and no second way for a session to reach the database.

**Typed rows are appended after parsing, not written into the body as blank lines.** `parseCsv` drops
a row whose every cell is empty (`packages/files/src/sheet.ts`), so blank lines in the file would be
gone before they could be filled in — the first attempt produced an import with no rows in it. A
regression test asserts the parser still drops them, so the reason this indirection exists stays
visible.

**Cells are still the unit of edit.** A typed row is filled through the same `POST /imports/:id/cells`
overrides a correction to a file's row uses, which is why no date parsing or timezone maths moved into
the browser.

**Rows may be added and removed only on a manual agenda.** On a file import the row numbers belong to
the file, and renumbering them would detach the operator's corrections from the rows they were typed
for; both routes refuse with `import.not_manual`. Removing a row re-keys the overrides above it, so the
values typed into row 3 stay with that row when it becomes row 2. The last row cannot be removed —
`buildPreview` rejects an import with no rows as an empty file.

**Typed rows are numbered from one.** A file's rows keep their file numbers, so an error names a row
the operator can go and look at. A typed agenda has no file to look at and its first row is internally
row 2 (the headings are row 1), so the screen counts from one instead. The internal number is unchanged
— it is what keys the overrides.

New: `POST /events/:id/imports/blank`, `POST /imports/:id/rows`, `DELETE /imports/:id/rows/:row`.
Owner: Travis.

## D-046 (2026-09-22): A blocking row blocks the import, not only a missing one — Status: ACCEPTED
Found while testing D-045. The screen decided whether an import could proceed from `row.missing`
alone — the required fields a row has no value for. A room that matches no room on the event is also
`blocking`, and is reported as such by `buildPreview`, but it has no missing field: the cell is filled,
just wrong.

So the **Import** button stayed enabled, the commit went through, and the typo became a **second room**
— `Main Hal` beside `Main Hall` — which is precisely the duplicate the room check exists to prevent.
Reproduced end to end before fixing: one row, one typo, `{"created":1}`, two rooms.

The screen now treats a row as blocked if it is missing a required value **or** carries any issue of
severity `blocking`, which is what SCREEN_SPECS §3 has always said ("a commit with blocking errors is
refused"). The same predicate colours the row and counts the KPI, so the banner, the chip, the disabled
button and the server's own verdict cannot disagree.

**Pre-existing, and not specific to typed agendas** — an uploaded file with an unrecognised room had
the same hole. D-045 made it much easier to reach, because a room typed by hand is a likelier typo than
a spreadsheet column, which is how it surfaced.

**Amended 2026-09-22 — the API is closed too.** The first note here said the commit "does not
re-validate", which was too broad. It did: `commitImport` already repeated six of the seven blocking
rules — empty title, empty room, unreadable date, backwards session, backwards presentation, and a
presentation outside its session — because the rows arrive from a browser and a client is not a place
to hold a rule. It missed exactly one, the seventh: a room matching nothing on the event. That single
gap is what let the typo through.

It now repeats that rule as well. The event's rooms are read once, before anything is written, so a
room invented by row 1 cannot silently validate row 2, and the refusal names the rooms it did not
recognise (`detail.unmatched_rooms`) — a caller that never saw the screen has nothing else to go on.
The condition is the preview's: only once the event has rooms, since the first import into an empty
event is what *defines* them.

**A second route to the same duplicate, closed with it.** Validation compares room names with
`normalise`, which folds separators and repeated spaces; the commit resolved the room with SQL
`lower()`, which does not. A name differing only in spacing passed the check and then missed the
lookup, and was created as a new room. Both ends now use `normalise`, and the lookup reads from a map
built once rather than a query per row — which also means two rows naming the same new room on an
empty event create it once.

Four cases in `tests/invariants/schedule-import.test.ts`, over HTTP rather than against the function,
because what was wrong was reachable without the screen's cooperation. Verified to fail with the
check disabled, so they cannot pass for the wrong reason. Owner: Travis.

## D-047 (2026-09-22): A cancelled dialog adds nothing — Status: ACCEPTED (Travis's report)
Reported against D-045: opening the new-session dialog and closing it without typing left a row
behind. Three changes of mind, three rows reading *missing · missing · missing*, each one blocking
the import until it was removed by hand.

The cause was the order. **+ Add session** appended the row on the server and *then* opened the
editor over it, so the row existed before the operator had committed to anything and Cancel had
nothing to undo. Correct for a row being corrected; wrong for a row being invented.

**The editor now opens over nothing.** A new session is a row-shaped object held in the screen — every
required field missing, no values — and saving is what appends it, in one request that carries the
cells (`POST /imports/{id}/rows` now takes them). Cancel clears local state and no request is made.
Adding rows and filling them separately is still supported for callers that want it.

**Abandoning the first row abandons the agenda.** The import has to hold at least one row, so
starting manual entry and cancelling straight away would leave a table of one empty row — the same
complaint, once instead of three times. The preview is dropped instead and the screen returns to
offering the three ways in. Only while that row is untouched: once it holds a value, Cancel means
cancel this edit, and an agenda already being typed is never discarded by it.

Two invariants pin the endpoint contract — a row added with cells arrives complete and already
timezone-converted, never blocking-then-filled.

**Amended: leaving with something typed now asks.** The above stops a cancelled dialog *adding*
anything; it does not stop one *losing* anything, and a half-filled session was still discarded in
silence. Cancel and the backdrop both now ask **Discard what you have typed?** with **Discard** and
**Keep editing** — but only when the boxes differ from the row behind them, so an untouched dialog
still closes on one click and the question never becomes noise. The question replaces the buttons
rather than joining them: a "Discard" sitting beside the "Save row" it undoes is a misclick waiting
to happen. The backdrop matters most here — a click anywhere outside the card, easy to hit by
accident, and previously the quietest way to lose a filled-in session. Owner: Travis.

## D-048 (2026-09-22): The drop area does one thing — Status: ACCEPTED (Travis's call)
The agenda step had grown three buttons of equal weight inside one dashed box — **Choose file…**,
**Enter manually**, **Download blank template** — under two lines of explanation, with the wizard's
own note above it. Travis called it congested. It was also incoherent: a dashed border is a promise
that a file can be dropped there, and two of the three things inside it had nothing to do with files.

**The box is now the upload and nothing else**, with the other two routes on one line beneath it:
*No file to upload? **Enter it manually** or **↓ Download the template***. Neither is a fallback for
the other, and neither competes with the drop target.

Worked against an uploading-media checklist; what it changed:

- **Empty state.** An upload icon, "Drop the agenda here", and *choose a file* for those who prefer
  it. Previously there was no icon and no indication the dashed box would accept a drop — it only
  looked like one.
- **Drag and drop.** It genuinely accepts a drop now, and says so: the border goes cyan, the field
  fills `--info-soft`, the icon darkens and the words become "Drop it here". `dragenter`/`dragleave`
  fire per element crossed, so the state is held by a depth counter rather than a boolean, which
  otherwise flickers off the moment the pointer passes over the text inside.
- **Constraints, stated up front.** `.xlsx or .csv · up to 64 MB`, and checked in the browser before
  anything is sent — a 60 MB `.pptx` is named and refused immediately rather than uploaded and then
  rejected. The limit is the server's own `limit: "64mb"`; it is written out rather than formatted,
  because `formatBytes` correctly says 67.1 MB and that reads like a measurement, not a rule.
- **Progress.** `uploadImport` moved from `fetch` to `XMLHttpRequest`, the only way to watch a
  request body go out, and reports real bytes. **Two phases, deliberately:** the bytes arriving is
  not the end of the wait, since the server then parses and validates every row — so the bar fills
  to "Uploading… 12 MB of 41.9 MB" and then says "Reading the file…" rather than sitting full while
  nothing appears to happen.
- **Outcome.** A refusal names the file and the rule it broke; success is the preview table, which
  already names the file it was read from.

**Not done, and why.** Retry/cancel/delete actions and multi-file lists do not apply: this is one
file that becomes a preview the moment it lands, the preview has its own actions, and "retry" is
dropping another file on the same box. A cancel button for an upload in flight is the one arguably
missing — it needs the XHR handle lifted into state, and a 64 MB ceiling makes the window small
enough that it was not worth the state. Owner: Travis.

## D-049 (2026-09-22): A row can be taken out of an uploaded agenda — Status: ACCEPTED (Travis's call)
D-045 allowed removal only on a typed agenda, on the reasoning that a file's rows belong to the file.
That protected the wrong thing. An agenda arrives with rows that cannot be completed or should not be
imported — a cancelled session, a row whose room does not exist — and because the commit is
all-or-nothing, one such row held up the entire import. The only way out was to edit the spreadsheet
and upload it again.

**Removal now works on any row, because it stopped renumbering.** The first implementation deleted
the row and shifted the ones below it up, which is what ruled a file out: an error naming row 12 has
to mean the twelfth row of the spreadsheet on the operator's screen, and `overrides` is keyed by row
number, so any slip in the re-keying silently reattaches a correction to the wrong session. A removed
row is now *skipped* in `buildPreview` — before anything is read from it, so it leaves the table, the
counts, the issue list and the commit together — and every other row keeps its number. The re-keying
code is gone, and with it the one place this could have gone quietly wrong.

**Reversible, and visible.** A removed row leaves the table, so without a note the count would simply
disagree with the file and nothing would say why. One line states how many went and offers them back
(`POST /imports/{id}/rows/restore`).

**The last row stays.** Whether a row is the last depends on the file, what was typed and what is
already out, and `buildPreview` is the only thing that knows all three — so the removal is applied,
the result inspected, and the cache put back if the import came out empty, rather than a second count
here that could disagree with it.

**Edit is now on every row too.** It appeared only on rows with problems, so correcting a row made
its Edit vanish — no way back to a value that is wrong rather than missing, which is exactly the
state a row is in right after someone corrects it.

Four invariants, including the one that would have broken under renumbering: a correction typed into
row 5 is still on row 5 after row 2 is removed. Owner: Travis.

## D-050 (2026-09-22): The agenda's location is taken as given — Status: ACCEPTED (Travis's call)
An agenda naming "Virtual" could not be imported. The importer refused any location the event did not
already have, so an event's first import defined its locations and every later one was forbidden from
adding another — and an agenda of online sessions was refused outright on any event that already had
a room.

**Travis's call: there is no room to match against, it is a session location.** The agenda is the
authority on where a session happens, which is also what DXG's own sheet calls the column
(`Session Location`, D-029). So an unrecognised location is created rather than refused.

**The typo protection survives as advice.** The rule existed to stop "Main Hal" becoming a second
room beside "Main Hall", and that is still worth catching — it just is not worth refusing an import
over, because the check cannot tell a typo from a location that is simply new. `closestRoom` already
made the distinction and nothing acted on it: it only speaks within an edit distance of two and stays
silent when two rooms are equally close. So a suggestion now reads *“Main Hal” is not on this event.
Did you mean Main Hall?* and its absence reads *“Virtual” is new — it will be added to this event*.
Both are warnings; neither blocks.

**This reverses the commit-side half of D-046.** That entry closed a hole where the commit did not
repeat the preview's room rule; the rule itself is now gone, so there is nothing to repeat. What
survives from it, and matters more, is the lookup: the commit resolves a location through `normalise`
rather than SQL `lower()`, so "Main  Hall" with a double space joins the existing location instead of
forking it. With unrecognised locations now created, that is the only thing standing between a stray
space and a duplicate.

**A consequence to be aware of.** Locations are `rooms` rows, and Room sync derives readiness from a
room agent's heartbeat — so a location with no agent, like "Virtual", appears there permanently
offline. Nothing is broken by it, but a virtual location is not a room anyone will install an agent
in, and Room sync has no way to say so. Worth a "no agent expected" flag on a room; not built.

Six invariants cover it, including both halves of the distinction. Owner: Travis.

## D-051 (2026-09-22): An import is recorded when it commits — Status: ACCEPTED (Travis's call)
`buildPreview` inserted a `schedule_imports` row and returned its id, so a record was written for
every *look* at a file. The preview is rebuilt on every correction, re-map, row added and row
removed, so one operator finishing one agenda left dozens of abandoned rows. Clearing Test Event
after a session of testing this screen turned up **82** of them against four sessions.

**The record is written by `commitImport` now**, once, when an agenda actually becomes sessions. A
preview is a read.

**The commit is keyed by the upload, not by a record.** It was `POST /imports/{importId}/commit`
where `importId` was the row the preview had inserted — the thing being removed. There is nothing to
name until the commit succeeds, so the staging session identifies itself with the same `upload_id`
that `cells`, `remap` and the row routes already use, and `import_id` is gone from the preview.

**Two consequences worth stating.**

*Authz.* The cross-event middleware resolved this route's event by looking the `schedule_imports` row
up, which no longer exists at that point, so its `/imports/…/commit` pattern is gone — leaving no
`/imports/…` pattern at all, since every id under that prefix is now a cache key. The event comes
from the cache entry and goes to `scopeFor`, which refuses a caller holding no role on it. That is
the stronger check of the two: a request body can claim any event, a cache entry cannot. The route
no longer reads `event_id` from the body at all.

*A commit needs a live staging session.* Committing used to work from the client's copy alone, so a
preview could be committed after the API had restarted and forgotten the upload. It now answers
`import.expired`, which is what the correction routes have always done — and is honest, because the
server cannot record what it no longer has.

**The record is more accurate than the one it replaces.** `diff` is the real outcome rather than the
preview's prediction, `row_errors` is empty by construction since a blocking row is refused, and
`status` is `committed` rather than a `validated` row flipped afterwards. The mapping is kept by
carrying the one each preview settles on in the cache entry — without that, an auto-mapped agenda
(the ordinary case) would have recorded none.

Two invariants: five rebuilds of a preview write nothing; a commit writes exactly one, with the real
diff and the auto-derived mapping. Owner: Travis.

## D-052 (2026-09-22): Two things the screen no longer needs — Status: ACCEPTED (Travis's call)
**The wizard's locked-steps warning.** Step 2 carried *"⚠ The event's rooms, days and sessions all
come from the agenda, so the remaining steps stay locked until it is imported. The draft is saved —
you can leave and come back to it."* It explained a disabled button and a saved draft in three
lines, above a step that already says both without words: **Save & continue** is visibly disabled,
and *Draft so far* shows `Rooms — none, import an agenda`. Removed; the behaviour is unchanged.

**`Download error report`.** A CSV of row · column · severity · problem, to carry back to whoever
produced the agenda. It made sense when the only way to fix a row was to fix the file and upload it
again — the report was the way out. Since then the row editor fills a row in place (D-027), a
correction is re-validated by the same code that rejected it (D-030), and a row that cannot be saved
is removed from the import (D-049). Nobody is trapped on this screen any more, so a list to take
away from it is answering a question that is no longer asked. `saveBlob` stays; the blank-template
download still uses it.

SCREEN_SPECS §3 updated — it specified both. Owner: Travis.

## D-053 (2026-09-22): A typed row is saved to the event, not staged — Status: ACCEPTED (Travis's call)
Travis, looking at a typed agenda: *"there is an Add session button, but why the Import 1 session
button given?"* Both said "session" and neither said which one finished the job. **Save row** filled
a row, **+ Add session** added another, and **Import 1 session** — a third verb, borrowed from the
file path — was the one that actually wrote anything. His answer: *when we click the save row, it
will automatically be added to the event.*

**So a typed agenda has no commit step.** `saveTypedRow` writes the session as the row is saved.
Staging and all-or-nothing remain for a *file*, where half a spreadsheet is not a schedule; a typed
row is entered deliberately, one at a time, and stands alone.

**A saved row remembers its session, and re-saving updates it.** Travis's call over reusing the
importer's `(location, start, title)` match key: under that key, renaming a session changes the key,
so the next save leaves the old session behind and makes a second. The row carries the id of the
session it created, and the id is re-checked against the event before use — it comes from an
in-memory staging entry and the session could have been deleted from another screen meanwhile. An
update writes every field, not just the end time: on a typed agenda any field can be the one being
corrected, including the three a file import treats as the key.

**Remove becomes a deletion, and asks.** Travis's call. A staged row is dropped from a list and needs
no confirmation because nothing exists yet; a live row is a session somebody typed, so the button
turns `danger`, names the session and where it is, and says the presenter assignments go with it.
Deleting is the only irreversible thing on this screen, so it is a dialog rather than an inline
two-step.

**Consequences worth stating.**

*No import record.* A typed agenda writes none — there is no import. Each session is audited
individually as `session.created` / `session.updated` / `session.deleted`, with `via: typed_agenda`,
which is a better record of what happened than one row claiming a bulk import.

*The wizard still unlocks.* Its later steps are gated on the event having a schedule, which it
learned from the commit callback. The first saved row now reports through the same callback.

*The last row still cannot be removed*, because an import needs one row to exist as a preview. A
typed agenda's final session therefore has to be deleted from elsewhere. Odd, and left alone rather
than guessed at.

Four invariants, including the rename case that decided the design. Owner: Travis.

## D-054 (2026-09-22): Four more things off the agenda screen — Status: ACCEPTED (Travis's call)
Removed in one pass, all for the same reason — each said something the screen already showed, or
something nobody could act on.

- **`1 session is on the event. Saving a row adds it; there is no separate import step.`** Added one
  change earlier to explain that a typed row saves itself (D-053). The row's own `on the event` chip
  says it per row, where it matters; the sentence restated it under the table. In the wizard the
  whole footer is gone with it, since its own Back and Save & continue sit directly below.
- **`The event builds itself from the agenda — rooms, tracks and days are created from it, so there
  is nothing to type twice.`** The wizard's step-2 intro. It described a mechanism rather than
  telling the operator what to do, above a drop area that says exactly what to do.
- **`N new · 0 updated · 0 unchanged — matched on room + start + title · times in America/New_York`**
  The sessions card's meta line. Three facts, all available better elsewhere: the counts repeat the
  KPI row directly above, the match key is machinery, and the timezone is already stated in the row
  editor where times are actually typed. Its removal is also what stopped the table overflowing.
- **The `Track` column.** DXG's sheet has no track column and the row editor offers no track field,
  so it rendered an em dash on every row of every agenda. A file that does carry a `Track` column
  still creates its tracks on commit — only the display went.

**Amended: the wizard's `Tracks` row went too.** *Draft so far* listed it beside Name, Days and
Rooms, showing the same em dash for the same reason. The panel is now the three things an agenda
actually fills in. `tracks` stays on the draft payload and on Event details and the client portal,
which show it where tracks exist.

SCREEN_SPECS §3 updated for the column list. Owner: Travis.

## D-055 (2026-09-22): Bulk remind actually sends — Status: ACCEPTED (Travis's call)
Found while answering what the wizard's `Reminders` field does. **Bulk remind** on the Speakers
screen raised the toast *"Reminder queued to the N speakers without a file"* and made no request —
its handler was `onClick={() => setToast(...)}`. The one control on that screen claiming an action
had happened was the one that had not.

**It calls `POST /events/{id}/comms/send` with `missing_only: true`**, rather than gaining a route of
its own. That endpoint already filters to the speakers whose talk has no file and carries the guards
that belong to sending: an event with no day or room cannot invite anyone, because the link would
point at nothing; a bounced or complained address is never written to again; and nobody receives the
same batch twice. A second route would have had to repeat all of it, or quietly not.

**It reports what happened.** `sendBatch` returns `{queued, skipped[]}`, and both are shown —
*"Reminder sent to 10 speakers"*, or *"Nobody was emailed — 10 already received this batch"*. A
button that lied about sending should not be replaced by one that is vague about not sending.

**Finding the template.** `communication_templates` are copied onto each event at creation, so the
reminder has no stable id and is matched by name, falling back to any template matching `/reminder/i`
and erroring clearly when an event has none.

**A limitation this inherits, not one it introduces.** `already_sent` is `EXISTS (… WHERE speaker_id
= … AND template_id = …)` with no time bound, so a speaker can be reminded **once, ever**, per
template. That is right for an invitation and wrong for a reminder — the `T-14 · T-7 · T-2` the
wizard describes needs three. Chasing the same speaker again currently means a second template.
Changing it affects the Communications screen too and is a decision about emailing speakers
repeatedly, so it is recorded rather than taken. **Taken in D-057.** Owner: Travis.

## D-056 (2026-09-22): `.env` is not loaded by anything — Status: NOTED
Checked before triggering a send, because `.env` sets `MAIL_TRANSPORT=ses` and the dispatcher reports
`transport=file`. Nothing in the repo reads `.env` — no `dotenv`, no `--env-file`, no
`process.loadEnvFile`. The database works because `packages/db/src/config.ts` defaults happen to
match `docker-compose.yml` exactly, so the file looks loaded without being.

`senderFromEnv()` therefore sees `MAIL_TRANSPORT` undefined and, outside production, returns
`FileSender` — the local stack cannot send real mail whatever `.env` says. That is the safe failure,
but it is luck rather than design, and the SES configuration added on 2026-09-20 for the webhook test
has never taken effect. Worth an `--env-file=.env` on the dev scripts, or deleting the misleading
values.

## D-057 (2026-09-22): The resend guard is a cooldown, not forever — Status: ACCEPTED (Travis's call)
`already_sent` was `EXISTS (… WHERE speaker_id = … AND template_id = …)` with no time bound, so a
speaker who had ever received a template was skipped from it forever. That made FR-COM-002 —
*"Configurable event reminder cadence; SOW defaults T-14/T-7/T-2"* — unreachable even by hand: only
the first of the three could ever be sent. It also meant a speaker who lost their link could never be
put back in a batch.

**The spec says the rule differently.** SCREEN_SPECS §9: idempotent by `(batch_id, speaker_id)` —
re-running *a batch* must not re-send, a later batch may. There is no `batch_id` column, which is why
"the same batch" had been approximated as "this template, ever". The approximation is now **24 hours
on `(speaker, template)`**, which keeps the half that matters: long enough that a double-click, a
refresh or an impatient second press sends nothing twice, short enough that any cadence anyone would
write goes out — the closest pair in the SOW's is five days apart.

**Not the column.** Adding `batch_id` without anything that re-runs a batch would be a column nothing
reads, which is the mistake `settings.reminders` already makes on this screen. The cooldown is
recorded in SCREEN_SPECS §9 as the approximation it is, so the gap is visible rather than assumed
closed.

**The skip reason changed with it** — "already received this batch" became "already emailed this in
the last 24 hours", so an operator can tell *I already did this* from *this address is dead*, which
are the two reasons a chase list comes back empty.

Four invariants in `tests/invariants/comms-cadence.test.ts` cover both halves: a second press sends
nothing, and the second and third reminders go out once the window has passed.

**Two things the test surfaced, both fixed here.** `removeTestEvents` deleted the event's structure
outside its savepoint, so a suite that sends mail — the first one to exist — failed the run instead
of archiving the event; `speaker_tokens` was also missing from its list. And the probe event itself
is reused rather than recreated: sending writes `communication_events`, which is append-only with
DELETE refused to `pmp_app`, so a probe that has sent can only be archived. Creating one per run
would leave a row behind every time.

## D-058 (2026-09-22): An event opens on one screen — Status: ACCEPTED (Travis's call)
Travis: *"when we open an event details it should show all the details, I think command center is not
needed."* Two screens described one event — the command centre (screen 4) answered *how it is going*
and event details (screen 18) answered *what it is*, and neither showed the other.

**Screen 18 folded into screen 4, not the other way round.** Screens 1–17 are the client's own
prototype, which D-010 makes the baseline: *"the real build follows its screen structure and
terminology (e.g. 'Command center')"*. Command centre is one of the seventeen and is the example
D-010 names. Event details is the eighteenth, added by us because the wizard's settings — the
timezone every displayed time is rendered in, the deadline that closes the portal — were written once
and then visible nowhere. Removing the screen we added keeps the client's inventory intact; removing
theirs would have been a scope change needing DXG's agreement for no gain.

So `/events/{id}` now carries the setup above the live picture, and `/events/{id}/details` redirects
to it. The route is kept rather than deleted: it was linked from the portfolio and from the command
centre's own header, and it is the kind of URL that ends up in a bookmark, where a 404 is a worse
answer than the page the content moved to. The portfolio's `Open →` goes straight to it; a draft
still goes to the wizard, whose four steps are its details.

**The setup form lives on an auto-refreshing screen**, which the command centre has always been —
`AutoRefresh` re-fetches every five seconds. Checked rather than assumed: a value typed into the
venue field survives the refresh, because `router.refresh()` re-renders with new props while React
keeps the component's state. Editing and saving from the merged screen was walked end to end.
Owner: Travis.

## D-059 (2026-09-23): A magic link signs the speaker in — Status: ACCEPTED (Travis's call)
Found while answering how a speaker logs in. Following the link in an invitation or reminder mail
pre-filled the access-code field and the portal then refused it: *"That email and access code don't
match. Check the details DXG sent you."* The primary way a speaker reaches the product did not work,
and it failed by telling them their own credential was wrong.

**A presenter has two kinds of credential and only one was being looked up.** An *access code* is
read off a screen and typed, so it is stored normalised — `normaliseCode` folds case, drops the
grouping dashes and repairs the characters people confuse (O for 0, I and L for 1). A *magic-link
token* is a UUID nobody types, carried in the URL and stored exactly as minted by
`POST /speakers/{id}/invite` and by `sendBatch`. `presenterLogin` hashed
`normaliseCode(code)` and nothing else, so the UUID `25e3b629-facb-409e-…` was hashed as
`25E3B629FACB409E…` — a string the row had never held. Proved by hashing both before changing
anything, rather than inferred from reading.

**The lookup now tries both forms.** One extra hash, and it repairs the links already sitting in
people's inboxes, where re-minting invitations in the code alphabet would not — and would also have
traded a UUID's entropy for twelve characters on a credential that travels by email.

Five invariants in `tests/invariants/presenter-credentials.test.ts`: the magic link works, an access
code works typed exactly and typed sloppily, a code that is neither is refused, and a real token
paired with the wrong address is refused. The magic-link case was run against the unfixed lookup
first and fails there, so it cannot pass for the wrong reason.

**`npm run demo:link` was broken by the same area and is fixed in D-060.** Owner: Travis.

## D-060 (2026-09-23): demo:link completes the second factor — Status: ACCEPTED (Travis's call)
The documented way to get a speaker link had not worked since staff MFA became mandatory. A password
alone answers `200 {"step":"mfa_required"}` with no session, and the script read `response.ok` as
signed in — then failed on the next request and reported *"No events — run `npm run db:seed` first."*
It sent people to re-seed a database that was fine, for an authentication that had never finished.

It verifies the second factor now, with the development secret every seeded account shares, and three
things that make it usable rather than merely correct:

- **Cookies are kept in a map, newest per name.** Signing in is two requests setting different
  cookies — a short-lived MFA challenge, then the session — and concatenating everything the server
  ever sent would send both.
- **A code with too little of its window left is not used.** TOTP steps every thirty seconds and one
  generated in the last moment of a step is routinely refused by the time it lands; the script waits
  for the next step instead.
- **A spent code is retried on the next step.** Running `demo:link` twice inside one window was
  refused with `mfa.code_reused` — the server being right and the script being unusable, since
  preparing a demo means running it several times in a row.

**The messages now say which thing failed.** A bad password reports the password, a bad secret reports
the second factor, and a session that is somehow not valid says so instead of blaming the seed.
Owner: Travis.

## D-061 (2026-09-23): Any event can be archived, and restored — Status: ACCEPTED (Travis's call)
Travis: *"add the archived event functionality so that we can archive any event."* `events.status` has
allowed `archived` since migration 002, but nothing set it except test cleanup writing SQL.

- **Archiving is a status, not a deletion.** Files, talks, audit and communications all stay — much of
  that history is append-only and could not be removed anyway. `POST /events/{id}/archive` (optional
  `reason`) and `POST /events/{id}/restore`; both need a presentation manager or above and both are
  audited (`events.archived` with the prior status, `events.restored`).
- **Any status can be archived**, drafts included — an abandoned setup is the commonest thing to tidy.
  Migration 012 records `archived_from`, so restore returns the event to exactly that status; an event
  archived before the column existed restores as `closed`. Archiving twice or restoring a non-archived
  event is `409 events.archive_conflict`.
- **The portfolio shows either working events or archived ones** (`/?archived=1`, reached by an
  "Archived (N)" button), and the sidebar switcher drops archived events except the one you are in.
  The command centre shows an archived banner, hides the live indicator, and offers Restore.
- **Not done here:** archiving does not freeze writes to the event. Uploads, imports and comms on an
  archived event are still accepted if reached directly; making it read-only is a separate change.

Tests: `tests/invariants/event-archive.test.ts` (6 cases).

## D-062 (2026-09-23): An archived event is read-only — Status: ACCEPTED (Travis's call)
Travis: *"make archived events read-only too."* Closes the gap D-061 left open.

**Reads pass; every write is refused with `409 events.archived`**, checked where the API already
knows the event rather than in each handler:
- **Staff routes** — in the D-034 event resolver, after the role check (so an outsider still hears only
  "not yours"). Every `/events/{id}/…`, `/slots/…`, `/file-versions/…`, `/rooms/…`, `/speakers/…`,
  `/srr/checkins/…`, `/findings/…`, `/archive-packages/…` write inherits it.
- **Agenda import** — `/imports/{uploadId}/…` names no event, so a small middleware reads it from the
  upload cache. An import staged before archiving cannot be committed after.
- **Speaker portal** — `withPortalSession` refuses writes (uploads) for either credential. Presenters can
  still sign in and read.

**Exempt:** `restore` (the way out), `duplicate` (only reads its source; the copy is a new event), and a
repeat `archive` (so the service's clearer `events.archive_conflict` still answers).

**Deliberately not covered:** `/agent/heartbeat` (device telemetry, not event content), SES delivery
webhooks (external facts that must be recorded), `/srr/uploads` staging (inert until ingested, which is
refused), and `/admin/users/{id}/roles` (people may still need to be given read access).

The UI hides the edit, re-import and save controls on an archived event, and the sidebar shows
"Archived · read-only" on every screen of one. `comms-cadence.test.ts` now restores its reused archived
probe through the API before sending. Tests: 7 more cases in `tests/invariants/event-archive.test.ts`.

## D-063 (2026-09-23): The event details are tabbed — Overview, Agenda, Speakers — Status: ACCEPTED (Travis's call)
Travis: *"we need to optimize the event details section. we need to show details info of the agenda and
the speaker. make a tab system to show them."* The details block on the command centre (D-058) showed
the event's setup and only *counts* of what the agenda produced — days, sessions, talks — so reading the
actual schedule or who is speaking meant leaving the event for the Speakers or Review screens.

- **Overview** is the setup exactly as it was (basics, agenda counts, deadlines, branding, save).
- **Agenda** lists every session grouped by day, in the event's timezone: time, title, room, track,
  kind, session state (moved/replaced/canceled/completed), and each presentation in it with its own time
  (D-031), speakers with organisation and role, file version count and derived status. Search across
  sessions, talks and speakers; filter by room. Each talk links to its presentation detail.
- **Speakers** lists every speaker with organisation and email, the talks they give (with status),
  files uploaded/approved and release permission; search, and a link to the full Speakers screen.

**New endpoint `GET /events/{id}/agenda`** (`services/agenda.ts`). A presentation's status is taken
from `listTalks`, never re-derived, so the Agenda tab, the risk list and the review queue cannot
disagree — `tests/invariants/event-agenda.test.ts` checks exactly that. The Speakers tab reuses
`GET /events/{id}/speakers` and maps talks from the agenda already loaded, so it adds no endpoint.

**Tabs rather than one long page** because an agenda runs to hundreds of rows and would push the KPIs,
risk list and room readiness out of reach. The tab is kept in `?tab=` so a link or reload lands on it,
and it survives the command centre's five-second refresh. The baseline prototype has no tab component,
so `.tabs` is new CSS in the baseline's own tokens.

## D-064 (2026-09-23): The agenda can be edited from the event details — Status: ACCEPTED (Travis's call)
Travis: *"we need to give option to update the agenda on the event details."* Until now the agenda changed
only by re-importing the whole spreadsheet (D-026/D-027), which is the wrong tool for the change that
actually happens on the day: one session moves room, one title is corrected, one presenter is added.

**The Agenda tab (D-063) now edits in place**, for presentation managers and above, on a non-archived
event. One form open at a time; each save is immediate and re-reads the page.
- **Sessions** — add (optionally with a first presenter), edit title / location / track / day / start /
  end, cancel or reinstate (**reason required both ways**; recorded in `workflow_transitions` with
  reinstate as the override, WORKFLOW_STATES §5), delete.
- **Presentations** — add to a session, edit title and optional own times (empty = runs with its
  session, D-031), delete.
- **Presenters** — add (matched to an existing speaker by email, else name, else created — the import's
  own rule), remove from a talk (the speaker record stays).

**Endpoints** under `/events/{id}/sessions/…` and `/events/{id}/presentations/…`
(`services/agendaEdit.ts`), so the D-034 resolver scopes them and D-062 refuses them on an archived event
without anything new. Location, track, day and presenter resolution reuse the import's helpers
(`resolveRoom`, `resolveTrack`, `resolveDay`, `syncPresenters`, now exported), so a room typed here and a
room in the next spreadsheet are the same room.

**Rules that keep it safe:**
- Times are wall-clock `HH:MM` converted *in the event's timezone by Postgres* — never the server's clock
  (the D-026 lesson). Day must fall within the event; end must follow start.
- **Delete is only for mistakes:** refused with `409 agenda.files_conflict` once any file has been
  uploaded to the session/presentation — cancel instead, which keeps them.
- **A session that changes location takes its approved files with it:** copies in the old room go
  `obsolete` and each approved version is queued for the new room exactly as approval queues it
  (`sync.rebuild_manifest`), so nothing plays in the wrong room.
- Everything is audited (`session.created|updated|canceled|reinstated|deleted`, `slot.*`).

**Not in this change:** replacing a speaker *with history* (`speaker_assignments.replaced_by`, SRS §18.9)
— removing and adding is available, the audited replacement flow is not. A re-import after hand edits
still matches on (room, start, title), so a hand-renamed session can be duplicated by a later import of
the old spreadsheet; the typed-agenda path (D-053) has the same property.

Tests: `tests/invariants/agenda-edit.test.ts` (14 cases).

## D-065 (2026-09-23): The numbers and statuses explain themselves — Status: ACCEPTED (Travis's call)
Travis, after asking what the KPI row and the "Synchronized onsite" / "Submitted" pills meant: *"i think
this information should need to know the user also."* Every one of those values is derived, several mean
something narrower than their label ("Rooms ready" needs a heartbeat within 5 minutes *and* every talk in
the room on its computer), and none of that was written anywhere a user could read it.

- **Each KPI box has an ⓘ** that opens a plain-language explanation of how the number is computed.
- **"What do the statuses mean?"** sits beside the Agenda tab's summary and the risk list header, and
  lists every presentation status in the order a talk moves through them.
- **Every talk status pill has hover text** with its meaning — only when the pill shows that status's own
  label, so pills that borrow a tone for something else (portfolio "Planning", room readiness) do not
  inherit a wrong explanation.
- Meanings live once, in `lib/statusHelp.ts`. The labels themselves are unchanged fixed copy
  (VISUAL_ACCEPTANCE §2.2); only explanations were added.

Opened by click, not hover (`components/InfoTip.tsx`): hover does not exist on the tablets used in the
Speaker Ready Room.

## D-066 (2026-09-23): Small changes from the archive / on-site / portal review call — Status: ACCEPTED (Travis's call)
From the team's review notes (Archive Builder, on-site module, speaker and client portals), the items
that needed no further decision. Larger items (archive scope, 30-day retention, PDF packages, station
login, Room Sync, the Speaker Ready Room redesign) are open and not changed here.

**Client portal**
- "talks" → "presentations" in the collection card.
- Three cards that add up to the total: **Approved**, **Need review** (uploaded, not yet approved) and
  **Missing** (nothing uploaded, in red). "Outstanding" was total − approved, which lumped the last two
  together — renaming it "Missing" alone would have shown the wrong number.
- Collection by track shows counts (`97/100`) with the percentage beside them.

**Download log** — every archive download was already recorded (FR-ARCH-002) but only counted.
`packageDownloads` now returns who and when for the latest package, shown on the client portal and in the
archive builder.

**On-site**
- The Speaker Ready Room heading said "Room 118" and "Stations 1–3" on every event; it now names the event,
  the actual date at the venue and the stations the room has. Session times show their date.
- Check-in shows full dates ("Tue, May 16, 08:00"), not a bare weekday.
- Both screens used `America/New_York` for every event; they now use the event's timezone.
- USB intake opens from a **USB intake** button on check-in instead of always sitting below it, and the
  sidebar's inert "Check-in" and "USB intake" items are gone (they were never destinations).

**Bug found while checking:** the stations panel ignored the event, so a technician's open check-in at one
event showed that station "In session" on every other event. Now filtered by `event_id`.

Still hard-coded, pending the station-login design: the three station names, and the check-in button
always recording "Station 2".

## D-067 (2026-09-23): Archive PDF packages, converted with LibreOffice — Status: ACCEPTED (Travis's call)
The review call asked for two downloads, a PowerPoint package and a PDF package. Travis chose LibreOffice
(headless, on the server) over PowerPoint-on-Windows: it can ship now, where the Windows route waits on the
G0-1 hardware. Fidelity is LibreOffice's — very good for ordinary decks, weaker for exotic fonts, embedded
media and Keynote.

**Conversion** (`services/pdf.ts`): one `soffice --headless --convert-to pdf` process per file, each with its
own throwaway profile (shared profiles lock each other out), a 3-minute limit, and reasons an operator can act
on (unsupported format, timeout, no output). A PDF original passes through untouched. The PDF is stored as a
derivative and recorded in `derived_objects` (kind `pdf`) so certified deletion can enumerate it
(SECURITY_MODEL §6.3).

**Queue:** conversion never runs inside a request. `pdf_conversions` (migration 013) holds each version's state
— queued, converting, done, failed + reason — and the API drains it one file at a time. Postgres, not memory:
`resumePdfQueue` on start puts interrupted work back in line. Work is queued **automatically when a version is
approved**, and from the archive builder's **Convert N to PDF** / **Retry failed** buttons (for files approved
before this existed, and for failures).

**Packages:** a build now writes two zips — `<id>.zip` (originals) and `<id>-pdf.zip` (PDFs), each with its own
manifest. **"PDF only" release permission now goes in the PDF package** instead of being excluded; full release
goes in both; none / undecided / restricted stay excluded. Talks not yet converted (or failed) are named in the PDF
manifest's `not_converted`, never silently missing. Downloads take `?format=pptx|pdf` and the log records which.

**Screens:** the archive builder shows "PDF conversion · X of N converted", what is converting, each failure with
its reason, and refreshes itself while work runs; builder and client portal each have **Download PowerPoint
package** and **Download PDF package**. A package built before this has no PDF zip and says to rebuild.

**Deployment note:** the API's server image must include LibreOffice (e.g. `libreoffice-impress` +
fonts) or set `LIBREOFFICE_PATH`. Without it the builder says "LibreOffice is not installed" and conversion is
refused, not faked. Locally: `brew install --cask libreoffice` (installed on the dev Mac 2026-09-23, v26.8).

Tests: `apps/api/src/services/pdf.test.ts` (4, including a real PPTX → PDF conversion that skips when
LibreOffice is absent). Checked by hand: MedTech's approved file converted in the background from the builder;
a build (rolled back) produced both zips with the right entries.

## D-068 (2026-09-23): The event page is reached from the portfolio — Status: ACCEPTED (Travis's call)
- The event page's **Archive** button is gone (archiving stays on the portfolio cards, D-061); in its place a
  **← Back to portfolio** button (to the Archived list when the event is archived).
- **Command center** and **Speakers** leave the sidebar: the event opens from the portfolio or the switcher, and
  speakers are a tab of the event details (D-063), which links to the full Speakers screen.

## D-069 (2026-09-23): The archive covers the whole event, kept 30 days from its end — Status: ACCEPTED (Travis's call)
From the review call: the archive is "global for the full event (all emails, files, slides, presentations)"
and retention is "30 days from event end date". Travis approved both. **Both change the SRS baseline**
(FR-ARCH-001 "approved finals only"; the archive-link limit of ≤7 days) and need recording in the SRS with
DXG's sign-off — this entry is the record until then.

**Contents**
- **Earlier versions** of each talk now go in the PowerPoint package, under
  `<room>/earlier versions/<talk>/v<n> <file>`, each checksum-verified like the finals. Only versions that
  passed the malware scan (`processing_state = 'stored'`) — a quarantined file never leaves the platform.
  The PDF package stays approved finals only: converting every old version is slow and adds little.
- **Every email sent for the event** goes in both packages: one readable `.txt` per email (to, subject, sent,
  status, text) and `emails/emails.csv` as a log.
- **What stays out, unchanged:** talks whose speaker gave no release, has not set one, or that are restricted —
  and now also the earlier versions of those talks and the emails to those speakers. Withholding someone's
  files and shipping their correspondence would contradict itself.

**Emails needed their text stored.** `communications` held recipient, subject and status; the body only ever
went onto the outbox. Migration 014 adds `communications.body`, `sendBatch` writes it, and existing mail was
backfilled from outbox rows. **The stored text has the speaker's personal upload link removed** — that link
signs the speaker in for 30 days, and a copy in the client's archive would be a working login in someone else's
hands. Verified on 32 real emails: 0 live tokens, 32 `[personal link removed]`.

**Retention:** the client link now expires at the end of the event's last day + 30 days, set by the server
(`linkExpiry`; the caller no longer chooses). A package delivered so late that under a week would remain gets a
week from delivery instead, so a link is never dead on arrival. Screens now say "30 days after the event ends".

Tests: `apps/api/src/services/archive.test.ts` (retention). Checked by hand in rolled-back transactions: MedTech's
earlier version lands in the PowerPoint package; the Comms Cadence Probe's 32 emails are included once its speakers
have a release, and none when their permission is undecided.

## D-070 (2026-09-23): Real comments on the review screen — Status: ACCEPTED (Travis's call)
The review workspace showed two comments on **every** file — "M. Vega: Fallback behaviour acceptable — transcode
pipeline covers the clip" and "To speaker: Approved with a note: export videos as H.264 .mp4 next time". They were
prototype copy, not data, and read as real notes about whatever file was open. The comments table, lanes and
POST/GET endpoints already existed; nothing on the screen used them, and the speaker portal never showed a
speaker-lane note at all, so a note "to speaker" would have reached nobody.

- **Review screen** (`CommentsPanel`): the talk's real thread — author, audience, which version it was left on,
  when — across **every version of the talk** (GET `/file-versions/{id}/comments` now returns the whole file's
  thread with `version_number`), so the note that sent v2 back is in front of whoever reviews v3. A composer offers
  **Internal — DXG staff only** and **To speaker — shown in their portal**. The client lane exists in the data but
  no client screen shows per-talk comments yet, so it is not offered: a note there would go nowhere while looking sent.
- **Speaker portal:** each talk shows "Feedback from the DXG team" — speaker-lane notes only, newest first, with the
  version. Enforced in the portal query, not the screen.
- **Presentation detail** labels comments by version ("Comments · all versions").
- Comments are trimmed and capped at 5,000 characters; on an archived event they are refused (D-062).

**Bug fixed on the way:** the review screen's A / R shortcuts ignored only `<input>` elements, so typing an "a" in
any multi-line text box would have **approved the file**, and Cmd/Ctrl+A (select-all) counted as approve too. The
handler now ignores every text field and any modifier key.

Tests: `tests/invariants/comment-lanes.test.ts` — staff see all three lanes with versions; a signed-in speaker's
`/portal/talks` returns the speaker note and nothing else; empty comments are refused.

**Noticed, not changed:** the speaker portal shows a hard-coded upload deadline, "Feb 27 · 23:59 ET", on every event
instead of the event's own `settings.upload_deadline`.

## D-071 (2026-09-23): The speaker portal shows the event's real upload deadline — Status: ACCEPTED (Travis's call)
The portal's "Upload deadline" was the literal text "Feb 27 · 23:59 ET" on every event, whatever its date or
timezone — a wrong date told to speakers. `GET /portal/session` now returns the event's own
`settings.upload_deadline` (set on the Overview tab), and the portal shows it as the end of that day on the event's
clock with the zone named — "Sat, Feb 27, 2027 · 23:59 EST", "…EDT" in summer. The date is formatted as a calendar
date, never passed through the viewer's timezone (checked from a UTC+6 machine: no day-before shift).

With no deadline set it says "No deadline set — upload as soon as you can." After the deadline it says so and that
uploads are still accepted — **the deadline is not enforced**; nothing in the API refuses a late upload. Whether it
should close the portal is a product decision for DXG, not made here.

## D-072 (2026-09-23): PDF status per version; honest times in email; sidebar holds only destinations — Status: ACCEPTED (Travis's call)
- **PDF status per version.** The presentation page's version history shows each version's PDF copy — *PDF
  ready*, *PDF converting*, or *PDF failed* with the reason and a **Retry PDF** button. (Not on the review queue:
  conversion starts at approval, and the queue only holds versions awaiting it.)
- **Email times on the event's clock.** Invitations and reminders stated the session time as the UTC instant with
  no zone — a 10:30 New York session was mailed as "14:30". `{{session_time}}` is now "Wed, Mar 11, 10:30 EDT",
  and `{{deadline}}` is worded exactly as the portal shows it ("Sat, Feb 27, 2027 · 23:59 EST") instead of
  "2027-03-01". Both come from `@pmp/format` (`formatSessionTime`, `formatDeadline`), shared by the API and the
  speaker portal so the two cannot disagree. With no deadline set, emails still say "the published deadline".
- **Sidebar.** "Presentation detail" and "Inspection" (one talk's screens, opened from that talk) and "Speaker
  portal" (a separate site speakers reach from their link) were greyed-out items that led nowhere; removed.
- `comment-lanes.test.ts` closes its database pool: left open, it kept its process alive and held the suite ~70 s.

## D-073 (2026-09-24): Sending a file back tells the speaker, and says why — Status: ACCEPTED (Travis's call)
"Request revision" and "Reject" reported "speaker notified" / "speaker and client admin notified" and notified
nobody. The only thing they raised was a `file_version.state_changed` outbox event, which the dispatcher skips
("belongs to the worker") and no worker exists. Request revision also asked for no reason, so a speaker would not
have known what to fix; Reject asked through `window.prompt`, which the desktop app's browser cancels unseen.

- **A message to the speaker is required** for request revision and reject (`review.reason_required`, 422), and is
  the recorded reason for a reject. Asked on the page, not in a native dialog; the **R** key opens the form rather
  than acting.
- **In the decision's transaction** (`services/decisionNotice.ts`): the message becomes a speaker-lane comment (shown
  in the portal, D-070), and each speaker on the talk with an address gets an email — what to change, and their own
  sign-in link to upload again — recorded in `communications` (stored body with the link removed, D-069) and sent
  via the outbox. Speakers without an address are named back to the reviewer.
- The inspection report's "request revision from a finding" uses the same notice, so the two paths match.
- **Confirmations say what happened:** "Sent back for revision · emailed Alicia Fontaine", or "…no email address
  for X — they'll see it in their portal". The unfounded "client admin notified" is gone: nothing notifies a
  client admin, and adding it is a separate decision.

Checked in a rolled-back transaction on MedTech: no message → refused; with one → state `changes_requested`, a
speaker comment, one email to the speaker with a live link in the outbox and a redacted stored copy.

## D-074 (2026-09-24): Reviewers see the real slides — Status: ACCEPTED (Travis's call)
The review workspace showed eight numbered grey boxes — the prototype's placeholder, the same whatever was
uploaded — over the note "Slide previews render in M2-7". Reviewers approved files they could not see there.

- **Preview = the version's PDF**, made by the LibreOffice converter (D-067). Conversion is now queued **at upload**,
  inside `ingestVersion` the moment a file is scanned clean (`stored`) — every route in (portal, USB intake) gets it —
  not only at approval. So the preview is usually ready before the reviewer opens the file, and the archive's PDF is
  usually ready before approval. Approval still queues it (no-op if it exists).
- The PDF worker now **polls every 5 s** as well as being kicked: an upload queues inside its own transaction, which the
  worker cannot see until it commits.
- `GET /file-versions/{id}/preview` serves the PDF inline (staff only, event-scoped like every `/file-versions/` route;
  409 with the state while it is not ready). `POST` queues or retries one — the screen does this automatically for a
  version uploaded before previews existed.
- **Review screen** (`SlidePreview`): the slides in an embedded viewer (pages, zoom, full screen); "Preparing the slide
  preview…" that updates itself while converting; or, if conversion failed, the reason and **Try again**. The review
  queue carries each version's preview state.
- Stated on screen: fonts and video can differ slightly from PowerPoint — it is LibreOffice's rendering.

Checked: MedTech's CardioNext opened in the viewer (its seeded file is placeholder text, so the "slides" are that
text); a real `.pptx` pushed through `ingestVersion` (rolled back) was queued for preview at upload.

## D-075 (2026-09-24): The slide preview looks like a slide deck — Status: ACCEPTED (Travis's call)
Travis, showing a Google Slides screenshot: "when a pptx upload the UI should be like the attach image." D-074 showed
the preview in the browser's generic PDF viewer; it now uses `SlideViewer`, drawn with **pdf.js** (`pdfjs-dist`, the
engine browsers use for PDFs, added to the control center):

- numbered thumbnails down the left, the chosen one outlined; the chosen slide large on the right on a grey stage;
- "Slide N of M", previous/next and full screen above; arrow keys, Page Up/Down, Home and End move between slides;
- thumbnails render only when scrolled into view (a long deck opens as fast as a short one); the selected thumbnail
  is kept in view by scrolling its column only — `scrollIntoView` would also scroll the page to the viewer on load;
- "Open as PDF ↗" remains for a full-size look.

Checked with Travis's own deck ("RFP AI layer (3).pptx", 8 slides): LibreOffice's rendering matches the original
closely (verified slide by slide against it). **That deck was uploaded to MedTech as v2 of Kwame Osei's "Sensor Talk"
through the real ingest path, to see the viewer on a real file — it is now in Review presentations.** Keys, page
position and "nothing decided by accident" (state stayed `awaiting_review`) checked in the browser.

## D-076 (2026-09-24): Only the newest upload is reviewed — Status: ACCEPTED (Travis's call)
A speaker who uploaded a new version before the last one was decided left both in Review presentations (Kwame
Osei's Sensor Talk showed twice), and a reviewer could approve the stale file.

- **New transition** (WORKFLOW_STATES §3 amended): `awaiting_review | in_review → superseded`, action `supersede`,
  machine. `ingestVersion` applies it the moment a newer version of the same talk is stored clean, recording a
  `workflow_transitions` row with the reason ("v2 was uploaded before v1 was reviewed"). An approved version is left
  alone — it keeps playing until the new one is approved (FR-REV-004). A quarantined upload supersedes nothing. A
  reviewer mid-decision on the old version gets the existing lock conflict.
- **Rollback guard:** "superseded" can now mean "replaced before review", so `restore` is limited to versions that were
  approved before (`approved_at` set), and "Roll back to this" only appears for those — otherwise rollback would
  approve a file nobody reviewed.
- **Migration 015** applied the rule to versions already stuck (Kwame's v1), with the same transition record.

Tests: `tests/invariants/stale-versions.test.ts` — v1 then v2 through the real speaker portal leaves one entry, the
newest; after approving it, rolling back to the never-approved v1 is refused. The probe event is reused and left archived
between runs (it holds files, so it cannot be deleted).

## D-077 (2026-09-24): Room computers authenticate their check-ins — Status: ACCEPTED (Travis's call)
`POST /agent/heartbeat` took a bare `room_id` and no credential, though the OpenAPI spec already required `agentAuth`.
Anyone who knew a room's id could report its computer online, and "Rooms ready" would count it.

- **Device keys.** Staff issue a key per room from **Room sync** (presentation manager or above; audited as
  `agent.key_issued`). The key is `<agent id>.<secret>`, shown once; only the secret's SHA-256 is stored (migration
  016: `room_agents.key_hash`, `key_issued_at`, `key_issued_by`), so it cannot be read back, only replaced. Issuing a
  new key cancels the old — the answer to a lost laptop. A room with no computer registered gets one on first issue.
- **Check-ins require it** as `Authorization: Bearer <key>`, compared in constant time. The room counted is the key's
  own agent's room; a `room_id` in the body is ignored, so one room's key cannot vouch for another. No key, a malformed
  key, an unknown or revoked agent and a wrong secret all get the same 401.
- Room sync shows each room's key status ("no device key — cannot check in"), and its title no longer says "Day 2" on
  every event.
- **Kept for later design (Rakibul):** the signed device-credential scheme of SECURITY_MODEL §2 (`public_key` is still a
  placeholder) and station login; this closes the open door now without committing to either. `npm run db:heartbeat`
  still fakes check-ins for demos by writing to the database directly.
- **Noticed, not changed:** Room sync's "Manual sync" button is disabled and does nothing.

Tests: `tests/invariants/device-keys.test.ts` (no key refused; issued key accepted for its own room only; wrong secret
refused; re-issuing cancels the old key; issuing needs a session). `room_agents` joined the test cleanup list so probe
events with a registered computer are deleted, not archived.

## D-078 (2026-09-24): Kravio design system replaces the baseline's colours and type — Status: ACCEPTED (Travis's call)
Travis asked for the exact design system of kravio-dashboard.vercel.app on the control center and the speaker
portal. It was extracted from the live site (computed styles and the compiled stylesheet) into
`docs/design-system/KRAVIO_DESIGN_SYSTEM.md`, with a standalone theme and preview beside it.

- **What changes:** colours and typography only, which **supersedes VISUAL_ACCEPTANCE §4 and §5**. The ground is
  light (`#f8f8f8` page, white main sheet), there is no accent colour, and emphasis is Kravio's near-black
  gradient. Inter is the one typeface; Barlow Semi Condensed and IBM Plex Mono are gone (`.mono` keeps
  tabular figures in Inter). Every border is 0.8 px. Cards are Kravio "wells": a hatched grey tray, a header
  row, and one white panel. The event tabs are its segmented toggle, and the sidebar gains 16 px outline icons
  and an account menu that holds Password, 2FA and Sign out.
- **What does not change:** screen structure, navigation groups and order, terminology and states (§1–3, §6, §7,
  and D-010). The top bar's breadcrumb only restates names the sidebar and page titles already use.
- **How:** both apps' `globals.css` now open with the Kravio tokens, and the baseline token names (`--blue`,
  `--ink`, `--line` …) are kept as aliases onto them, so the inline styles written against those names follow
  the new look without being rewritten. Inside `.darkpane` the secondary-text and hairline tokens flip, so the
  Room Agent screen, the email preview and the client banner stay dark and legible.
- **Extrapolated, because Kravio has no such thing:** a filled primary button (its toggle-thumb gradient),
  coloured status chips (a neutral pill with a status dot), and amber/indigo for warning and sync states.
- **The per-event accent colour is untouched.** It brands speaker and client emails, not this UI; its default
  stays `#44C7F4`.
- **Needs:** G0-6b visual approval re-run against this look, since the approved baseline was the dark one.

## D-079 (2026-09-24): An event Files screen lists every file, with downloads — Status: ACCEPTED (Travis's call)
FR-FILE-005 ("role-scoped search/filter and bulk download", P1, M2-6) had a contract in `api/openapi.yaml` and no
route or screen, so staff could only see files in pieces (one talk, the review queue, the archive). Travis asked
for an all-files screen shaped like a reference "Project Files" design.

- **Screen:** `/events/{id}/files`, a new sidebar item "Files" under Control Center — a deviation from the 17-screen
  inventory (D-010), recorded here like D-058. Rooms are the folders (where a file will play, plus "No room yet" so
  nothing drops out of the totals); Recent files are the eight newest uploads; All files is a table with status tabs
  (Awaiting review / Approved / Changes requested / Blocked), search across filename, talk, speaker, room and
  session, a room filter, sortable columns, pagination, a grid view, and a drawer with one file's details and
  every version.
- **A row is a file, not a version.** It carries the newest version, because that is the one anybody is asking about;
  earlier versions are in the drawer, each individually downloadable.
- **Downloads:** `GET /file-versions/{id}/download` (one version) and `POST /events/{id}/files:bulk-download` (a zip of
  chosen versions). Every download is written to the event's audit chain as `file.downloaded`. Only a `stored` version
  can be downloaded; a quarantined or unfinished one cannot, and the UI offers no checkbox or link for it.
- **Deviation from the contract, because S3 does not exist yet:** the contract's bulk download is an async job that
  returns a ≤15 min signed link, and single downloads are signed URLs (NFR-SEC-05). With files on local disk there is
  nothing to sign against, so the API streams the bytes itself and the zip is built in the request, capped at 50 files
  and 1 GB. Both move to signed links with the S3 driver (M2-2, still TO DO).
- **Scope:** every staff role on the event may list and download — the same gate as the rest of the event's routes
  (`/events/…` and `/file-versions/…` are resolved to their event by the D-034 table). A bulk request naming a version
  from another event is refused whole, not filtered. Bulk download stays allowed on an archived event: it is a POST
  only because it carries a list.
- **Paging is page-numbered, not cursor-based.** The tab counts and folders need the whole event in one read anyway,
  and an event has hundreds of talks, not hundreds of thousands.

Tests: `tests/invariants/event-files.test.ts` (9): listing, tabs partition the files, folders account for every file,
search, byte-exact audited download, bulk zip, foreign version refused, empty selection refused, no session → 401,
another event's staff → 403 on the list and both download routes.

## D-080 (2026-09-24): What a screen shows about an event comes from that event — Status: ACCEPTED (Travis's call)
Travis: "it's currently showing some static data, make it completely dynamic." A sweep of both apps and the API for
values written into code rather than read from the event found these, all now fixed:

- **Speaker Ready Room stations** were a `VALUES ('Station 1'), ('Station 2'), ('Station 3 · USB')` list in the
  dashboard query, identical on every event, and every check-in was recorded at "Station 2" (the API's default).
  Migration 017 adds `srr_stations` (per event, unique live name, retired rather than deleted) and
  `srr_checkins.station_id`. Stations are added, renamed and removed on the SRR screen (SRR technician or above,
  audited); check-in asks which station and refuses without one; busy is read by station id, so renaming a desk
  does not strand the speaker at it; a desk with a speaker at it cannot be removed. Existing events keep the three
  names they were showing, as ordinary editable rows; new events start with none; the seed gives the demo event its
  three.
- **Room Agent** showed "MEDTECH FORWARD 2026" on every room's holding slide, "TODAY · WED MAR 11" above every
  schedule, and every time in New York time. It now shows the room's own event name (edged in the event's accent
  when one is set), a heading per day at the venue, and the event's clock throughout. OrthoWorld (Chicago) was the
  visible casualty.
- **Talk and inspection screens** formatted every time in New York time; they use the event's timezone now. The
  talk's speaker organisation was a literal `SELECT NULL` although `speakers.organization` exists (migration 006);
  it is read and shown.
- **Speaker emails carried `http://localhost:3001/t/…` as the upload link** — hard-coded in the batch send and in
  the credential route, while decision notices already used `PORTAL_BASE`. Both use `PORTAL_BASE` now. In production
  every invitation and reminder would otherwise have linked nowhere.
- **Email templates** lived per event in the database but nothing could change them. Communications has an editor
  (presentation manager or above, audited): only the merge fields sending fills in are accepted, and
  `{{upload_link}}` must stay, because it is each speaker's only way in. Mail already sent keeps its text.
- **Archive builder** showed two ticked, read-only checkboxes — options that were not options. They are stated as
  the package's rules with this event's end date and the link's actual or would-be expiry.
- **Speaker portal tab title** named "MedTech Forward 2026" for every speaker; it names the speaker's own event.
- **Placeholders** that read like real data ("MedTech Forward 2027", "Tampa Convention Center", "D. Ruiz",
  "e.g. Ballroom A") are neutral labels.

**Left as they are, deliberately:** stated service rules rather than data — the 30-day link retention (D-069, now
rendered from `RETENTION_DAYS`), the client portal's "within 4 hours of event close", upload limits in the portal.
**Noticed, not changed:** `speaker_first` in email merges takes the *last* word of the name ("Hi Raman").

Tests: `tests/invariants/event-owned-data.test.ts` (6). Full invariants 196/196, unit 221/221.

## D-081 (2026-09-24): File sizes are the stored bytes — Status: ACCEPTED (Travis's call)
The Files screen showed "Ballroom A · 1 file · 1.0 GB". The seed wrote a small real fixture file for each demo
version and then recorded a hand-typed size beside it — 504 MB for a 1.9 KB object — so every size anywhere in the
product (Files, Room Agent library, review queue) was invented for the demo event. Real uploads were always right:
`ingestVersion` records the size of the bytes it assembled.

- The seed records `object.size`, the bytes it actually stored; the invented figures are gone.
- `npm run db:verify-sizes` compares every stored version's recorded size with its object in storage and reports
  mismatches and missing objects; `-- --fix` corrects the recorded size, and is refused outside a `pmp_dev`/`pmp_test`
  database, because on real data a disagreement is an integrity fault to investigate, not a number to overwrite. Run
  on the dev database it found and fixed exactly the four seeded versions; 0 mismatches after.
- A room folder's size now counts the current versions — the same files its count and the table describe — instead of
  adding superseded versions on top ("1 file · 1.0 GB" was one file plus its replaced predecessor).

Test: `event-files.test.ts` now checks every file's shown size against the bytes it downloads.

## D-082 (2026-09-24): A dark theme after the "Modulix" reference — Status: ACCEPTED (Travis's call)
Travis supplied a dark dashboard reference ("Modulix") and asked for the dark theme to look exactly like it. It is a
second theme of the control center, not a replacement: Light stays the default, and the settings menu offers
Light / Dark / Match system, remembered per browser (`dxg.theme`). An inline script in <head> sets `data-theme` on
<html> before first paint, so a dark user never sees a light flash.

What the dark theme does, all under `[data-theme="dark"]` in `globals.css`:
- A black canvas and top bar with a hairline rule, a #1a1a1a sidebar with a dashed rule under the logo, 40 px nav rows,
  the active one #262626 with a #333 edge, and a white rounded-square avatar on the account button.
- Cards are one flat #1a1a1a surface edged #2a2a2a with a ruled header — the light theme's hatched tray and inner panel
  are dropped. KPI tiles put the icon in a small tile *before* the title, rule the body off with a dashed line and set
  the figure at 32 px white, as in the reference.
- Icons become white line work: the two-tone greys are retargeted by attribute selectors, so no component changed.
- Primary actions are white with black text; secondary buttons are black with a #2a2a2a edge; status chips are
  outline pills tinted green / amber / red with no dot; table headers are a #262626 band; checkboxes are grey squares
  that turn white when ticked.
- The baseline token aliases are re-pointed for a dark ground (`--white` is the #1a1a1a surface), and `.darkpane`
  re-defines them locally so the Room Agent, the email preview and the client banner stay legible.

**Not copied:** the reference's typeface (it is not Inter, and the product is Inter-only by D-078), its global search box
(the product has none to put there), and its chart (no screen has one). The speaker portal stays light.

## D-083 (2026-09-24): Both themes share the dark theme's sizes — Status: ACCEPTED (Travis's call)
Toggling Light / Dark moved things: the dark theme (D-082) had its own heights, paddings and type sizes. Travis
preferred the dark theme's sizing and asked for the light theme to match it. All geometry now lives in one
"Shared geometry" block at the end of the control center's `globals.css` — 72 px logo row with a dashed rule, 40 px nav
rows, 64 px top bar, 26 px page title, flat 16 px-radius cards with a ruled header, KPI tiles with the icon tile before
the title and a 32 px figure, 36 px buttons, 24 px outline status pills. The theme blocks set colour only. The light
theme therefore gives up the Kravio "well" (hatched tray + inner panel) for the same flat card the dark theme uses,
in light colours.

Verified by measuring 18 elements on the command center and 15 on Files in both themes: identical position and size,
and identical page height. **Rule going forward:** a theme block may set colours, shadows and radii, never a height,
padding, margin, font size, weight or border width.

## D-084 (2026-09-24): The speaker portal wears the same themes — Status: ACCEPTED (Travis's call)
D-082 left the speaker portal light. It now has the same dark theme and the same shared sizes (D-083) as the control
center: the dark colour block and the shared-geometry block are copied verbatim into
`apps/speaker-portal/app/globals.css`, with `lib/theme.ts` copied alongside, and a note in each to keep them in step
(there is no shared UI package yet — `packages/ui` is unbuilt). The portal has no settings menu, so a small
Light / Dark / Match system switch is pinned to the bottom-left corner of every portal page, sign-in included. The portal is its own origin, so
a speaker's choice is remembered there independently of any staff choice.

Verified on the sign-in page: 8 elements measured identical in both themes; the choice applies at once and survives a
reload. The signed-in upload page uses only classes already verified on the control center (card, chip, lane, bar,
button); it was type-checked, not walked, because it needs a presenter access code.

## D-085 (2026-09-24): Speakers can be added from the Speakers screen — Status: ACCEPTED (Travis's call)
"+ Add speaker" was a disabled placeholder pointing at M1-8; a speaker could only arrive with the agenda (import row
or a presenter typed onto a talk). It is now `POST /events/{id}/speakers` `{name, email?, organization?, slot_id?}`
(`addSpeaker` in `services/agendaEdit.ts`), behind the same rule as agenda edits: presentation manager or above,
audited, refused on an archived event by the D-062 middleware. Matching is the import's — by email, else by name.
Without a talk, a match is refused (`409 speakers.conflict`, "X already has that email on this event") rather than
silently returning the existing record. With a talk, an existing speaker is simply assigned (409 only if they already
present it); a new one is created and assigned via `syncPresenters`. Audit: `speakers.created` or
`slot.presenter_added`. The form offers every talk outside a canceled session, or "Not assigned yet".
Rest of M1-8 (release-permission editing, assignment roles, replacement) is still open.

Verified in the browser on MedTech: a duplicate email is refused inside the form; a new speaker put onto
"Sensor Talk" appears in the list with 1 talk (test row then deleted from pmp_dev). Invariants:
`tests/invariants/speakers-add-and-send.test.ts` (11 add cases).

## D-086 (2026-09-24): "Send upload link" emails the speaker, and the screen shows it was sent — Status: ACCEPTED (Travis's call)
The per-speaker button issued a link and showed it in a toast: nothing was emailed and nothing recorded the contact.
It is now **Email upload link** → `POST /events/{id}/speakers/{speakerId}/send-link` (`sendUploadLink` in
`services/comms.ts`), which uses the event's invitation template and the same path as a batch (personal 30-day
link, `communications` row, outbox → dispatcher) — the per-recipient part of `sendBatch` became the shared
`queueInvitation`. The speaker's earliest non-canceled talk fills the template; no email → 422 `comms.no_email`,
no talk → 422 `comms.no_talk`, an earlier bounce → 409.

**Sent once, never again (Travis's call, same day):** there is no resend. If any earlier email to the speaker has any
status other than `failed`, the API refuses with `409 comms.already_sent_conflict` (a bounce is refused as
`comms.bounced_conflict` — fix the address instead). The Speakers list returns `last_email` `{status, at, to, count}`;
the screen shows it in an "Upload link" column as a status only (Not sent / Queued / Sent / Delivered / Bounced — no
date). The last column is headed **Action** and holds icon buttons with a hover label (`HoverTip`, portalled like
InfoTip): a paper plane, "Email upload link", shown only until the speaker has been emailed — then it is gone, not
disabled — and a clipboard, "Copy upload link" (a link to send by hand; not emailed, not logged). Audit: `comms.upload_link_sent`.

Verified 2026-09-24: speaker "Rakibul" (irakibul568@gmail.com) added to Sensor Talk on MedTech and emailed through
real SES (a one-off dispatcher with `MAIL_TRANSPORT=ses`, profile `rfpilot`; SES message id recorded, status `sent`);
the dev dispatcher was then put back on `file`. A second send returned 409. Status stops at `sent` locally — delivered/opened need the SNS webhook on a public URL. Invariants: 8 send cases in
`tests/invariants/speakers-add-and-send.test.ts` (once only, failed doesn't count, bounce refused, no email/talk, other
event 404); disabling the once-only guard makes the "second send" case fail.

## D-087 (2026-09-24): A speaker on several presentations is one recipient, emailed once — Status: ACCEPTED (Travis's call)
Three gaps for a speaker on more than one presentation:

1. **Batches emailed them once per presentation.** `recipientsFor` returned one row per assignment, so a speaker with
   two talks missing files got two reminders with two links — the 24-hour guard is read before either is written. It
   now returns one row per speaker with `talks[]` (for a reminder, only the talks still missing a file; canceled
   talks are never named); `talk_title` is the titles joined with " · " for one-line screens. The Communications
   audience, which keyed rows by speaker id, had the same duplicates and is fixed by the same change.
2. **Status hid a missing file.** "Submitted" meant *any* file. The speakers list now returns `talks_with_files`
   and `talks_approved` (per presentation, not per file); the screen shows **"2 of 3 submitted"** (warn tone) when
   some presentations have no file, and Bulk remind counts anyone with a presentation still missing one.
3. **The email named one presentation.** New merge field `{{presentations}}` — one line per presentation:
   `• Title — Room, Wed, Sep 1, 09:00 EDT` (event timezone). Both default templates use it; migration 018 rewrites
   the seeded sentence in existing templates and leaves reworded ones alone. In a template without it,
   `{{talk_title}}`, `{{room}}` and `{{session_time}}` read as lists ("A, B and C") rather than the first talk.
   The per-speaker send (D-086) lists every non-canceled presentation too.

Tests: `apps/api/src/services/comms.test.ts` (wording, timezone, default templates) and 3 cases in
`tests/invariants/speakers-add-and-send.test.ts` (list counts, one batch email naming both, single send names both).
Found while testing: pg returns `starts_at` as a Date, so sorting with `localeCompare` threw — compare as time.

## D-088 (2026-09-24): Presenters get their own session cookie — Status: ACCEPTED (Travis's call)
Staff and presenters share the API origin and both sessions were set as `pmp_session`, so a staff member who opened
a speaker link and signed in (e.g. to check what a speaker sees) silently lost their staff session — and signing in
as staff ended the presenter's. Found while testing a multi-session speaker on 2026-09-24.

Presenter sign-in (`POST /portal/login`) now sets **`pmp_presenter`**; staff keep `pmp_session`. The session
middleware reads `pmp_presenter` on `/api/v1/portal/*` and `pmp_session` everywhere else, and **each accepts only its
own kind** — a presenter token under the staff name, or a staff token under the presenter name, resolves to no one.
New `POST /portal/logout` ends only the presenter session (the portal used `/auth/logout`); the speaker portal's Next
middleware checks `pmp_presenter`. `/auth/session`'s kind check stays as a second line.

Effect on deploy: presenters signed in before this must sign in again (their token sits under the old name).
Tests: 5 cases in `tests/invariants/auth-separation.test.ts` ("side by side").

Also 2026-09-24, speaker portal: choosing or dropping a file only *selects* it — name, size, "Nothing has been
uploaded yet" — and **Submit presentation** starts the upload (with Choose a different file / Cancel). It used to
upload the moment a file was picked, and "Drag your presentation here" had no drop handler.

## D-089 (2026-09-24): Release permission is settable, and a co-presented talk needs every presenter's — Status: ACCEPTED (Travis's call)
Found reviewing the Archive builder on a new event:

1. **Nothing could set a release permission.** The archive (FR-SPK-003) leaves out any talk whose speaker is
   `undecided`, every speaker starts `undecided` (Add speaker, agenda editor, import), and no screen or route changed
   it — only the seed's MedTech speakers were `full`. So a speaker added any other way could never reach the client's
   package. Now `PUT /events/{id}/speakers/{speakerId}/release-permission` `{release_permission}` (presentation manager
   or above, audited as `speakers.release_permission_set` with before/after, 400 on an unknown value, 404 for another
   event's speaker), and a **Release** select on the Speakers screen: Not set / Full release / PDF only / No release.
   "Undecided" is shown as "Not set" everywhere (it matches the archive's "release permission not set"). Organization
   moved under the speaker's name so the extra column fits.
2. **A co-presented talk used one presenter's permission, chosen by chance** (`LIMIT 1`, no order). The scope now
   takes the most restrictive of all presenters — any `none` → excluded; any `undecided` → excluded; any `pdf_only`
   → PDF only; all `full` → PowerPoint and PDF — and names every presenter ("Kwame Osei, Rakibul").
3. **Archive buttons explain themselves:** Deliver says "Build a package first" / "still being built" / "last build
   failed"; Build says "see Excluded for why" when approved talks are all excluded (it said "Nothing is approved yet").

Tests: `tests/invariants/release-permission.test.ts` (10 cases, a real portal upload approved through the review
queue; reused probe event "Release Permission Probe", left archived). Removing the `undecided` rule makes the
co-presenter case fail.

## D-090 (2026-09-24): Revision status and upload-link status are told apart; dev mail can be real — Status: ACCEPTED (Travis's call)
Tracing "Request revision" (D-073) showed two mismatches and one gap:

1. **"Upload link" showed a review decision's email.** The column (D-086) read the speaker's last email of any kind,
   so a revision email appeared as "Sent" and hid the send icon. It now counts only emails sent from a template
   (invitation or reminder) — `template_id IS NOT NULL`; decision notices have none. The send-once guard counts the
   same way; a bounce on *any* email still blocks, since then the address is the problem.
2. **The Speakers screen said "Submitted" while the portal said "Needs revision".** The list now returns
   `talks_needing_revision` — presentations whose newest version is `changes_requested`, `rejected`, or failed
   inspection — and shows **Needs revision** / "1 of 2 need revision" (after "Not submitted", before partial counts).
3. **Real email in development.** `npm run dev`'s dispatcher never read `.env`, so it always wrote mail to disk even
   though `.env` says `MAIL_TRANSPORT=ses`. `dev:dispatcher` is now `node --env-file-if-exists=.env …`; the local `.env`
   gains `AWS_PROFILE=rfpilot` (SES for av-rfpilot.com lives in that account). **Guard:** the SES transport never sends
   to reserved test domains (RFC 2606/6761 — `.invalid`, `.test`, `.example`, `.localhost`, `example.com/net/org`);
   those are written to disk and recorded as `suppressed: "reserved test domain"`. Every seeded speaker and test probe
   uses one, and their bounces would count against the sending domain.

Verified 2026-09-24: request revision on Rakibul's "Opening Keynote" (Multi-Session Test 2026) → SES accepted the email
to irakibul568@gmail.com (status `sent`, message id recorded); Speakers shows "1 of 2 need revision" with Upload link
still "Not sent"; the portal shows Needs revision, the feedback and the upload box. Links in dev mail still point at
`PORTAL_BASE` (localhost:3001) and open only on the machine running the stack.

## D-091 (2026-09-24): Event settings are validated by the API — Status: ACCEPTED (Travis's call)
`PATCH /events/{id}` merged `settings` into the event exactly as sent. Both screens send a date picker's
`YYYY-MM-DD`, but the endpoint is reachable directly, so "tomorrow", "2026-13-45" or a date after the event would have
been stored and then shown in every speaker's portal and printed in every email.

`checkSettings` (services/events.ts) now runs before anything in the request is written, so a refused request
changes nothing (the same PATCH can also move dates, rooms and branding): `422 events.bad_settings` unless
- keys are only `upload_deadline` and `reminders`;
- `upload_deadline` is empty (no deadline) or a real calendar date (`2027-02-30` is refused) **on or before the
  event's first day** — the bound both date pickers already set (`max={starts_on}`), checked against the start date
  the same request may be setting;
- `reminders` is text of at most 200 characters.
No existing event violated these when they were added. Tests: 6 cases in `tests/invariants/event-configuration.test.ts`.

## D-092 (2026-09-24): A round accent-colour picker, and the accent is a real colour — Status: ACCEPTED (Travis's call)
The wizard's step 4 took the accent as free text and the API stored whatever was typed ("blue", "#44C7F"); event
settings used a bare `<input type="color">`. The accent was also shown in only one place, the Room Agent holding screen.

- **Picker** (`components/ColorPicker.tsx`, used by the wizard and event settings), after Travis's reference image: a
  round palette — 12 strong colours on the outer ring (including the platform's `#44C7F4`), 8 soft tints inside, white
  at the centre — ringed by a rainbow rim that opens the system picker for any other colour, plus a hex field
  (a missing `#` is added; applied once six digits are valid) and Done. Opens as a popover portalled to `<body>` (so a
  card's entry animation cannot clip it), placed under the button and kept on screen; closes on Done, Esc or a click
  outside. The chosen swatch is ringed; swatches lift on hover/focus.
- **API** (`checkBranding`, services/events.ts, before anything is written): branding may hold only `accent`, and it
  must be `#RRGGBB` → otherwise `422 events.bad_branding`. Stored in capitals. Every existing event was `{}` or
  `#44C7F4`.
- **Used:** `GET /portal/session` returns `event.accent`; the speaker portal shows it as a short bar above the event
  name (as the holding screen edges its slide). Emails are plain text, so they carry no colour.

Tests: 2 branding cases in `tests/invariants/event-configuration.test.ts`. The "event header & slide template" upload
next to it is still the disabled M1-4 placeholder (no storage or consumer exists yet).

## D-093 (2026-09-24): Event header image and slide template — Status: ACCEPTED (Travis's call)
Step 4's "Event header & slide template · Upload…" was a disabled M1-4 placeholder with nothing behind it. Built:

- **Header** — PNG, JPEG or WebP, ≤ 5 MB, shown as a banner across the top of the speaker portal (4:1, cover).
- **Slide template** — PowerPoint `.pptx` / `.potx`, ≤ 50 MB, which speakers download from a "Slide template" card
  at the top of the portal.

API (`services/brandAssets.ts`): `PUT /events/{id}/assets/{header|template}` (raw body, percent-encoded
`x-file-name`), `DELETE` and `GET` of the same (staff), and `GET /portal/assets/{kind}` (the signed-in speaker's own
event only). Presentation manager or above to change; audited (`events.asset_uploaded` / `_removed`, with sha256);
archived events refuse writes (D-062 middleware). The bytes decide the type, never the name: image magic numbers for
the header; for the template a real OOXML zip with `[Content_Types].xml` and `ppt/`, refusing `.pptm/.potm` names or
any `vbaProject.bin` (macros), and every file goes through the malware scanner. Stored under
`events/{id}/branding/{kind}-{uuid}` (local `FILE_ROOT` until S3); the event's `branding.header|template` records name,
type, size, time and storage key — the key never leaves the server (responses and `/portal/session` omit it). PATCH
branding still accepts only `accent` (D-092), so the records cannot be forged through it. Served with the sniffed
type, `nosniff`, and inline for the header / attachment for the template. Removing drops the record; the stored bytes
are kept (named in the audit).

UI: `BrandAssetField` in the wizard's step 4 and on event settings — uploads as soon as a file is chosen (no separate
save), header preview, template Download, Replace, Remove, and the server's refusal shown inline.

Tests: `tests/invariants/brand-assets.test.ts` (12 cases; reused probe event "Brand Assets Probe", left archived).
Not done: the Room Agent holding screen does not use the header yet.

## D-094 (2026-09-24): Date pickers open above the page; the wizard drops "Draft so far" — Status: ACCEPTED (Travis's call)
The speaker upload deadline's calendar was cut off below the weekday row: react-datepicker's popup uses fixed
positioning, and inside a card whose entry animation leaves a transform, "fixed" is relative to — and clipped by —
the card (the same cause as the InfoTip and slide-viewer fixes). `DateField` and the time field now pass
`portalId="dxg-datepicker-portal"`, so every calendar renders in a container on `<body>`. The wizard's "Draft so far"
card (name, days, rooms) is removed at Travis's request; the steps themselves show the same information.

## D-095 (2026-09-27): Speakers can be removed; adding one needs a presentation — Status: ACCEPTED (Travis's call)
**Remove.** A speaker row cannot be deleted once anything refers to it — sent emails, uploads, comments, sign-in
records and the audit chain are history — so removal is a mark (migration 019: `speakers.removed_at`, `removed_by`).
`DELETE /events/{id}/speakers/{speakerId}` (`removeSpeaker`, presentation manager or above) takes the speaker off every
presentation, revokes every link and access code (`speaker_tokens`) and ends any portal session (`auth_sessions`),
and audits `speakers.removed` with name, email and the presentations they were on. Every query that already hid merged
duplicates (`merged_into IS NULL`, 17 places) now also hides removed speakers, and the portal's link resolution
refuses them. Files they uploaded stay with the presentations. Removing twice, or another event's speaker, is 404.
The same person can be added again later; they get a new record.
Speakers screen: a trash icon ("Remove speaker") in Action, confirmed in an on-page dialog that says what happens.

**A presentation is required.** `POST /events/{id}/speakers` refuses a missing `slot_id` (`422 agenda.incomplete`,
"Choose the presentation this speaker is giving."): a speaker on nothing has nothing to upload for and gets no
invitation. The form's presentation list has no "Not assigned yet"; it starts on "Choose a presentation…" and Add
speaker stays disabled until one is chosen (with a note when the agenda has none). A speaker can still end up on no
presentation by being taken off it on the agenda, so the send-link `comms.no_talk` refusal stays.

Tests: `tests/invariants/speakers-add-and-send.test.ts` — presentation required, duplicate on the same presentation,
and 5 removal cases (off presentations and directory, link stops working, cannot be emailed, audited, twice/other
event 404, re-add creates a new record, role refused).
The Speakers screen's "Release" column is now **Archive permission** (also on the event's Speakers tab), with an
"i" note: what the speaker agreed the client may keep after the event, what each choice puts in the post-event
archive, and that a shared talk follows the strictest speaker's choice.

## D-096 (2026-09-27): Automatic upload reminders — Status: ACCEPTED (Travis's call)
The event's "Reminders" setting was free text ("T-14 · T-7 · T-2 · missing-file only") that nothing read, and the
Communications screen stated "Automated reminders: T-14 · T-7 · T-2 before the deadline, missing-file only" — no
reminder had ever been sent on a schedule (there is no worker). Now they are real (FR-COM-002):

- **Setting:** `settings.reminder_days`, chosen from 14 / 7 / 3 / 2 / 1 days before the upload deadline; an empty list
  turns them off. The wizard's step 3 and event settings show five toggle buttons (default 14, 7, 2) instead of the
  text box. The API refuses any other value and the old `reminders` key (D-091's `checkSettings`). Migration 020 drops
  the text and gives every event the default.
- **Scheduler** (`services/reminders.ts`, started with the API, every 15 minutes, `REMINDERS_DISABLED=1` turns it off):
  only **active** events with a deadline; a reminder day is due from **09:00 on that day in the event's timezone** until
  the deadline passes; it sends the event's reminder template through the ordinary batch (`sendBatch`, missing files
  only), so every guard applies — no address, bounced, reserved test domains (D-090), and anyone sent that template in
  the last **12 hours** (shorter than the manual 24 so reminder days a day apart both go).
- **Once only:** `reminder_runs` (unique per event, deadline and day) records each run, under a transaction-level
  advisory lock so two API instances never both send. If the server was down across a reminder day, the next run sends
  **one** reminder for the most recent day due and records the missed ones as `caught_up` — never a burst. Moving the
  deadline starts a fresh set. An event that cannot send (e.g. no reminder template) is recorded `failed`, not retried
  every tick.
- **Communications:** the false line is replaced by an "Automatic reminders" card: the chosen days and deadline, the
  next reminder's date, what each past run did, or why it is off (no deadline / not activated / turned off).

Tests: `tests/invariants/automatic-reminders.test.ts` drives the scheduler with a chosen clock (8 cases: nothing
before a reminder day or before 09:00; once only; a missed day folded into the next; nothing after the deadline; a moved
deadline starts afresh; off stops it; a draft sends nothing). Existing tests moved from `reminders` text to
`reminder_days`.

## D-097 (2026-09-27): Email addresses are validated, and bounced addresses are never mailed again — Status: ACCEPTED (Travis's call)
To protect the sending domain's reputation (av-rfpilot.com via SES): hard bounces and spam complaints are what mail
providers punish. Before this, nothing checked an address at send time; the spreadsheet import did not check emails
at all; Add speaker and add-presenter used a loose `x@y.z` pattern; and a bounce was only remembered on the one
speaker record, so the same dead address on another speaker or event was mailed again.

- **`@pmp/email` `checkAddress`** (no network): RFC 5321 lengths, a valid local part, a dotted domain with a real
  top-level label, no spaces/double @ — and common provider typos (gmial, gamil, gmail.con, hotmial, outlok, yaho,
  iclod…) refused with the likely address ("Did you mean jane@gmail.com?").
- **`@pmp/email` `verifyAddress`**: `checkAddress`, then DNS — the domain must have an MX record, or an A/AAAA record
  to fall back on (RFC 5321 §5.1), and not a null MX (RFC 7505). Cached an hour per domain. If DNS cannot answer
  (timeout, offline) the address is allowed, marked `unverified` — never block work on a network blip. Reserved test
  domains are not looked up; `EMAIL_DNS_CHECK=0` turns the lookup off.
- **Where addresses are typed:** Add speaker and the agenda's add-presenter refuse a bad address
  (`422 speakers.bad_email`, stored normalised with a lower-cased domain); the schedule import flags every bad presenter
  address as a **blocking** issue on its row and column (text checks per row, one DNS look-up per distinct domain).
- **Before every send (dispatcher, `apps/dispatcher/src/guard.ts`):** whatever queued it, a message is not handed to
  the provider if the address fails `verifyAddress`, or if that address has **ever bounced or complained on any event**
  (case-insensitive). The communication is marked `failed` with the reason and a `failed` delivery event.
- **Earlier refusals:** batch recipients and the per-speaker send treat an address-level bounce/complaint as bounced
  (reported before queueing, `comms.bounced_conflict`).

Scan of the dev database: 193 distinct speaker addresses, 1 refused — `wallace@Branch-productions.com` (Test Event),
whose domain takes no mail. Tests: `packages/email` validate + verify unit tests (fake DNS), and 5 cases in
`tests/invariants/speakers-add-and-send.test.ts` (typo with suggestion, add-presenter, import blocking, address-level
bounce across speaker records incl. the dispatcher guard, invalid address at send time).

**Test harness, same day.** Full invariant runs had begun cancelling whole suites: 23 suites sign in as
`admin@example.invalid`, each sign-in spends a fresh 30-second authenticator step, and the step lock queued them
(~10 minutes, past the hook timeouts). `tests/helpers/signIn.ts` now shares the admin's session across suites (kept
beside the step ledger, checked live against `/auth/session` before use, re-checked under the lock) — admin only,
because a session snapshots roles and suites that grant a seeded account a role must sign it in afterwards. A full run
went from ~10 minutes to ~70 seconds. Running suites concurrently then exposed two old overlaps, fixed:
`admin.test.ts` cleaned up with the prefix `"probe-"`, deleting other suites' probe accounts mid-setup (now
`"probe-admin-"`); and password-reset counted the whole mail folder (now counts only mail to its own address). The
reminders suite clears its probe's `reminder_runs` in `before` (migration 020 grants DELETE on it) and uses fixed dates.
Result: 271/271 invariants twice in a row, 0 cancelled.

## D-098 (2026-09-27): Production-ready on one server — built and rehearsed, not deployed — Status: ACCEPTED (Travis's call)
Travis's choices: one server (Docker Compose), subdomains of av-rfpilot.com (`pmp.` staff, `speakers.` portal), for
DXG and their clients, build now and deploy later. Runbook: `docs/infra/PRODUCTION.md`.

- **Same-origin API.** Each app serves the API under its own `/api` (Caddy in production, a Next rewrite in
  development); browser code uses `/api/v1`, server-rendered code `API_INTERNAL_ORIGIN` at run time — one build for any
  domain, and each site's cookie is its own. The API no longer reflects any Origin: only `STAFF_BASE`, `PORTAL_BASE`
  and `CORS_ORIGINS`, and a POST/PUT/PATCH/DELETE from any other origin is refused (`403 request.cross_site`, CSRF).
  `X-Forwarded-For` is trusted only as the last hop behind `TRUST_PROXY=1` (it was spoofable for sign-in throttling).
- **S3 storage** (`packages/files/src/s3.ts`, `FILE_STORAGE=s3`) behind the existing `Storage` interface: objects in
  S3 under the same content-addressed keys, SSE, SHA-256 checksums; upload parts staged on local disk and assembled.
  Archive packages now go through storage too (old local packages still readable). Closes the TO DO item.
- **ClamAV** (`ClamdScanner`, INSTREAM over TCP, fails closed) when `CLAMAV_HOST` is set; required in production.
- **Hardening** (`apps/api/src/config.ts`): the API refuses to start in production with missing/unsafe settings;
  security headers; no `X-Powered-By`; per-address rate limit on sign-in, MFA, portal sign-in and reset requests
  (production default 30 per 5 min); graceful drain on SIGTERM.
- **Deployment** (`deploy/server/`): one multi-target Dockerfile (api with LibreOffice, dispatcher, staff, portal
  standalone Next servers, unprivileged user), Compose with Caddy (automatic TLS, HSTS, security headers), Postgres,
  ClamAV (limits raised to 2 GB), a one-shot migrate job, nightly `pg_dump` to S3; `.env.example`.
- **CI** (`.github/workflows/ci.yml`): lint, type-check every app, unit tests; invariants against a real Postgres with
  the API and dispatcher running; all four images build.
- **Migration 021** moves `citext`/`pgcrypto` to `public`: on a fresh database the migration runner had put them in
  `pmp`, where `pmp_app` cannot resolve the type — every fresh install would have failed.
- **Rehearsal** (`docker-compose.rehearsal.yml`, MinIO + `*.localhost`): 21/21 smoke checks, including a real deck
  through clamd → S3 → LibreOffice → preview, with no file on the API's disk. Found and fixed the migration-021 bug, a
  clamd config that never became ready, and an upload volume the `node` user could not write.

Not done (in the runbook): creating any AWS resource, DNS, the SNS bounce subscription, a restore drill, uptime
monitoring. Still open product gates: G0-6b visual sign-off, G0-1 Room Agent PowerPoint PoC.

## D-099 (2026-09-27): Password fields show/hide and rate the new password — Status: ACCEPTED (Travis's call)
After Travis's reference: every password field (sign-in, temporary/current, new, confirm) has an eye button to show or
hide what was typed, and a new password has a three-part strength bar — one red segment for too short (< 6) or a
common password, two amber for fair, three green for strong (≥ 14 characters, or ≥ 10 with three kinds of
character) — with the reason in words. The confirm field says whether it matches. `components/PasswordField.tsx`,
used by Set your own password, Reset password and sign-in. The bar mirrors `@pmp/auth` checkPassword; the server
still decides. Also: no `X-Powered-By: Next.js` header (Caddy strips it; `poweredByHeader: false` in both apps).

## D-100 (2026-09-27): Root admins and staff; emailed temporary passwords; deleting accounts — Status: ACCEPTED (Travis's call)
Account type is a property of the account, not an event role. **Root admin** (`users.is_root_admin`, any number of
them) sees every event and every account and alone administers accounts and assignments. **Staff** hold roles on the
events they are assigned to and see nothing else — not the account list, not root admins, not other staff. Before
this, `platform_admin` was an event role and any project manager on any event could list every account and create
new ones. Migration 022 made every former `platform_admin` holder a root admin and deleted those event rows; the
principal still carries `platform_admin` in `roles` for a root admin, so every existing "platform-wide" check keeps
working, and `principal.is_root_admin` is the new explicit flag. `platform_admin` can no longer be granted per event
(`admin.unknown_role`). The role is chosen on Create an account (Staff / Root admin), shown as a badge on each row and
under the name in the sidebar, and can be changed later (make root admin / make staff; ends their sessions).
A staff member who creates an event is made its project manager — without it they could not open their own event.
**Temporary passwords are emailed** to the account (create and reset) and never returned to the administrator; the
outbox row is `sensitive` and the dispatcher replaces the body once sent. Passing `password` to `POST /admin/users`
(test harness only) sets it without an email. **Delete** (`DELETE /admin/users/:id`) is soft: the row stays for audit,
grants and uploads, but password, authenticator, recovery codes, sessions, reset links and event roles go, the account
is hidden from the list, and the email moves to `deleted_email` so the address can be invited again. Refused: deleting,
deactivating or demoting yourself (`admin.self_lockout`), or the last active root admin (`admin.last_admin`, 409).

## D-101 (2026-09-27): An event starts tomorrow at the earliest; the start date is never capped by the end — Status: ACCEPTED (Travis's call)
Create event's start picker was bounded above by the end date, so once an end was chosen every later day was greyed
out and read as "unavailable", while today and past days stayed selectable. Now both pickers start at tomorrow; the
start has no upper bound, and choosing a start after the current end moves the end to the same day. The API refuses
`starts_on` on or before today in the event's own time zone (`events.bad_dates`, 422) when an event is created, and
when a draft's start date is changed — re-saving a draft whose start has since passed, without changing it, is allowed.
`tests/invariants/event-dates.test.ts`.

## D-102 (2026-09-28): Reminders never go out at night, and never right after another email — Status: ACCEPTED (found in the first production end-to-end test)
On production, an event activated after its 14- and 7-day reminder dates had passed sent its caught-up reminder at
00:39 New York time, 32 seconds after the speaker's upload-link email. Two rules caused it: a missed reminder day was
due at any hour (only "today" waited for 09:00), and the 12-hour cooldown counted only earlier reminders, not the
upload link. Now nothing is sent before 09:00 event time, missed days included, and the automatic reminders skip any
speaker emailed about the event at all in the last 12 hours (`sendBatch` `cooldownAnyTemplate`, used by the
scheduler only; manual batch sends keep the per-template 24-hour guard). The skipped speaker is counted under
"emailed about this event in the last 12 hours". Two new cases in `tests/invariants/automatic-reminders.test.ts`.
Same entry: a PDF preview's `derived_objects.bucket` was always written as `'local'`, even on S3 where the file really
is; it now records the S3 bucket (nothing read the column, so the only effect was a misleading row).
Same entry: archive zips now set the UTF-8 file-name flag (general-purpose bit 11). Names carrying "·", curly
quotes or accented speaker names were written as UTF-8 but unflagged, so Windows Explorer, bsdtar and Python read them
in the DOS code page ("┬╖", "ΓÇ£"); macOS Archive Utility happened to guess right. `zipWrite.test.ts`.

## D-103 (2026-09-28): Background jobs run in a separate worker process — Status: ACCEPTED (Travis's call)
PDF previews (D-067/D-074) and automatic reminders (D-096) ran inside the API, so a second API instance would have run
two copies of every loop, and a busy conversion shared the API's process. They now run in `worker` —
`apps/api/src/worker.ts`, the API's own code and image (LibreOffice included) started with a different entry point;
compose service `worker`, `npm run dev:worker` (part of `npm run dev`). BUILD_SPEC's `apps/worker` + BullMQ is not
adopted: the queue is already Postgres (`pdf_conversions`, `reminder_runs`), and a second copy of the services in
another app would drift. The API only queues: a row plus `pg_notify('pmp_pdf_queued')`, delivered on commit, which the
worker LISTENs for (a 5-second poll covers a dropped connection). Claims are taken with `SKIP LOCKED`; a
`converting` claim older than the conversion timeout + 1 minute is put back (it replaces "reset every claim at start",
which would have stolen a second worker's live job). SIGTERM: stop taking work, finish the file in hand for up to
25 s (`stop_grace_period: 30s`). Liveness: `worker_heartbeats` (migration 023, one row per `worker@host#pid`, every
30 s, removed on clean stop, pruned after a day); `/ops/health` adds `"worker":"up"|"stale"|"none"` without changing
`status`, so the uptime alarms still mean "the sites are down". `tests/invariants/worker.test.ts`; CI starts a worker.

## D-104 (2026-09-28): G0-6b visual acceptance passed — DXG approved all 17 screens — Status: ACCEPTED (DXG, via Travis)
The VISUAL_ACCEPTANCE §3 sheet was run against the **built app**, not the enhanced prototype: each of the 17 baseline
screens (prototype/client-baseline.html, left) beside the same screen in the application (right), 1440×900, with the
speaker and client portals also at 375×812 — captured 2026-09-28 from local development on the demo event MedTech
Forward 2026 (signed in as the seeded root admin, a presenter, and the client event admin). Each row listed its
logged deviations; the sheet stated that items 1–3, 6 and 7 of VISUAL_ACCEPTANCE §2 still bind and that colour and
type follow Kravio (D-078). Screen 18 (Event details) has no row: it was folded into the command centre (D-058).
Shared by Travis with DXG as a claude.ai page (https://claude.ai/artifact/TyTPTwPeWB8Jdq6t3UK3bb) recording one
decision per screen; **17/17 approved, no change requests or notes**, all recorded 2026-09-28 07:09–08:14 UTC by one
reviewer account. This satisfies G0-6b and the SRS §22 prototype criterion; M1's [B] frontend tasks are no longer
gated on it. The approved sheet is the baseline for visual regressions from here: re-run it at each milestone that
touches UI and at M7 UAT.

## D-105 (2026-09-28): Only scanned, inspected files can be reviewed or approved — Status: ACCEPTED (security fix)
Found while checking the Speaker Ready Room: a USB file carrying the EICAR test signature was quarantined as it
should be, yet it stayed in the review queue (every version is created `awaiting_review` before its scan) and a
reviewer could claim and **approve** it, which queued it to its room — no waiver, no override. `decide()` checked the
review state and the role, never WORKFLOW_STATES §1/§3's eligibility. Portal uploads were exposed the same way; no
quarantined file exists in production. Now: claiming requires `processing_state = 'stored'`; approving also requires a
finished inspection and no unwaived blocking finding (`review.ineligible_conflict`, 409, with the reason); the queue
lists only stored files; and a `malware` finding cannot be waived (`inspection.not_waivable_conflict`) — releasing a
quarantined file stays the platform-admin override §1 describes (not built). Two invariant fixtures had relied on
approving plain text named `.pptx` (a blocking "corruption" finding) and now upload a minimal real package.
`tests/invariants/review-eligibility.test.ts`.

## D-106 (2026-09-28): The presentation receipt can really be printed and emailed — Status: ACCEPTED (Travis's call)
On check-in, after sign-off, "Print receipt" showed "Receipt sent to the station printer" and "Email receipt" showed
"Receipt emailed to …" — and neither did anything. Now: **Email receipt** calls
`POST /srr/checkins/{id}/receipt/email`, which emails the speaker (talk, room and time, version, signed-off time
and station, technician — no file fingerprint, Travis's call; it stays in the stored receipt and audit) through the outbox, records it in `communications` (mail log, archive) and
audits `srr.receipt_emailed`; no receipt yet → 409, no address → 409 saying to print instead. The message names the
address it went to. **Print receipt** opens `/events/{id}/srr/{checkin}/receipt` in a new tab — a receipt laid out for
paper with speaker/technician signature lines — which opens the browser's print dialog; `@media print` hides the
sidebar, top bar and buttons. Printing goes to whatever printer the station computer has; there is no printer
integration. Test in review-eligibility.test.ts.

## D-107 (2026-09-28): Row menus are drawn on the page, never inside their card — Status: ACCEPTED (bug fix)
The Speaker Ready Room's "Check in → At which station?" menu was cut off by the card around it: it showed the first
two stations (both in use) and hid the third, the only free one — so no speaker could be checked in there. The same
recurring bug class as D-094. `components/FloatingMenu.tsx` (`useFloatingMenu` + `FloatingMenu`) draws a row menu on
<body> with fixed positioning under its button, flips it above when there is no room below, follows scrolling, and
closes on an outside click or Escape. Used by the SRR station picker and the Files screen's row actions and room
filter (the only other in-table menus). With no menu left to clip, every wide table now scrolls inside its card on
narrow screens (the SRR/Files exception from the narrow-screen fix is gone).

## D-108 (2026-09-28): Staff-usability batch 1 — nothing misleads or dead-ends at a live event — Status: ACCEPTED (Travis's calls on three points)
First batch of `docs/UX_REVIEW.md`: every High finding that would mislead or strand someone at a live event.
**Speaker portal:** the demo "Simulate connection loss" button is gone (a real Pause instead); a dropped connection
retries each part (1/3/8 s) then pauses with Resume, keeping what was uploaded — the promise on the upload box is now
true; statuses are the speaker's words with a "what now" line (not "Update pending ack"); a speaker can **upload a new
version until the talk is signed off** (Travis's call) — it goes to review and the approved copy stays in use; check
results in plain words, never virus names or raw data; a thank-you after upload. **Onboarding:** the API asks for the
sign-in app *before* checking for an event role, and changing a password keeps that session signed in, so a new
account goes temporary password → own password → sign-in app ("Step 1/2 of 2") without bouncing; "no access" says
"You haven't been added to an event yet", points to Event assignments, and has a real Sign out
(`SignOutButton.tsx`); the client portal has a header with Sign out and Change password; staff refused a client
page get a way back. **Speaker Ready Room:** Check out is always available (with a confirm when nothing is signed
off); a blocked or unchecked newest version says why and what to do; sign-off stays allowed on any clean version
(Travis's call) and the page says when the version is not yet approved; a version arriving after sign-off can be
confirmed; the quarantine message mentions an approved copy only when one exists. **Rooms:** room words not talk
words ("Not ready", "Room PC not reporting", "room PC last seen 6 days ago — check it is on and online") in one place
(`lib/roomWords.ts`) for Room sync and the command centre; "Device key" → "connection code"; the always-green
"OFFLINE-SAFE ✓" became a real Connected / Not reporting badge; Launch keeps its label until G0-1 but now says
"Recorded as presented … opening it on the room PC isn't connected yet" (Travis: G0-1 comes next); dead "Manual sync"
and milestone codes removed. **Review:** Approve is disabled with a visible reason while checks run or a blocking
problem is open ("Checks passed" only when true); queue rows show the worst problem; no "state · lock" line; waive
and roll back use inline forms with an empty required reason (no pre-filled `window.prompt`); "Ask the speaker to fix
this" opens an editable message before sending; virus findings offer no waiver; reset 2FA confirms. **Setup:**
event label from its dates (Upcoming / Onsite now / Event over — ready to archive); manual agenda rows say they save
at once; **speakers' email can be corrected** (`PUT /events/{id}/speakers/{sid}/email`, same checks as adding) and
the link resent after a bounce — bounces now block by the address on file; Merge asks which record to keep; the fake
"Test send" is gone; batch send asks first and never repeats the once-only invitation; Archive's Deliver says the
real reason (delivered / expired / build stopped) and the PDF message no longer names LibreOffice. **Errors:**
`friendlyError` (@pmp/format) replaces API messages that only a page bug can cause, and server faults, with a plain
sentence in both apps. Deferred to batch 2: talks shown "Synchronized onsite" while their room PC is silent (R7 —
needs freshness in the status rules). Tests: admin (onboarding order, password session), speakers (email correction,
conflict), format (friendlyError); 298/298 invariants.

## D-109 (2026-09-28): G0-1 Phase A — the Room Agent PoC is built and waits only for Windows — Status: ACCEPTED (plan: `docs/poc/G0-1_PLAN.md`)
Everything in G0-1 that can be built and proved without Windows is done, so the Windows run (Phase B) is setup plus
one command per matrix item. **`apps/room-agent`** (Electron 38, not deployed anywhere; servers and CI skip its
binary via `ELECTRON_SKIP_BINARY_DOWNLOAD`): a **supervisor** that owns the rules — one show at a time (a second
launch is refused as busy), only files inside the library that exist, are not Keynote and match the approved
SHA-256 may launch, the holding screen is up whenever nothing is showing, a crash or a PowerPoint that stops
answering (two missed status polls) is relaunched once and then given up to the holding screen, leftover PowerPoint
processes are ended at start and on reset, and the current show is written to disk so a restarted agent resumes it
(and a stopped show is not resumed); decks that link to video missing from the PC still launch and the gap is
reported. Three interchangeable **playback drivers**: `com` (in-process COM through `winax`, installed only on the
Windows test box), `helper` (a PowerShell process speaking JSON lines, the D-002 fallback) and `fake` (Mac/CI). Both
real drivers open decks read-only with macros forced off (AutomationSecurity 3) and alerts off, and pick the monitor
through PowerPoint's DisplayMonitor setting. A loopback-only **control port** (127.0.0.1:47800: status, launch,
stop, reset, displays, show) is what the harness drives today and what the real Launch (M5-3) can use later. A
**watchdog** and a sign-in scheduled task cover items 10 and 13 without admin rights. **Harness**
(`apps/room-agent/harness/run.ts`): one command per item 1–16, writing `docs/poc/evidence/<os>/item-NN/result.json`;
scripted items measure themselves, visual ones ask the operator; short runs record NEEDS_REVIEW rather than PASS;
`report` builds the summary table. **Corpus** (G0-7 slice): generated test decks and media in
`tests/fixtures/g0-1/` (MANIFEST.md; generator in `scripts/g0-1-corpus/`). Runbook `docs/poc/G0-1_RUNBOOK.md`,
report template `docs/poc/ROOM_AGENT_POC.md`. Proved on macOS against the fake driver: 23 unit tests (supervisor
rules, helper protocol, helper death and hang, tasklist parsing) and the harness end to end (items 1, 15, 16). **Not
proved, by design:** anything about real PowerPoint — that is Phase B, and D-002 stays provisional until it passes.

## D-110 (2026-09-28): Staff-usability batch 2 — one plain-language vocabulary — Status: ACCEPTED (Travis: keep DXG's status labels, explain them inline)
Second batch of `docs/UX_REVIEW.md`. **One vocabulary** (`packages/format/src/vocabulary.ts`, both apps and the API):
talk status (label + meaning + next step), a speaker's own talk status, file-version, inspection, check, severity,
room-copy, email, archive, import-row, comment-lane and role words, one set of sign-in words ("sign-in app", "backup
codes", "DXG administrator"), time zones by name with US zones first ("Eastern Time (New York)", stored values stay
IANA), readable dates and ranges, plurals; an unknown code is humanised, never shown raw. **Talk-status labels are
unchanged** — VISUAL_ACCEPTANCE §2.2 forbids renaming without DXG; instead the meaning and next step are shown
visibly on detail, check-in and SRR headers (hover on dense tables). **R7:** a talk "Synchronized onsite" /
"Approved — delivering" / "Update pending ack" whose room PC has not reported for 5 minutes (the readiness threshold)
turns amber with "Last confirmed … ago — the room PC is not reporting"; the risk list keeps such talks;
`deriveTalkStatus` is unchanged. **Screens:** Files ("Older version", "Held back — failed the virus check…" as the
reason a file can't be downloaded), Archive (state + next step, one expiry sentence), Import ("New / Will update / No
change", neutral), Speakers (email states "Sending", "Marked as spam" with next steps; text on the row actions),
Communications, event dates and zones, Review (worst finding as "Must fix · 2"), Inspection (no JSON), Presentation
detail, Room Agent ("Switch to v3", "New version ready — switch needed"), receipt ("venue local time"), Staff accounts
("Sign-in app set up", "Must choose a password", "Access level"), Event assignments (role names with one-line hints),
sign-in and sign-in-app setup (backup codes can be copied, downloaded and printed; lost-phone path; no "SHA1"),
client portal, speaker portal (shared speaker words). **API messages:** every message quoting BUILD_SPEC, backticked
fields, value lists, "No such …", LibreOffice or checksum internals is a plain sentence with a next step; workflow
refusals from @pmp/domain are reworded centrally by code (`plainError`, e.g. "Only a Reviewer or Project manager can
do this."); lockout says "Try again in 12 minutes"; no error `code` changed. Speakers' "access code" is kept (it is
their sign-in code, not a backup code). Tests: vocabulary unit tests; one invariant updated for the new wording;
298/298 invariants.

## D-111 (2026-09-28): Staff-usability batch 3 — every greyed-out control says why — Status: ACCEPTED
Third batch of `docs/UX_REVIEW.md`. A greyed-out control now says why **on the page** (hover text is useless on
touch screens and in print), in one plain line with the alternative, through one component
(`components/WhyNot.tsx`, `.why-not`). Exceptions: a control greyed only while its own request runs, and paging at
an end. **Setup:** create event ("Enter a name, start date and end date to continue"; steps say "Finish Basics
first"), Import's Save row (what is still needed), Speakers ("Remind speakers missing files (N)" — counted over the
whole event, since the send goes to everyone; row Email link, Save address, Add speaker), Communications, Files
("Tick the files you want first"), Archive (Build / Deliver). **Review & onsite:** "Preview slides" is real — it shows
the version's slides inline or asks for a preview, and otherwise says why (no milestone code); SRR Check in ("Every
station is in use — check a speaker out") and station Remove; USB intake lists what is missing before anything
uploads; Room Agent Launch is greyed with the server's own rule ("No approved file on this room PC yet", "Switch to
vN above to play it"), "Manual sync" became "Check for updates" (a real action), and the room header no longer says
"all files present" beside talks that are not on the room PC; review, inspection and roll-back forms say what to
write. **Accounts & navigation:** Staff accounts gives the true reasons from the server's rules (your own account;
the only active DXG administrator; no sign-in app to reset); the sidebar says "Choose an event above…" and, with no
events, "Create your first event" (DXG administrator) or "Ask a DXG administrator to add you to an event"; the
client portal says why downloads are closed and hides the PDF button when there are no PDFs. The speaker portal had
no greyed-out controls. No API changes.

## D-112 (2026-09-29): Staff-usability batch 4 — no technical detail on screen — Status: ACCEPTED
Fourth batch of `docs/UX_REVIEW.md`. Nothing a person reads — screens, tooltips, toasts, API messages, emails — shows
file fingerprints or checksums, "heartbeat", "agent", "device key", "manifest", "fleet", "server-side",
"byte-identical", decision or milestone codes, or raw merge syntax (code comments keep their decision codes; data
fields are unchanged). **Setup:** Files drops the sha256 line; event details drop "(D-064)"; Archive says "contents
list" and "if a file in storage has changed or is damaged … contact DXG support"; the command centre says "Updated
automatically from each room's PC"; **the email template editor has plain Insert buttons** ("Speaker's first name",
"Event name", "Upload link", …) and a **live preview as a real speaker would receive it**; the stored template format
is unchanged and the API's template messages point to the Insert buttons. **Review & onsite:** Presentation detail
drops the checksum column and fingerprint; a roll-back says "the room technician must switch to it on the room PC";
the check-in receipt reads "v2 · deck.pptx · 24 slides" (the API adds file name and slides to the receipt it
returns; the stored receipt is unchanged); USB intake says "Virus check" / "Check & import file" / "Change" and, after
a refresh, the last USB import's result; "Device key" → "connection code" with where to enter it; the Room Agent
header says when the room PC last reported. **Accounts, portals, API:** the client portal shows "Final presentations
· N PowerPoint files · prepared Sep 3, 2026" and one expiry sentence; the client's zip is named "<Event> - final
presentations.zip" instead of a UUID; the speaker portal's resume line is plain; remaining API messages ("Unknown
asset.", device-key refusals, raw converter errors, "YYYY-MM-DD") are plain sentences. The DXG-approved screen name
"Room Agent" and the talk-status labels stay. Tests: one invariant asserts the receipt's file name; three deadline
assertions updated; 298/298 invariants.

## D-113 (2026-09-29): Staff-usability batch 5 — ask first, say what's next, show the three confirmations — Status: ACCEPTED
Last batch of `docs/UX_REVIEW.md`. **Ask first, on the page** (`components/ConfirmInline.tsx`; `window.confirm` /
`prompt` are gone — the desktop app's browser dismisses them, D-073): Staff accounts (new password, reset sign-in app
with a written reason, make staff / DXG administrator, deactivate, delete — each says what happens to that person, and
a notice afterwards says what they do next), removing an event role, removing a presenter, emailing one speaker's
link, "Remind speakers missing files", and pressing **A** in the review queue (the Approve button itself still acts
directly). **The three confirmations** (`components/ConfirmationStrip.tsx`) on Presentation detail, Check-in and (one
line per speaker) the Speaker Ready Room: 1 approved by a reviewer → 2 signed off by the speaker → 3 on the room PC and
switched in — each done / waiting with who and when, a "Next:" line, and the reminder that they are separate steps;
a newer approval re-opens sign-off; a quiet room PC shows amber. **Next steps:** "2 file warnings to review →", "Set
the deadline →", excluded archive rows link to their presentation and to where the reason is fixed (the API returns
the presentation id), "Next: assign them to an event →" after creating an account (Event assignments reads
`?assign=`), each not-ready room says what to do, Review deep-links a file (`?v=`), "Replace file" goes to the speaker's
check-in, approval says which room PC gets the file or that the session has no room. **Polish:** labelled portfolio
progress, reminders warn without a deadline, activation explained, "Deadlines & reminders", import problems listed
under each row, "Saved as soon as uploaded/picked", risk rows say why, no "live" dot after an event, a "Sent" counter,
rebuild warns about the client link, PDF retry is per version and reports the real outcome, SRR warnings show room,
time and "Open report", Check out marks, a real Sign out on "no access", the speaker login keeps the email and event
name in the tab (never the access code) and says who to ask for a new code, a clear thank-you after upload, the
deadline box hides once approved, minimum password length shown up front. API: additive fields only (presentation
detail `srr`, SRR dashboard sign-off/approval/room states and richer warnings, check-in approval detail, archive
excluded `slot_id`). **Open:** R48 "Technician review" — see UX_REVIEW. Tests: one new invariant; 299/299.

## D-114 (2026-09-29): "Technician review" is removed — Status: ACCEPTED (Travis's call)
R48 in `docs/UX_REVIEW.md`: the inspection state `technician_review` blocked approval, but nothing ever set it (ingest
writes passed / passed with warnings / failed; `refer_to_technician` was never called) and nothing could clear it on
screen. Rather than build a technician pass/fail step nobody asked for, the state is dropped: from the inspection
lifecycle (with its `refer_to_technician`, `technician_pass`, `technician_fail` transitions), the vocabulary, the
approval gate and the review screen, and from the database check (migration 024, which first moves any row in the
state to `failed` so it can never be approved unseen; production had none). A file that needs a person's judgement is
a warning the reviewer reads, or a failure with a waiver. Logged as a deviation in VISUAL_ACCEPTANCE §5.

## D-115 (2026-09-29): In-app Help — task guides and a glossary — Status: ACCEPTED
The last step of the staff-usability plan (`docs/UX_REVIEW.md`): DXG staff learn the platform from the platform. A
**Help** page (`/help`, `components/HelpView.tsx`) with: the three confirmations explained once; short task guides —
create an event, give a colleague access, invite speakers, change an email template, review and approve, when a file
fails a check, go back to an earlier version, check a speaker in, take a version by USB, room PCs, build and deliver
the archive, signing in and backup codes — each with who can do it, numbered steps in the words the screens use, and a
tip; a **glossary built from the shared vocabulary** (`@pmp/format`), so it cannot disagree with the screens; and one
search box over both. A **? Help** button in the top bar (not a sidebar entry: the sidebar's structure is DXG-approved)
opens the guide for the current screen (`guideForPath`). The guides are hand-written: when a flow changes, its guide
changes in the same commit.

## D-116 (2026-09-29): Practice events — learn by doing, with nothing reaching anyone — Status: ACCEPTED
DXG staff learn the platform by doing every job on a realistic event, in production, with no risk of emailing anyone or
touching a real event. **Start a practice event** on the Portfolio (`POST /api/v1/practice-events`, any staff account;
client accounts are refused by the staff check) builds, in one transaction and through the ordinary services — so
audit, outbox, RLS and the file pipeline behave as in real use — an active event "Practice — <name> — <Mon D>" for
14 days ahead (2 days, America/New_York, upload deadline and reminders set), 3 rooms, 2 Speaker Ready Room desks, six
talks with six made-up speakers (release permissions mixed), under one made-up client "DXG practice (not a real
client)". Four small real decks (`apps/api/assets/practice/`, from the G0-1 corpus) go through the real intake — stored,
virus-scanned, inspected, PDF preview queued — and are decided as the owner: one **approved** (queued to its room), one
**changes requested** (with a message, so a speaker email is produced), one **waiting for review**, one **waiting with
a warning** (linked video); two talks have nothing yet. Scan and inspection run inside the upload, so every state is
reached synchronously; no polling. The owner is the event's project manager (migration 025: `events.is_practice`,
`events.practice_owner`, `clients.is_practice`). At most **3** open (not archived) per person — `practice.limit_reached`
(422) says to archive one. **Archive** (unchanged) is how one is put away.
**Email, two locks:** (1) the dispatcher asks, before anything else — before even the address check — whether the
communication's event is a practice event; if so it records `communications.status = 'practice'` plus a
`communication_events` row, marks the outbox row dispatched and never calls the transport (`apps/dispatcher/src/
handle.ts`, tested with a stub sender and against the real database); (2) every practice speaker's address is
`first.last@practice.invalid`, a reserved domain the SES transport already diverts to disk (D-090). Shown as
"Practice — not sent" (`EMAIL_STATUS.practice`), counted in its own Communications tile, never under Sent.
**Containment:** a practice event's role is left out of the account's *flat* roles (`rolesFor`), so a room technician
who manages their own practice event is not a manager anywhere a flat question is asked (creating a real event stays
refused); inside it, the per-event roles apply as usual (the sidebar and event page now read roles on the current
event). A practice event cannot be duplicated (`events.practice_conflict`), and its client is never offered or
auto-picked for a real event. **Portfolio:** its own "Practice events" section (a Practice chip; an administrator sees
everyone's, with the owner's name), never counted with real events; archived ones leave the portfolio. **Every screen**
of one carries a thin banner. **Help:** "Practise safely" is the first guide. Reminders run on practice events (their
mail is diverted); the client portal, suppression guard and uptime checks are unaffected.

## D-117 (2026-09-29): Copy link copies — and never loses the link — Status: ACCEPTED (bug fix)
On production, Speakers → Copy link issued a link but copied nothing: the page fetched the link first and wrote the
clipboard afterwards, when the browser no longer counted the click, so the write was refused and the link flashed in
a toast for a few seconds. `lib/copy.ts` `copyText` now starts the write inside the click with a ClipboardItem whose
content is still being fetched, then falls back to a plain write and to `execCommand("copy")`. If every route is
refused, `CopyFallback` keeps the link on screen under the speaker's row, selected, with Copy and Open. Backup codes
and room PC connection codes use the same helper. Checked in the desktop app's browser: "Link copied" and the system
clipboard holds the speaker's link.

## D-118 (2026-09-29): Files reach a room only through a connected room PC — Status: ACCEPTED (bug fix, Travis's call)
Found on the production practice event: Room Agent showed "Ready to play" and "1 file on this PC" for a room whose PC
had never connected. "Check for updates" (formerly "Manual sync", kept in D-111 as if it were a real action) ran a
stand-in from before room PCs existed: it stamped a fresh "room PC reported" time and marked the room's files
downloaded, verified and active with no PC involved — so a room with no computer could show talks "Synchronized
onsite". Now `POST /rooms/:id/sync` refuses (409 `room_sync.no_room_pc`) unless that room's PC has reported in the last
5 minutes, and no longer fakes a report; Room Agent greys the button with the reason. Until the room software connects
(G0-1 → M5), no file is shown as on a room PC. The one affected copy in production (the practice event's Ballroom A)
was put back to "waiting to copy". Tests: two in device-keys.test.ts.

## D-119 (2026-09-30): A sign-off stands when the speaker checks in again — Status: ACCEPTED (bug fix)
A speaker who checked out and came back showed "2 Signed off — Waiting / Not yet" on the new check-in, beside "Final
onsite version locked" and the dashboard's "✓ Signed off v2": the strip only read the current visit's receipt. The
check-in detail now also returns `standing_sign_off` (the talk's latest sign-off from any visit, as presentation
detail already did), and the strip shows it until this visit's own sign-off replaces it; a newer approval still
re-opens the step. Test: review-eligibility.test.ts.

## D-120 (2026-09-30): The check-in screen leads with "What to do now" — Status: ACCEPTED (Travis: "looking very complicated")
The check-in screen showed a status chip, the room-PC warning twice, three confirmation boxes, a paragraph of rules,
a metadata line, a lock chip, a receipt table and the buttons — all at equal weight, so a first-time technician
couldn't tell what to do. Now, top to bottom: the speaker's name and one line of context (talk · room · time ·
station); a **What to do now** card with one sentence and the main button for the situation — go through the slides
and confirm vN; already confirmed on an earlier visit (check out, or confirm again for a new receipt); a newer
version came in after sign-off; done (receipt line, Print / Email, Check out); nothing to confirm yet (why, and "Take
the file by USB"); checked out; then **Progress** as one line (✓ Approved · ✓ Signed off v2 · ✓ In the room) with the
status chip and the room-PC warning said once ("tell the room technician — nothing to do at this desk"); the full
three-step strip, check-in time, technician and the lock rule under **Details**; USB intake below as before.
Behaviour unchanged.

## D-121 (2026-09-30): The Speaker Ready Room is grouped by what is happening — Status: ACCEPTED (Travis: "improve this also")
One long "Expected" list mixed speakers at a desk, speakers still to come and speakers who had left, each row carrying
a status chip, a meaning line, the room-PC warning and the three-step line; an empty warnings card and three
repeated "check the speaker out to remove this station" lines followed. Now: a summary line ("3 of 3 desks in use ·
2 to check in · 1 signed off"); **At the desks now** — a card per desk with the speaker and one line of what they are
doing ("Signed off v2 — ready to check out", "File held back — needs a clean copy") and Open; **Still to check in**
in session order, each with one line of what to do when they arrive and Check in (the why-not once above the list);
**Checked out** (only if any) with "Check in again"; **Files with warnings** only when there are some; **Manage
desks** folded away with the removal rule said once. Behaviour unchanged.

## D-122 (2026-09-30): Room sync is grouped by what each room needs — Status: ACCEPTED (Travis: "what about this one?")
Each room repeated itself two or three times ("room PC not connected yet — issue a connection code on Room sync", on
Room sync, then "Issue a connection code and enter it on the room PC"), a never-connected room was tagged "Room PC not
reporting", and a room PC that had merely gone quiet was told to get a new code. Now the summary counts rooms by
group ("0 of 5 rooms ready · 3 not reporting · 2 not set up") and rooms are listed under **Ready**, **Connected —
still getting ready**, **Room PC not reporting** ("check each is switched on and online… only use New code if the PC
was replaced") and **Not set up yet** ("press Connect, then type the code on that PC"), each group's advice said once
and each room in one line ("Last heard from 45 hours ago, when it had 1 of 1 file"; "Code issued — enter it on the
room PC"). The code button is **Connect** for a room never connected and **New code** otherwise; a room never set up
is tagged "Not set up". Behaviour unchanged.

## D-123 (2026-09-30): The review workspace leads with the decision — Status: ACCEPTED (Travis: "improve it")
The Approve / Request revision / Reject buttons sat at the very bottom, below the comment thread (which opened with
notes about v1 on a v4) and an always-open note box, all three buttons at equal weight. Now, straight under the
slides, a **Your decision** box: one sentence ("Checks passed — nothing to fix. If the slides look right, approve v3."
/ "Checks passed with 1 warning — read it, then decide." / "1 problem must be fixed or waived…" / "checks still
running"), any warnings or problems, then **Approve vN** (the main button), **Ask for changes** (was "Request
revision") and Reject; the what-each-does line appears when one is chosen; the report link and the keyboard shortcuts
on one small line. Comments sit below: this version's first, earlier versions folded, the note box closed until **Add
a note** (also on Presentation detail, which shares the panel). Behaviour unchanged.

## D-124 (2026-09-30): Room Agent leads with "Now" — Status: ACCEPTED (Travis: "improve the Room Agent screen too")
The room view spread the room's situation across a header line, a change-alert banner and a column of greyed Launch
buttons each with its own reason. Now: the room's name big, a status tag (Connected / Not reporting / Not set up) and
the clock; a **Now** line with one sentence and one button — not set up ("Connect it on Room sync"), not reporting
("last heard from 46 hours ago — check it's switched on and online"), a new version to switch to ("Switch to vN
before its 10:30 session"), or "Next up: 10:30 … It's ready to play" with ▶ Launch and the honest note that Launch
records the talk; then one row per talk with one plain state ("v2 · ready to play", "No approved file yet", "new
version ready — switch to play it") and only the button that applies (Launch, Switch, or none); **This room PC** as
"1 of 1 talk on this PC" with size and older versions small, and Check for updates only when the PC is connected;
the holding-screen preview. Behaviour unchanged.

## D-125 (2026-09-30): Room PCs are loaded and checked by hand — Status: ACCEPTED (Travis's call)
The platform no longer checks whether room PCs are set up or reporting: DXG staff copy each approved file onto the
room's presentation PC themselves and tick it off. **Domain** (`lifecycles/roomSync.ts`): staff action `mark_loaded`
(assigned / syncing / synced / sync_failed / acknowledged → active; room technician, Speaker Ready Room technician or
above; no reason) and `unmark_loaded` (active → assigned, for a mistaken tick); `deriveRoomReadiness` takes no
heartbeat — a room is Ready when every talk's approved version is loaded (or the talk is cancelled). **API:**
`POST /room-files/{id}/loaded` and `/unloaded` with `{ lock_version }` (409 `room_sync.conflict`; 409 new
`room_sync.not_approved` when a newer version was approved since; audited, workflow transitions like
acknowledge); ticking retires the room's other active copy of the talk (`obsolete`), as acknowledge did. Room sync's
fleet adds per room its talks: approved version, room copy id, lock, state, whether loaded, the older version still
loaded, and the Files screen's download link; command-centre counts, the risk list and Files' "loaded on room PCs"
ignore heartbeats. **Talk status:** the DXG labels stay; "Synchronized onsite" = approved version ticked loaded,
"Approved — delivering" = approved, not loaded yet, "Update pending ack" = a newer approved version not loaded while the
room still has the older one ("load the new one"). **Screens:** Room sync is a loading checklist (per room: Ready /
Not ready, each talk "Loaded ✓" or "Not loaded yet", Download vN, Mark loaded, Undo via ConfirmInline, "v3 approved —
load it (the room has v2)"), replacing D-122's connection groups and the connection-code button; Room Agent's "Now" is
a newer version to load / next up / "N talks aren't loaded yet" / nothing left, rows say "v2 · loaded — ready to play",
Switch became Mark loaded, "1 of 2 talks loaded", no connection tag, sizes or Check for updates (Launch rules
unchanged); the three confirmations' step 3 is "Loaded on the room PC"; R7's amber "not reporting" notes are gone from
every screen (command centre, agenda, speakers, check-in, Speaker Ready Room, presentation detail); Help's Room PCs
guide and glossary rewritten. **Kept for later room software:** heartbeat, device-key, agent-view `agent`/`library`
fields, `/rooms/{id}/sync`, acknowledge and every machine transition, and their tables — none is shown or relied on.
G0-1's Launch/sync automation (Phase C) is deferred; that software may tick "loaded" itself. Tests: domain transition
tests; `tests/invariants/manual-room-loading.test.ts` (loaded → Ready without any room PC; newer approval → Update
pending ack → loaded, old copy replaced; undo; reviewer refused; stale lock 409).

## D-126 (2026-09-30): Communications has no counter tiles — Status: ACCEPTED (Travis's call)
Of the six tiles (Sending, Sent, Delivered, Opened, Link clicked, Bounced), Opened and Link clicked could never move
on production: the SES configuration set publishes send, delivery, bounce, complaint, delay, reject and rendering
events only, and open/click tracking is deliberately off — it would add a tracking image and reroute every link,
including each speaker's personal upload link, through Amazon's tracking domain. The other four repeated the delivery
log. All six are removed; each email's status stays in the delivery log (and bounces on the speaker's row). The API
still returns the counts.

## D-127 (2026-09-30): The holding screen shows the next talk — Status: ACCEPTED (Travis's call)
The holding-screen preview on Room Agent showed the event name only. It now also shows, under a small "NEXT", the
room's next talk the audience is waiting for — its day (when not today), time, title and speaker: the first talk not
yet presented whose start is no more than 15 minutes past. With nothing upcoming it shows the event name alone. This is
the platform's preview; the room software's own holding screen (apps/room-agent) shows event and room only until it
receives the room's schedule (after G0-1).

## D-128 (2026-09-30): Launch is recorded by the person who presses it — Status: ACCEPTED (bug fix)
Launch on Room Agent wrote its launch record only when the room had a registered room PC. Since D-125 rooms are loaded
by hand and have none, so every Launch said "Recorded as presented" and recorded nothing — the talk never showed as
presented and the holding screen's "next" never moved on. Migration 026 lets `launch_logs.agent_id` be empty and adds
`recorded_by` (the staff member), with a check that one of the two is set; Launch now always writes its record.
Test: manual-room-loading.test.ts (launch → shown as presented).

## D-129 (2026-10-01): The import row editor has no Presentation box — Status: ACCEPTED (Travis's call)
The row editor on Schedule import (and inside Create event) showed, under the session's date, start and end, a second
"Presentation" box with the presentation's own Start, End and a derived Duration. Two sets of times in one dialog was
the confusion every earlier layout rule (D-031, D-032, D-040) existed to manage, and for DXG's agendas a presentation
runs with its session. The box is removed; nothing about a presentation's times is edited here. The importer still
reads "Presentation Start / End / Duration" columns when a file carries them (the template keeps them, D-029), stores
them on the slot as before, and the staged row still shows "talk 10:00–10:20" when they differ from the session; the
preview's checks on them are unchanged. Spec: SCREEN_SPECS "Completing an incomplete agenda".

## D-130 (2026-10-01): A presentation named after its session follows a rename — Status: ACCEPTED (Travis's call)
DXG's agendas have one presentation per session and the import (and "Add session", D-064) give it the session's
title; that title is what Files, review, check-in, the Speaker Ready Room and every email call the talk. Correcting a
session's title on the Agenda tab left the presentation on the old one, so the tab showed both and every other screen
the stale one. **Now:** `updateSession` renames each presentation in the session whose title was the session's old
title (`presentations_renamed` in the result and the audit record); a presentation with a title of its own keeps it.
**Agenda tab:** a presentation whose title is its session's is not named again under the session — the row is the
speakers, and the first name links to the talk ("No speaker assigned" links when there is nobody); a presentation with
its own title still shows it, linked, above its speakers. Presentations left behind before this change are repaired by
migration 027, which uses the audit log's `session.updated` history: a presentation still carrying a title its session
was renamed *from* takes the session's current title, unless a later `slot.updated` gave it that title on purpose.

## D-131 (2026-10-01): Agenda tab — one speaker per line — Status: ACCEPTED (Travis: "improvise this section … show the speakers name separately")
Each session card on the event's Agenda tab is a three-column grid: time (start over end, so every title starts on
the same line), what (title, then room · track), actions (state chip, ⋯). Each presentation below it uses the same
columns: its own time if it has one, its title only when it differs from the session's (D-130), then **its speakers as
a list, one per line** — initials, name, organisation (muted, shrinks first), a role tag when not "speaker", and the ×
to remove (quiet until hovered; still only asks, D-113). No speaker shows "No speaker assigned yet" with "+ Add
presenter". The presentation's status chip opens the presentation. Below 640 px the status and menu move under the
speakers so names keep the width. Styles: `.ag-*` in globals.css; works in both themes.

## D-132 (2026-10-01): One presentation per session on the Agenda tab — Status: ACCEPTED (Travis's call)
The import makes exactly one presentation per session, the requirements never ask for more, and D-129/D-130 made a
presentation's title and times follow its session. So the Agenda tab no longer offers **Add presentation** (session
menu) or **Edit presentation** (presentation menu); "Add session" still creates session, presentation and presenter
together, and a presentation's menu keeps **Add presenter**. **Delete presentation** is offered only when a session
has more than one presentation: deleting a session's only one would leave a session nothing can refill, and "Delete
session" removes both. **Kept for later:** the endpoints (`POST /events/{id}/sessions/{id}/presentations`,
`PATCH`/`DELETE /events/{id}/presentations/{id}`), `PresentationForm` in AgendaEditor.tsx, and their invariant tests,
for an event that needs several talks per session.

## D-133 (2026-10-01): Portfolio and Create event get their own sidebar group above the switcher — Status: ACCEPTED (Travis's call; to show DXG)
They head a new staff-only group `EVENTS` drawn above the event switcher (`top: true` in Sidebar.tsx `GROUPS`,
rendered in its own `nav.topnav`, divided from the switcher by a hairline); `CONTROL CENTER` now holds only the event's
screens (Review presentations, Files, Communications, Archive builder). Neither screen needs an event, and the old
place put them among links greyed until one is chosen. Deviation recorded in VISUAL_ACCEPTANCE §5 since DXG approved
the sidebar structure.

## D-134 (2026-10-01): "Agenda" in the sidebar's Control Center — Status: ACCEPTED (Travis's call; to show DXG)
First item of `CONTROL CENTER`, linking to `/events/{id}?tab=agenda` with a two-tone `calendar` glyph in the D-078
recipe. Two fixes made it work: **EventTabs reads its tab from the address** (`useSearchParams`, which Next keeps in
step with the tabs' own `history.replaceState`) instead of state set once at mount — otherwise the sidebar link did
nothing while already on the event page, and choosing Overview after arriving on Agenda kept showing Agenda; and the
sidebar marks a link with a query (`TabLink`) "on" only when path *and* query match, read inside its own Suspense
boundary so no static page needs one. Deviation recorded in VISUAL_ACCEPTANCE §5.

## D-135 (2026-10-01): Add speaker chooses a session — Status: ACCEPTED (Travis's list, item 6)
The Add speaker dialog's required field was "Presentation", a flat list of titles. With one presentation per session
(D-132) and its title following the session (D-130), staff think in sessions, so the field is **Session**: options
grouped by day (`<optgroup>`, as the Agenda tab groups them), each "11:15 AM · CardioNext Trial — Room 212", and the
chosen one restated below ("Wednesday, March 11 · 11:15 AM · Room 212"). Times are on the event's clock (the page now
also reads the event summary for its timezone); canceled sessions are still left out. The value is still the
session's presentation (`slot_id`) and `POST /events/{id}/speakers` is unchanged. Messages say "session".

## D-136 (2026-10-01): Speaker lists count sessions — Status: ACCEPTED (Travis's call)
Follows D-135. The "Presentations" column on the Speakers screen and on the event page's Speakers tab is now
**Sessions**, and the wording tied to it follows: status "No sessions", "Add them to a session first", "Not in a session
yet — add them to one on the event's Agenda tab first", the reminder note, Add speaker's "Choose the session this
speaker presents in", and Remove speaker's "taken off their session(s)". Where "presentation" means the slide files
(archive permission notes, "Files they uploaded stay with the presentations") it is unchanged.

## D-137 (2026-10-01): Co-presenters each have their own presentation and file — Status: ACCEPTED (Travis's call; supersedes D-031's "a second presenter is a second assignment, not a second slot")
**Problem (Travis's list, item 7):** everyone in a session shared one presentation and so one file. Whoever uploaded
last became the next version of everyone's deck, and approving it retired the others'; on MedTech, Rakibul's v3
replaced Kwame Osei's deck. **Now each speaker in a session has a presentation of their own** — a *twin*: same
session, same title (it follows the session, D-130), same times — with its own file, versions, review, sign-off, room
copy and Launch. Nothing downstream changed: those already work per presentation.
**Placement** (`presentationFor` in scheduleImport.ts, used by `syncPresenters`, so import, typed agenda, Add session,
Add speaker and the Agenda's Add speaker all follow it): the chosen presentation if the person is on it or nobody is;
else their own twin; else a twin nobody presents with nothing uploaded; else a new twin. Re-imports therefore change
nothing, and a speaker giving two differently titled talks keeps one presentation for each. Add speaker refuses a
person already on that presentation or its twin. Taking someone off leaves no empty twin behind (deleted when it has
no speaker, no file and the session has other presentations). Re-import matching and twin updates (title, times)
apply to every twin; Room Agent orders twins steadily.
**Existing data — migration 028:** each presentation with two or more current speakers is split. The keeper is
whoever uploaded the newest version (still on it), else the first assigned; they keep the presentation, its file and
its history. Every other speaker gets a new empty twin and must upload their own deck; earlier versions they uploaded
stay in the kept file's history, downloadable from Files. **Deploy: back up first.**
**Screens:** the Agenda's session menu has **Add speaker** (gives them their own presentation; the presentation menu
loses "Add presenter"); each co-presenter is a row with their own status; Add speaker offers each session once;
review confirm and Agenda dialogs name the speaker. **Archive:** zip paths are claimed per package — a co-presenter's
same-named file gets " - Speaker" before the extension, and earlier versions are filed per speaker — so no entry is
lost on extraction. D-132's "one presentation per session" now reads "one presentation per speaker per session".
Tests: `co-presenter-uploads.test.ts` (two presenters, two files, neither replaces the other, cross-upload refused),
D-137 cases in agenda-edit and schedule-import, speakers-add-and-send updated.

## D-138 (2026-10-01): Branded speaker emails, after Preseria's "Customize Email Template" — Status: ACCEPTED (Travis's list, item 8)
Travis pointed at support.preseria.com/getstarted/#customize-email-template. What it has and we lacked, now built:
- **Email banner** per event — branding asset `email_banner` (brandAssets.ts): PNG or JPG only, **exactly 1200 px wide,
  200–600 px high** (read from the image header, never trusted from the name), ≤ 2 MB, virus-scanned like every upload.
  Served to mail clients from a **public** address, `GET /api/v1/email-banner/{eventId}?v={fingerprint}` — the one
  asset served without sign-in (listed in `NON_STAFF_PATHS`), cached immutably because a new banner is a new `v`.
  Preseria's per-session banner override is not built.
- **Branded HTML email** (`packages/email/src/look.ts` `renderEmailHtml`): banner (or the event name), one button —
  "Upload your presentation" with the speaker's own link; "Upload a corrected version" on a changes-needed notice; none
  on a receipt — then the template's message (escaped; web links linked; only http(s) ever linked or loaded), footer
  with the event name. Sent as HTML **and** the plain text, which stays exactly what staff wrote. The API queues each
  speaker email with a `look` (emailLook.ts `lookFor`); the dispatcher renders it. Staff account mail stays plain.
- **Sender name and reply-to** per event (`PUT /events/{id}/email-settings`, stored in `branding.email_settings`):
  the From address stays the platform's verified one, shown with the event's name (`"Name" <address>`, RFC 2047 for
  non-ASCII; no header injection); reply-to overrides `MAIL_REPLY_TO`. Validated (a name, not an address; reply-to by
  `checkAddress`), audited.
- **More merge fields**: speaker's last name, venue, event dates, session date, start time and end time (Preseria's
  macros); "talk_title" is now labelled "Session title" (D-136).
- **Send a test email** (`POST /events/{id}/comms/test`): the email as it stands, to any address, filled in for the
  first speaker, with the banner, button, sender and reply-to; its button and link open the speaker sign-in page — a
  test never carries a personal link. "[Test]" in the subject; audited; refused on practice events (D-116).
- **Save as new template** (`POST /events/{id}/comms/templates`): name required and unique per event; same checks as
  editing (the Upload link must stay).
Screen: Communications gains "How your emails look" (banner, sender name, reply-to) and a preview drawn as the email
is (From, Subject, banner, button, message, footer). Automated sending and email history already existed (automatic
reminders D-096, delivery log). **Deploy:** rebuild api, staff **and dispatcher**; optional `PUBLIC_API_BASE` (defaults
to `PORTAL_BASE`, whose host proxies `/api`). Tests: look.test.ts (6), dispatcher handle.test.ts (+2),
`email-look.test.ts` (9 invariants).

## D-139 (2026-10-01): Email messages are formatted, in Preseria's editor — Status: ACCEPTED (Travis: "email template editing doesn't match with the example")
D-138 kept the message a plain-text box. Preseria's Compose Email is a rich-text editor (Quill, snow theme): font,
size, bold / italic / underline / strike, text and highlight colour, superscript / subscript, numbered and bulleted
lists, alignment, link, image, clear formatting, and a character counter (n / 10000). Ours is now the same editor
(`components/RichEditor.tsx`, quill 2.0.3, BSD-3) with that toolbar and counter. Formats are written as **inline
styles** (Quill's style attributors for font, size, align, colour) because mail clients drop stylesheets; images go
through `POST /events/{id}/email-images` (PNG/JPEG/GIF ≤ 2 MB, ≤ 2400 px wide, virus-scanned) and are placed by a
public address, `GET /api/v1/email-image/{eventId}/{imageId}` (open path like the banner), because almost no mail
client shows pasted-in images. The Insert buttons put the `{{field}}` where the cursor is.
**Server:** whatever the editor sends is cleaned (`packages/email/src/richText.ts`, sanitize-html 2.18, MIT):
allowlisted formatting tags; inline styles limited to the toolbar's (colour, background, font-family, font-size,
text-align, weight, style, decoration, vertical-align); links http/https/mailto, images http/https; scripts, handlers,
data: URIs, forms and iframes dropped; empty lines kept as `<p><br /></p>`; paragraphs get `margin:0`.
`communication_templates.body_html` (**migration 029**) holds it; `body` stays the plain-text twin (`htmlToText`:
bullets, numbering, "label (url)") — the email's text part, the delivery log's and archive's copy, and what the
10,000-character limit and the "keep the Upload link" rule are checked on. A template with no `body_html` is plain
text, as before, and opens in the editor converted line for line. Sending fills `{{field}}`s into the HTML as escaped
text (a name is never markup), the upload link as a link; the dispatcher places it under the banner and button.
Tests: richText.test.ts (7), email-look.test.ts formatted cases (4; 13 total).

## D-140 (2026-10-01): The speaker portal is a presenter dashboard, like Preseria's — Status: ACCEPTED (Travis's list, item 9)
Travis's "client portal" item meant the **speakers'** view (he pointed at support.preseria.com/web/presenters/dashboard
and chose "the speakers" and "see what rooms see"). Each talk card now carries Preseria's session information —
**date and time with the time zone, location (room – event), duration (hidden when zero), files uploaded** — then,
once a version is approved, **what the room will show**: "Version N is ready in <room>" when DXG has ticked it loaded on
the room PC (D-125), otherwise "Version N is approved for <room> — the DXG team will load it". **Your files** lists every
upload, newest first, with version, size, when, a plain status ("Approved — the room will show this", "Waiting for
review", "Changes requested", "Earlier version", "Being checked", "Not accepted — failed the security check") and a
**Download** button for any clean stored file. API: `GET /portal/talks` adds `ends_at`, `room_copy` and per-version
`id`, `review_state`, `downloadable`; only current assignments are listed. New `GET /portal/file-versions/{id}/download`:
the portal runs without row-level security, so ownership is checked in the query (the version's presentation must be
assigned to this speaker, on this event — a co-presenter's file is "not found", D-137); only stored files; audited as
`file.downloaded` with `via: speaker_portal`. Not built from Preseria's page: the customisable welcome message, the
consent message, editable titles, per-presentation file limits and the tutorial. Tests: co-presenter-uploads.test.ts
(+3: talk payload, byte-for-byte download, co-presenter / anonymous refused).

## D-141 (2026-10-04): A speaker's link works through their presentation day — Status: ACCEPTED (Travis's call)
Speakers should be able to come back with their upload link to manage and download their files, including on the
day they present. Links lasted 30 days from sending, so an invitation sent six weeks ahead had died by then. **Every
speaker link** — emailed invitation and reminder, "changes needed" notice, Copy link — now lasts until 30 days from
now or the end of the seventh day after the event ends (event's clock), whichever is later (`SPEAKER_LINK_EXPIRES_SQL`
in portal.ts). **Migration 030** extends links still valid today the same way (expired or withdrawn ones stay dead;
access codes untouched) and adds the new sentence to invitation and reminder templates still word for word the old
default (edited or formatted ones are left alone). **Wording:** the default invitation says "Keep this email. The
same link works right up to and on the day of your presentation: come back any time to see your files, replace one
with a new version, or download what you uploaded."; the reminder says the same in one line; the email's button reads
"Upload and manage your files"; the speaker dashboard repeats it under the speaker's name. Each sign-in still lasts
at most 24 hours (8 idle); the link signs them in again. Tests: email-look.test.ts (+3).

## D-142 (2026-10-04): A slide's embedded video plays beside its still, from the stored file — Status: ACCEPTED
The slide preview is the version's PDF (D-074), and a PDF cannot carry video: a slide with an embedded movie showed its
poster frame or a blank, which read as "the upload lost the video". It had not. `packages/files/media.ts` reads the
`.pptx` package and ties each embedded video or sound to the slide it plays on (presentation order, PowerPoint's double
`video`/`media` relationship folded to one entry). Two routes under a version — `GET …/media` (the list) and
`GET …/media/:name` (the bytes, with 206 byte ranges so the scrubber works) — use the download's own access and
quarantine checks and are not audited (a part of a file already on screen). The viewer shows a native player under the
slide's still with a line saying which is which; a format the browser cannot decode gets a note that it plays in
PowerPoint in the room. No transcoding: MP4/H.264 plays everywhere, which is what the requirements already ask for.
Tests: media.test.ts (3).

## D-143 (2026-10-04): No "External" group in the staff sidebar — Status: ACCEPTED (Travis's call)
The Client portal link sat in its own sidebar group and read as one more staff screen. It is removed; `/client/:id`
is unchanged and reached by its own link, by clients by right and by staff as a preview. A client admin account has
no sidebar entry for it; if one is wanted, show the link to that role only.

## D-144 (2026-10-04): A speaker downloads only their approved presentation — Status: ACCEPTED (Travis's call)
D-140 let a speaker download every upload that passed its checks. Now only the **approved** version can be downloaded:
`portalDownload` refuses any other with 403 `file.not_approved`, and the talk payload's `downloadable` follows the same
rule, so the version a speaker takes away is always the one the room will show. The talk card was reorganised around
it: the approved file is set apart (green card, the only Download button, what the room box used to say folded in); a
newer upload still with the team sits under it; earlier uploads fold away under "Earlier uploads (n)"; the team's
notes sit under the upload they are about (amber "What the DXG team asked you to change" when it is the open request),
so a request dealt with versions ago no longer reads as current; requirements are open while uploading and a click
away otherwise. Wording: the portal intro, the default invitation and the default reminder now say "download your
presentation once it's approved"; **migration 031** rewrites stored invitations/reminders still word for word the 030
default (unformatted only; edited ones untouched; re-running changes nothing). Tests: co-presenter-uploads (refused
before approval with 403; downloadable byte for byte after approval).

## D-145 (2026-10-05): Security hardening from the whole-system review — Status: ACCEPTED (Travis: "fix the security bugs first and deploy")
A five-part review found access-control holes; these are closed, each with a regression test that fails on the old
code (`tests/invariants/security-hardening.test.ts`, `packages/files/src/storage.test.ts`):
- **Paths are case-sensitive** (`app.set("case sensitive routing", true)`). `/api/V1/…` reached handlers with the staff
  gate, event resolver, archived guard and rate limits all skipped — confirmed live on production before the fix.
- **An id is only an id in its dashed form.** Any path segment Postgres reads as a UUID (dashless, braced) but that is not
  canonical is 404; the event resolver used to pass such ids through unresolved and unscoped.
- **No encoded slash, backslash, NUL or `.`/`..` segment** in an API path (400), and `LocalStorage` refuses any upload id
  that is not a UUID — an upload id of `..%2F..` reached `assemble`'s recursive delete.
- **Rate limits** compare the path without case or a trailing slash.
- **Finishing an upload re-checks the talk** (`refuseSlot`, shared with the start): the speaker's own, current
  (`replaced_by IS NULL`) assignment on their event, not final-locked. The talk came from the request body unchecked.
- **Speaker links need SRR technician or above** (as access codes do); **merging needs presentation manager and above,
  into a live speaker on the same event.**
- **PDF previews are queued only for stored (scanned-clean) versions.**
- **Sign-in `next` stays on this site** (`safePath`): `https://…`, `//host`, `/\host` are dropped.
Not changed, by design and noted for a decision: the emailed access code alone works as a portal Bearer credential
(a comment calls it "the same credential, arriving by a different door"), though the sign-in page also asks for the
email. The review's integrity, reliability, agenda and UI findings are tracked separately.

## D-146 (2026-10-08): Speaker accounts and "Manage presentations" — Status: ACCEPTED (Travis, from Ace Johnson's review)
From the client review ("Speaker Experience and Presentation Flow"): speakers get **persistent accounts, not
event-scoped**, and "Review presentations" is renamed **Manage presentations**, from which a speaker uploads, downloads
and updates their presentation; Files, Communications and Archive builder are hidden from a speaker's view.
- **Account**: a `users` row with `account_kind = 'speaker'` (**migration 032**; existing rows are staff). It signs in on
  the staff site with a password — same `/login`, same temporary-password-then-change flow as staff (the password is
  emailed, `queueSpeakerSignInEmail`), **no authenticator asked** (the staff gate's MFA step skips speaker accounts, which
  it then refuses as not staff). It holds no role anywhere; `principalFor` reads none for it.
- **Reach**: the account is joined to `speakers` rows **by email**, on every event of every client (`speakerSessionsFor`;
  practice events left out). Each match is the speaker portal's own `PortalSession`, so every portal rule applies as is:
  own talks only, resumable upload, scan-then-store, approved file the only download (D-144), final-locked and archived
  read-only. Routes under `/api/v1/me/` (non-staff path): presentations, uploads (begin/state/part/complete — an upload
  is tied to the talk it began for, via its idempotency key), download. Staff accounts are refused these; speaker
  accounts are refused every staff route (403, with a message that names Manage presentations).
- **Screen**: `/presentations` in the control centre — every presentation grouped by event, newest event first, the
  portal's presenter card (journey, talk at a glance, approved file set apart, pending upload, earlier uploads, team
  notes) in the control centre's own black-and-white: no new colour tokens, no event accent.
- **Sidebar**: a speaker sees the product's shape with one door open — Manage presentations — the rest greyed "For DXG
  staff"; Files, Communications, Archive builder and ADMIN are not shown. Account badge says "Speaker"; crumbs start at
  their screen; the portfolio sends them to `/presentations`; `landingFor` keeps them there.
- **Staff**: the Speakers screen gains a **Sign-in** column (none / Invited / Active) and **Create sign-in**
  (`POST /events/:id/speakers/:id/account`, SRR technician or above; a second press finds the existing account; a staff
  address is never turned into a speaker's, 409). The emailed access-code portal keeps working unchanged.
- Tests: `tests/invariants/speaker-accounts.test.ts` (10). Seed: `p.raman@example.invalid` has a speaker sign-in.
**Deferred from the same review, in order:** SRR "Local intake" rename + staff/speaker upload from SRR + check-in/out
CSV; Room sync "Download All" + technician room scope + Room Agent removal; the four-role model (Admin, Support Staff,
Technician, Client Admin) and the Speaker Support Staff role; SRR on/off switch and Preview Slides opening PowerPoint
locally.

## D-147 (2026-10-08): Invitations carry the speaker's sign-in; the access-code portal is unlinked — Status: ACCEPTED (Travis: "speaker upload section tahole ar lagteche na")
The speaker's credential is their password (D-146), so every email now points at the staff site's sign-in page and
carries the sign-in itself; no personal portal link is minted any more.
- **One email**: `queueInvitation` calls `ensureSpeakerSignIn` (new in `auth.ts`): makes the speaker's account for the
  address if there is none, or reissues the temporary password of one never used, and the `{{sign_in}}` merge field
  renders the sign-in page, the address and that password (or, for an active account, "your password / Forgotten your
  password?"). `{{upload_link}}` is now the sign-in URL. The `communications` copy stores the body with the password
  replaced; the outbox row is `sensitive` and the dispatcher wipes `body` **and `html_body`** after sending. Practice
  events make no account and show a sample password in the never-sent email. Review-decision emails point at the
  sign-in page too. **Migration 033** rewrites the stored default invitation and reminder still word for word the 031
  default (unformatted; edited ones untouched); `DEFAULT_TEMPLATES` match.
- **Templates** must keep `{{sign_in}}` (or at least `{{upload_link}}`); the Comms editor's Insert menu has "Sign-in"
  → Sign-in details / Sign-in link.
- **Speakers screen**: the Action column keeps **Remove** only (Email link, Copy link and Edit email are gone — the
  address is edited on the Agenda). The **Sign-in** column does the sending: **Send sign-in** (none yet), **Invited +
  Resend sign-in** (reissues a new temporary password while the first is unused), **Active** (nothing to send; the API
  refuses with 409 `comms.already_signed_in`). The "Last email" column follows delivery as before. The once-only rule
  (D-086) is retired: resending is how a lost temporary password is replaced. A bounce still blocks until the address
  is corrected.
- **Speaker portal (`apps/speaker-portal`, :3001)**: unlinked, not deleted. Nothing sends or shows its links; `npm run
  dev` no longer starts it; its API routes (`/portal/*`, `/invite`, access codes) stay so links already in inboxes keep
  working through their expiry. Deletion is a later round, after production has moved over.
- Tests: speakers-add-and-send (stored copy redacted, outbox sensitive, resend then 409 once active), email-look (button
  and formatted link are `/login`; the invitation mints no token), event-owned-data (sign-in is a merge field), the
  comms unit test, speaker-accounts (second press reissues). Suites that send invitations now remove the accounts they
  make on the way.

## D-148 (2026-10-08): The speaker site is its own origin again — Status: ACCEPTED (Travis: "speaker alada port e thakbe sob kichu")
D-146 put the speaker's screen inside the staff app; that showed speakers a greyed staff sidebar and shipped them the
staff bundle. Speakers now live entirely on the **speaker site** (`apps/speaker-portal`, :3001 in development,
speakers.av-rfpilot.com in production), which keeps D-088's rule that no staff code reaches a speaker.
- **Sign-in**: email + password on the speaker site's `/login` (`POST /auth/login`, the same route; the API sets the
  speaker's **own cookie `pmp_speaker`** for a speaker account and answers with `speaker_site`). Cookies are shared
  across ports on localhost, so the cookie name — not the origin — is what keeps a speaker's session from ever being
  read as staff and a staff session as a speaker's: the session middleware reads `pmp_speaker` only under `/api/v1/me/`
  and accepts a speaker principal only there; `/api/v1/auth/session` returns 401 to a speaker cookie. The staff
  sign-in page, handed a speaker's password, says so and links to the speaker site.
- **Speaker site routes**: `GET /me/session`, `POST /me/logout`, `POST /me/password`; a temporary password
  (`must_change_password`) opens only those three (403 `auth.password_change_required` elsewhere), so the site's
  first sign-in goes to Choose your own password, then Manage presentations at `/`. Forgotten password works there
  (the reset link of a speaker account opens on the speaker site). Access codes and `/t/<token>` are retired: such a
  link now explains and points at sign-in; `/portal` redirects to `/`.
- **Look**: the speaker site wears the control centre's chrome (Travis: "sidebar topbar ager site er sathe thakbe"):
  the same stylesheet, sidebar (one door open — Manage presentations — the rest greyed "For DXG staff", to be pruned
  later at Travis's call), account menu (Password, Sign out), top bar (Help, settings with Change password and
  Appearance). Sign-in and password pages render bare. The presenter card keeps the black-and-white of D-146.
- **Staff app**: the speaker mode (sidebar greying, `/presentations`, speaker help, redirects) is removed; "Manage
  presentations" stays as the staff screen's name; Speakers screen unchanged from D-147. Every speaker link in email
  (invitations, reminders, review decisions, the bare sign-in mail, the HTML button) is `PORTAL_BASE/login`.
- Tests: speaker-accounts (speaker cookie, `/me/session`, 401 on `/auth/session` and on `/me` with a staff cookie,
  temporary-password gate), auth-separation, password-reset, speakers-add-and-send, email-look. `npm run dev` starts the
  speaker site again.
- **Sidebar, pruned and made real** (Travis, same day): Create event, Room sync and DEVICE/Room Agent are gone from the
  speaker's sidebar; Portfolio, Agenda and Speaker Ready Room are the speaker's own views, with an event switcher
  (newest event by default): **Portfolio** (`/portfolio`) — their events as cards with uploaded/approved counts;
  **Agenda** (`/events/:id/agenda`, `GET /me/events/:id/agenda`) — the whole programme by day with presenter names
  and the status of their own talks only (nothing of anyone else's files); **Speaker Ready Room** (`/events/:id/srr`,
  `GET /me/events/:id/srr`) — where it is, the desks and whether each is busy, their check-ins and sign-offs (receipt
  address), and their presentations for the event with the same upload card, so a speaker may update from there as
  the client's review asked. `GET /me/events` feeds the switcher. An event they do not speak at is 404.

## D-149 (2026-10-08): Production images are built by CI and pulled from ECR; releases go through `production` — Status: ACCEPTED (Travis: "set up the CI image build"; "the deployment will be from production")
Until now every deploy copied a `git archive` to the server and built the four images there, one at a time, on the
4 GB box — slow, and the source of most deploy incidents (stale files tar never deletes, a build failure hidden by a
pipe, a background build that never ran, 55 GB of build cache).
- **Build**: the CI workflow's new `publish` job runs only on a push to the **`production`** branch and only after
  `checks`, `invariants` and `images` pass; it rebuilds from the `images` job's cache and pushes
  `pmp-{api,dispatcher,staff,portal}:<7-char commit>` (linux/amd64, no provenance) to ECR in 295229565954/us-east-2.
  Tags are immutable; lifecycle keeps 10 releases. `main` and pull requests never publish.
- **Credentials**: GitHub assumes IAM role `pmp-github-image-push` by OIDC — no keys in GitHub. The trust is the
  `production` branch only, in GitHub's immutable-subject form (owner and repository IDs, see PRODUCTION.md §3.6). The
  server pulls with its existing `pmp-server` key, now also allowed ECR login + pull on `repository/pmp-*`; it signs
  in through the `backup` container's aws cli, so no new software or second copy of the key on the host.
- **Deploy**: `deploy/server/deploy.sh <commit>` — pull all four first, backup, `PMP_TAG` in `.env`, migrate,
  `up -d --no-build`, image/health checks, prune. Rollback = the same with the previous commit. Compose names the
  images `${PMP_IMAGE_PREFIX}pmp-x:${PMP_TAG}`; with both unset they are the old local `pmp-x:latest`, which keeps
  building on the server as the fallback. The `backup` image is still built on the server.
- Releasing = pull request `main` → `production`, merge, wait for the green `production` run, `./deploy.sh <commit>`.
- First release this way: `2fb67b5` (D-146..D-148 + this), 2026-10-08.
- Open: ECR's scan finds 7–8 critical / ~40 high CVEs in every image, all in the `node:24.4.1-bookworm-slim` base
  (gnutls, perl, libtiff) — the same base the server-built images had. Fix = newer base tag + `apt-get upgrade`.

## D-150 (2026-10-11): Review decisions reach the speaker inside the site; one toast everywhere — Status: ACCEPTED (Travis)
- **Speaker notifications** (`speaker_notifications`, **migration 034**): a revision request or rejection
  (`noticeToSpeakers`) and an approval (`review.ts`) write one row per current speaker on the talk, in the deciding
  transaction. The speaker site's top bar has a **bell** with the unread count; opening it lists them (kind, title,
  the reviewer's message, event, time) and marks what is shown read; refreshed on every page change and each minute.
  Routes: `GET /me/notifications`, `POST /me/notifications/read` (`ids` or `all`); only the account's own rows.
  The email still goes as well — a speaker who is not signed in still hears — and can be turned off later if Travis
  wants it that way.
- **One toast** (`components/Toast.tsx` in both apps): every screen that drew its own `.toast` renders the shared one —
  a close button, and it closes itself after six seconds. `.toast` is clickable only while shown.
- Tests: speaker-accounts (revision request → unread notice with the message; read-all; staff cookie refused).

## D-151 (2026-10-11): Three kinds of DXG account — Status: ACCEPTED (Travis, from the client's review)
Accounts are **DXG Admin**, **DXG Support staff** or **DXG Technician staff** (`users.staff_kind`, **migration 035**;
`is_root_admin` still marks an admin; existing staff became support staff). "DXG administrator" reads "DXG Admin"
everywhere. Access is drawn by screen, as the client drew it:
- **Support staff**: everything on the events they are placed on **except** the Speaker Ready Room and Manage
  presentations. **Technician staff**: those two screens only (plus the way to them — the portfolio, the event's
  summary, the files a review shows). **Admin**: everything. Enforced in the API by path (`kindRefusal`, 403
  `auth.kind_forbidden`) after the staff gate, and mirrored by the sidebar; the command centre sends a technician on to
  the Speaker Ready Room and shows support staff no review link.
- **Placement, not roles**: Event assignments puts a person on an event (`POST /admin/users/:id/events`), and the roles
  that placement grants follow the kind — support → project manager + presentation manager; technician → SRR
  technician + room technician + reviewer (`ROLES_OF_KIND`). Changing an account's level keeps its events and swaps
  those roles. The per-role route stays for the rare hand grant; the screen no longer ticks roles.
- Seed: m.vega support; c.delgado and t.okafor technicians. Tests: admin (kind refusals; placement and level change
  swap roles), event-configuration (a technician's refusal is by kind).
- **Addendum, same day (bugs found while re-testing):** (1) a technician's review workspace failed on the slide
  preview request (a POST) — now allowed; (2) support staff hit "no event" from every talk link (Files, agenda, risk
  list) — they may now *read* a talk's detail, findings and comments (`SUPPORT_READS`), while rollback, waiving,
  sending to the speaker and the review workspace stay refused and the screens hide those actions; a kind refusal
  lands on `/no-access?for=kind`, which says what the level allows; (3) a client's account showed as "DXG Support
  staff" — **Client admin** is a fourth kind (`staff_kind = 'client'`, **migration 036** reclassifies accounts whose
  every role is a client role), offered on Staff accounts; placing one on an event grants `client_event_admin`.
- **Addendum (Travis, same day):** the fourth level is offered after all, named **Client access** (the review's "Client
  Admin"): the client's own people, placed on their events, with the live read-only client portal and the archive.

## D-152 (2026-10-11): Images on Node 24.21.0 / Debian 13 with security updates applied at build — Status: ACCEPTED (Rakibul: "fix the base image vulnerabilities")
ECR's scan of the first CI-built images (D-149) found 7–8 critical and ~40 high CVEs in every image, all in the
`node:24.4.1-bookworm-slim` base (gnutls, perl, libtiff) — pinned in mid-2025 and never updated since.
- **Base**: `node:24.21.0-trixie-slim` (Debian 13). Compared with the same Node on Debian 12, both fully upgraded
  (trivy, OS packages, api image): Debian 12 left 4 critical / 96 high, Debian 13 **1 critical / 78 high**; in
  both, **none left has a fix available**. The remaining critical (libxml2 CVE-2026-6653) has no Debian fix yet.
- **`runtime` stage**: every shipped image (api, dispatcher, staff, portal) now starts `FROM runtime`, which runs
  `apt-get upgrade`. CI passes `SECURITY_REFRESH=<ISO week>`, so that layer is rebuilt once a week instead of
  coming from the build cache forever; within a week it stays cached. Verified: same week → `CACHED`, new week → re-run.
- **LibreOffice** goes from 7.4 to 25.2 with the base. The five practice/fixture decks convert on both with the same
  page counts (and ~3× faster on 25.2); rendered slides are visually identical.
- **Node**: CI (`checks`, `invariants`) and `.nvmrc` move to 24.21.0 so tests run on what production runs. Local
  development needs `nvm install 24.21.0` (24.4.1 still works for dev). `.claude/launch.json` and the Windows Room
  Agent runbook (G0-1) still say 24.4.1 — not production paths, left alone.
- **To keep it this way**: bump `NODE_IMAGE` when Node 24 or Debian publish security releases; check ECR's scan
  (`aws ecr describe-image-scan-findings`) after each `production` build.


## D-153 (2026-10-11): Local intake, staff upload from the Speaker Ready Room, check-in report — Status: ACCEPTED (Travis, from the client's review, items A1–A3)
- **Local intake**: "USB intake" is renamed **Local intake** everywhere people read it (check-in, SRR dashboard,
  Presentation detail, Files source, Help, status vocabulary). It takes a file from a USB drive **or** one saved on the
  desk's computer — the browser's file picker reaches both, so nothing else changed in how the file arrives. Stored
  names keep their first spelling (`file_versions.source = 'srr_usb'`, `usb_ingestions`, `POST
  /srr/checkins/:id/usb-ingestions`, audit `srr.usb_ingested`); no migration. The three steps (virus check →
  comparison → outcome) are one component, `LocalIntake`, used on a check-in and from the dashboard.
- **Staff upload from the SRR**: each speaker on the Speaker Ready Room dashboard (still to check in, checked out) has
  **Upload**, which opens local intake for that talk without a check-in: `POST /events/:eventId/srr/slots/:slotId/intake`
  (file sent through `/srr/uploads` as before). Same path as every intake — scan, store, inspect, back to review; the
  room keeps the approved copy until the new one is approved. Source `srr_manual`, audit `srr.local_intake` with the
  reason (required, 422). The talk must belong to the event (404). Who may: whoever may open the SRR (account level +
  place on the event, D-151) — the same as intake on a check-in, so support staff are refused by kind. A speaker on a
  desk keeps using the check-in's own Local intake.
- **Check-in / checkout report**: **Download check-in report (CSV)** on the SRR dashboard,
  `GET /events/:eventId/srr/report.csv`: one row per check-in, in order — Presenter, Email, Talk, Room, Desk, Check-in,
  Checkout ("Still checked in" while at a desk), Minutes at desk, Checked in by, Signed-off version. Times on the
  event's clock (`YYYY-MM-DD HH:MM`, the zone named in the heading); a UTF-8 byte-order mark so Excel opens accents
  correctly. CSV rather than .xlsx: it opens in Excel as is and needs no new dependency.
- Tests: `tests/invariants/srr-local-intake.test.ts` (upload + update without a check-in, versions and source, audit
  with reason, reason required, talk of another event 404, support staff refused, CSV shape and times, technician
  may download).

## D-154 (2026-10-11): Technicians work their assigned rooms; Download all; upload a new version onsite — Status: ACCEPTED (Travis, from the client's review, items B6–B8)
- **Room assignments** (`room_assignments`, **migration 037**: user, room, event, client, who assigned; RLS like
  every event table): on **Room sync**, admins and support staff press **Assign technicians** on a room and tick the
  DXG Technician staff placed on the event (`GET /events/:id/sync/technicians`,
  `PUT /events/:id/sync/rooms/:roomId/technicians` with the full list; anyone else is 422 `room.not_a_technician`).
  Each room card names its technicians.
- **Technicians and Room sync**: the client's review gave technicians "Speaker Ready Room and Room Sync"; D-151 had
  only the SRR and Manage presentations. Room sync is now theirs too (sidebar and API kind gate), for **their own
  rooms only**: the fleet lists only rooms assigned to them (none → "No rooms are assigned to you…"), Mark loaded /
  Undo on another room is 403 `room.not_assigned`, and giving out rooms is refused by kind. Manage presentations
  stays theirs as in D-151.
- **Download all**: `GET /events/:id/sync/approved.zip[?room=<id>]` — every talk's approved, stored version in the
  room (cancelled sessions left out), or in every room on the caller's page (a technician: their rooms), one zip,
  one folder per room when there are several, each file named `MM-DD HHMM <talk> (vN).pptx` on the event's clock so
  they sort in running order. Each file is logged as a download. Capped at 1 GB (422 `room.zip_too_large`: download
  room by room); a room with nothing approved is 422 `room.nothing_approved`. Buttons: **Download all (n)** on each
  room and **Download all approved [in my rooms] (n)** at the top; fetched, so an error shows on the page.
- **Upload a new version onsite**: **Upload a new version** on Manage presentations (choose the talk, then Local
  intake) and **Upload new version** beside each talk on Room sync — both use D-153's
  `POST /events/:id/srr/slots/:slotId/intake` (scan → store → inspect → back to review; the room keeps the approved
  copy until the new one is approved and ticked).
- Seed: C. Delgado works Ballroom A and Room 212, T. Okafor Room 210. (C. Delgado's seeded role is still content
  reviewer only, so they can see and download but not tick; a technician placed through Event assignments gets the
  room-technician role and can.)
- Tests: `tests/invariants/room-sync-technicians.test.ts` (8): technicians offered and others refused, own rooms only,
  no giving out rooms, no ticking another room, zip by room and for all one's rooms, another room's zip refused,
  nothing-approved, upload open to technicians; admin and cross-event suites updated.

## D-155 (2026-10-11): The Room Agent is removed — Status: ACCEPTED (Travis, from the client's review, item B9: "Room Sync covers the full technician workflow")
- Gone: the `apps/room-agent` workspace (Electron, its harness, autostart script and tests — Electron's 62 packages
  leave the lock file), the control centre's Room Agent screens (`/events/:id/agent`, `/events/:id/agent/:roomId`),
  the API's agent and room-PC routes (`POST /agent/heartbeat`, `POST /rooms/:id/device-key`,
  `GET /rooms/:id/agent-view`, `POST /rooms/:id/sync`, `POST /room-files/:id/acknowledge`, `POST /rooms/:id/launch`;
  `/api/v1/agent/` is no longer an open path), `services/agent.ts` and `services/deviceKeys.ts`, the
  `db:heartbeat` script, the seed's agent rows, the fleet's heartbeat / agent version / device-key fields, the
  "Room view →" link, its CSS, the CI type-check of the app and the Dockerfile's Electron setting. OpenAPI lists Room
  sync's real routes instead.
- Kept: **Mark loaded / Undo** (D-125) moved to `services/roomSync.ts` unchanged. The room-copy lifecycle in
  `packages/domain` keeps its acknowledge / launch states (pure code, still the rules a room copy follows).
  The tables (`room_agents`, `sync_manifests`, `launch_logs`) stay as history — nothing is dropped.
- Superseded: D-077 (device keys), D-118, D-124 and D-128 (room view, Launch) and screen 15 of the client baseline.
  The SRS's FR-AGT requirements and the Phase-0 PowerPoint PoC no longer apply; older planning documents (SRS, SPEC,
  BUILD_SPEC, SCREEN_SPECS, PLAN, PHASE0_GATE, G0-1) are left as the record of what was planned.
- Tests: `device-keys` suite removed with its routes; cross-event (the room check is now Room sync's), event-owned-data
  and manual-room-loading (no room view or Launch) updated.

## D-156 (2026-10-12): Speaker Support Staff — Status: SUPERSEDED by D-159 (Travis, from the client's review, item C10)
The review: "Speaker Support Staff role added for admin assistants submitting on behalf of a presenter — junior role
scoped to content submission under the main speaker's account."
- **Model** (**migration 038**): `users.assists_user_id`. A support staff member is a **speaker account** (so every
  speaker rule — own cookie, no staff route, no second factor, temporary password first — applies unchanged) that
  assists another speaker account. Its principal carries `assisting: {user_id, name, email}`.
- **Reach**: the assisted speaker's presentations, matched by *their* email as the speaker's own are (D-146) — never
  the assistant's own address. Open to them: `/me/session`, `/me/password`, `/me/presentations`, the upload routes
  and downloads. Refused (403 `auth.support_staff_forbidden`): events, agenda, Speaker Ready Room, notifications and
  support staff. An upload they make is the speaker's version (`uploaded_by_speaker`), with `uploaded_by_user` the
  assistant — who actually sent it.
- **Who adds them**: the speaker, on the speaker site's new **Support staff** page (`GET/POST /me/support-staff`,
  `DELETE /me/support-staff/:userId`): name + email, a temporary password emailed (sensitive outbox row, "Your
  DXG·PM sign-in to submit <speaker>'s presentations"), up to 5. Refused: an address that is already any account,
  a speaker's own address on any event, the speaker's own (`support.*`). Removing deactivates the sign-in and ends
  its sessions. Audited against the assistant's account.
- **Their screen**: one sidebar door (Manage presentations), "Support staff for <speaker>" in place of the event
  switcher, no bell, a line above the page saying uploads are submitted as the speaker's, the account badge "Support
  staff"; any other page sends them back to Manage presentations. Speaker Help has a guide.
- An address that is a support staff sign-in is never turned into a speaker's own (`ensureSpeakerSignIn` outcome
  `assistant`; Create sign-in refuses it).
- Tests: `tests/invariants/speaker-support-staff.test.ts` (6).

## D-157 (2026-10-12): The Speaker Ready Room opens on the event day — Status: ACCEPTED (Travis, from the client's review, item A4)
The review: "Speaker Ready Room activates on event day (admin-controlled on/off switch)".
- `events.srr_open` (**migration 039**): events that already existed stay **open** (nothing in use changes); new
  events start **closed**; practice events and the seed's demo are open.
- **Switch**: `PUT /events/:id/srr-open {open}` — DXG Admins and support staff (presentation manager or above on the
  event); technicians work the room but don't open it. Outside the `/srr` path because support staff, who never open
  the room itself (D-151), run the event. Shown as a chip + **Open the Speaker Ready Room** / **Close it** (asks
  first) on the command centre and on the Speaker Ready Room page; audited `srr.opened` / `srr.closed`.
- **Closed**: check-in, local intake on a check-in and sign-off are refused (409 `srr.closed_conflict`) and their
  buttons are off with the reason; setting up desks, checking a speaker out, the check-in report and uploading from
  the room (Upload / Manage presentations / Room sync, D-153/D-154) still work. The speaker's Speaker Ready Room says
  it opens on the event day.
- Tests: `tests/invariants/srr-open.test.ts` (3); the suites that check speakers in on their own new events open the
  room first.
- **Addendum (Travis, same day): DXG adds them, the speaker only sees them** ("DXG-কে দিয়ে করাও, স্পিকারের পেজ শুধু
  দেখার জন্য"). Support staff are added and removed by DXG Admins and support staff (presentation manager or above)
  from the **Speakers** screen — a **Support staff (n)** button on each speaker opens the list and an add form:
  `GET/POST /events/:id/speakers/:speakerId/support-staff`, `DELETE …/support-staff/:userId`. The speaker's sign-in is
  made then if they have none (no email; their invitation issues the password, D-147). On staff screens it is called
  **Speaker support staff**, never "Support staff", which is a DXG access level (D-151). The speaker site's Support
  staff page lists them read-only ("ask the DXG team"); `POST/DELETE /me/support-staff` are gone. Audited on the event.
  The sign-in email now says the DXG team set it up. Tests updated (7).

## D-158 (2026-10-12): Preview Slides opens the deck in the desk computer's own app — Status: ACCEPTED (Travis, from the client's review, item A5)
The review: "Preview Slides should trigger the deck to open in PowerPoint locally (not in-browser preview) — in-browser
preview won't show transitions, animations, or video." Options weighed with Travis: PowerPoint for the Web (needs the
client's files sent to Microsoft and a Microsoft 365 tenant — left for DXG to decide), a desk app (another Room Agent),
our own player (can't match PowerPoint). Chosen: open natively, the browser telling the desktop apart.
- **Open in PowerPoint** on the check-in (beside Confirm, with **Quick look** = the browser's slide images) and on
  Presentation detail. Windows and Mac: the button asks for an **open link**
  (`POST /file-versions/:id/open-link`, staff; technicians allowed) and hands it to PowerPoint as
  `ms-powerpoint:ofv|u|<origin>/api/v1/open/<token>/<speaker - talk - vN>.pptx`; if the page doesn't lose focus to
  PowerPoint (or its "Open PowerPoint?" prompt) within 2.5 s, the file downloads instead (Keynote / default app).
  Linux and anything else: the file downloads ("Open on this computer"). The button's tooltip says which; only
  PowerPoint shows exactly what the room will.
- **Open links** (`open_links`, **migration 040**): random token, only its hash stored, one stored version, **5
  minutes**, several fetches allowed (PowerPoint asks more than once, each counted), no sign-in
  (`/api/v1/open/` is an open path), served `inline` with the right content type; expired or unknown → 404. Issuing
  is audited (`file.open_link_issued`). Old links are cleared as new ones are made. No new secret or setting.
- Tests: `tests/invariants/open-in-powerpoint.test.ts` (3).
- **Addendum (Travis, 2026-10-12, on production):** on a Mac without PowerPoint, Chrome offered "Open LibreOffice?" —
  LibreOffice registers the `ms-powerpoint:` scheme too — and Keynote, which takes no such link, was unreachable; the
  prompt counted as handed over, so nothing downloaded. **Download** now sits beside Open in PowerPoint on every desktop
  (the computer's default app — Keynote here — opens the file); after a hand-over the page says "Wrong app, or nothing
  opened? Press Download". Linux shows Download alone.
- **Addendum 2 (Travis, same day): just the download.** "Open in PowerPoint" now downloads the version (the ordinary
  signed-in download) and the computer opens it in its own app — PowerPoint, Keynote or the default; no
  `ms-powerpoint:` hand-over, no separate Download button, no notes. The open-link routes and `services/openLinks.ts`
  are removed; the `open_links` table (migration 040) stays, unused.
- **Addendum (Travis, 2026-10-12): support staff get the event switcher too.** An assistant's sidebar shows "Support
  staff for <speaker>" and the speaker's events in the same select; Manage presentations shows the chosen event only
  (`/events/:id/presentations`), and the site opens on the newest. `GET /me/events` is open to them; the agenda,
  Speaker Ready Room, bell and support-staff list stay the speaker's. One assistant still assists one speaker — a PA
  for several speakers needs an address per speaker (a many-speaker assistant would be a model change, not made).

## D-159 (2026-10-12): Speaker Support Staff is retired; DXG Technician staff submit for speakers — Status: ACCEPTED (Travis)
Travis: "Support staff jeta speaker er jonno add kori seta emon hobe na" — submitting for a speaker is not one
assistant per speaker; it is the DXG Technician staff assigned to the event, for every speaker on it. Supersedes D-156.
- **Gone**: the Speakers screen's **Support staff** button and dialog, the speaker site's **Support staff** page and
  its Help guide, `GET/POST/DELETE /events/:id/speakers/:id/support-staff`, `GET /me/support-staff`, the speakers
  list's `support_staff` count, the principal's `assisting`, and `services/speakerSupport.ts`. Speaker routes serve
  only the signed-in speaker's own work again.
- **Existing assistants** (**migration 041**): every account with `users.assists_user_id` is deactivated and its
  sessions end. The column stays, so versions they uploaded still name who sent them (`uploaded_by_user`); sign-in
  refuses any account that has it, active or not. An address of a former assistant that turns out to be a speaker's
  own still becomes that speaker's sign-in (D-156's rule kept, `assists_user_id` cleared).
- **Who submits instead**: DXG Technician staff, placed on the event on **Event assignments** (D-151), use **Upload a
  new version** on Manage presentations (D-154) for any presentation on that event — the same local intake (scan →
  store → inspect → review), source `srr_manual`, a reason required, `uploaded_by_user` the technician. Nothing new
  was needed: the event placement is the scope, and an event they are not on is refused (403). DXG Admins can too.
- Tests: `tests/invariants/technician-submits-for-speakers.test.ts` (5) replaces `speaker-support-staff.test.ts`.

## D-160 (2026-10-12): Technicians work every room of their events; Assign technicians is removed — Status: ACCEPTED (Travis)
Travis: "assign technician eita bad deo, ami to event assignment theke to assign korei dichi, room sync er data auto
baki gulo moto dekha jabe." Event assignments is the one place a technician is given work, as for every other
screen (and for speakers, D-159). Changes D-154's room-by-room rule (the client's note read "technicians see their
assigned rooms"; Travis's call is that the event is the assignment).
- **Room sync**: a DXG Technician staff member on the event sees every room, ticks Mark loaded / Undo in any of them
  and downloads any room, or all of them, as one zip ("Download all approved", no "in my rooms"). An event they are
  not on is refused as before (`auth.not_on_this_event`, the room-file resolver for ticks).
- **Gone**: the **Assign technicians** button and menu, the "Technicians: … / No technician assigned" line on each
  room, `GET /events/:id/sync/technicians`, `PUT /events/:id/sync/rooms/:roomId/technicians`, `room.not_assigned`,
  `room.not_a_technician`, the fleet's `technicians` field, and the seed's room assignments. The
  `room_assignments` table (migration 037) stays as history; nothing reads or writes it.
- Tests: `room-sync-technicians.test.ts` rewritten — technicians see the same rooms as an admin, the assignment
  routes are 404, a technician ticks (and un-ticks) a room that used to be someone else's, an event they are not on
  stays 403; Download all unchanged.

## D-161 (2026-10-13): Add speaker needs a name and an email — Status: ACCEPTED (Travis)
Travis, on production: "email dei nai kinto add korlo kno? name email required." A speaker added on the Speakers
screen had no email — the address had gone into Organization — so no sign-in could be sent.
- **Add speaker** (`POST /events/:id/speakers`, the Speakers screen's dialog): the email is required (422
  `agenda.incomplete`, "A speaker needs an email address — their sign-in is sent there."), and an Organization that
  is an email address is refused ("The organization looks like an email address. Put the address under Email.").
  The dialog checks both before sending and marks Email required.
- **Unchanged**: the agenda's add-presenter and the spreadsheet import may still name a presenter without an email
  (a programme is often known before its addresses); Send sign-in keeps refusing those until an address is added.
- Existing speakers without an email stay as they are: correct one with Remove and Add speaker again.
- Tests: `speakers-add-and-send` — no email, an address under Organization (both empty-email and with an email)
  refused and nothing created; its fixtures now pass an email, and the "no email" send-link case names its presenter
  on the agenda.

## D-162 (2026-10-13): Only DXG Technician staff take in a file for a speaker — Status: ACCEPTED (Travis)
Travis: "tahole eita dxg admin kno upload korte parteche eita dxg technician korte parbe" — and, asked where:
technicians and speakers upload, DXG Admins do not, everywhere, including a check-in's Local intake. Differs from the
client note ("DXG Admin: full access", "speakers and DXG staff can upload … from the Speaker Ready Room").
- **Server** (`technicianOnly` in `index.ts`, 403 `auth.technician_only`): `POST /srr/uploads`,
  `PUT /srr/uploads/:id/parts/:n`, `POST /events/:id/srr/slots/:slotId/intake` and
  `POST /srr/checkins/:id/usb-ingestions` — the one path every staff-side upload takes. DXG Admins and support staff
  are refused; support staff were already refused the Speaker Ready Room and Manage presentations by kind.
- **Screens**: Manage presentations' **Upload a new version**, Room sync's **Upload new version**, the Speaker Ready
  Room's **Upload** and a check-in's **Local intake** show only for DXG Technician staff.
- **Unchanged**: speakers upload their own on the speaker site (`/me/uploads`); admins still review, approve, roll
  back, download and tick Mark loaded.
- Tests: `srr-local-intake` adds "a DXG Admin is refused" across all four routes; suites that take a file in on a
  probe event now place the seeded technician on it (`tests/helpers/technician.ts`) and upload as them.

## D-163 (2026-10-13): Technicians approve; support staff and admins send back; Room sync is not the technicians' — Status: ACCEPTED (Travis)
Travis: "as a DXG technician staff he can only approve presentation see and … upload new version. DXG technician
staff cannot ask for changes and reject — this can staff and admin DXG", "remove room sync in DXG technician staff",
and "already presentation approve gulo technician dekhtay parbe".
- **Technicians** on Manage presentations: see the queue, approve (and waive a finding, which goes with approving),
  upload a new version (D-162). **Ask for changes**, **Reject** and the inspection page's "Ask the speaker to fix
  this" are hidden, and the API refuses them (`:transition` with `request_changes` / `reject`, and
  `request-revision`: 403 `auth.kind_forbidden`). Roll back stays an admin's (hidden for technicians too).
- **Approved list**: Manage presentations ends with **Approved · n** — every talk's newest approved version in running
  order, with room, version, file name and Download (`GET /events/:id/approved`, open to technicians).
- **Support staff** now open Manage presentations: the queue, approve, ask for changes, reject, comments, and "Ask
  the speaker to fix this" — not upload (D-162), not waive or roll back. The Speaker Ready Room stays closed to them.
- **Room sync**: gone from the technician's sidebar and refused by the API (fleet, zip, Mark loaded). DXG Admins and
  support staff run it (D-160 still holds for them: every room of the event).
- Tests: admin (support reviews, technician send-back refused, Room sync refused), room-sync-technicians rewritten
  for support staff, technician-submits (a technician approves; the approved file is listed; send-back refused; an
  admin asks), speaker-accounts' revision request now made by support staff.

## D-164 (2026-10-13): Support staff run the Speaker Ready Room too — Status: ACCEPTED (Travis)
Travis: "DXG support staff o Speaker ready room dekhtay parbe ar all operation o ja ja ache se korte parbe"; asked
about uploading there: "upload shudhu technician".
- Support staff open the Speaker Ready Room and do everything on it — the event-day switch, desks, check-in, the
  check-in page (Open in PowerPoint, Quick look, Confirm as final, receipt), check-out and the CSV report — except
  **Upload** and a check-in's **Local intake**, which stay the technicians' (D-162; `technicianOnly` refuses them,
  403 `auth.technician_only`, and the buttons are hidden).
- With D-163 support staff now open every screen of their events; the kind gate refuses them only waiving a finding
  and rolling back a version.
- The role wording follows: Staff accounts, the access-level list (`STAFF_KINDS` vocabulary) and the no-access page.
- Tests: `srr-open` adds support staff switching, setting up a desk, checking in and out and downloading the report on
  a probe event, refused Local intake; `srr-local-intake` and `admin` now expect the room open to them and uploads
  refused.

## D-165 (2026-10-13): Technicians see approved presentations and take files in; they don't review — Status: ACCEPTED (Travis)
Corrects D-163, which read "he can only approve presentation see" as "can approve". Travis, on the technician's
Manage presentations: "waiting for review kno dekhay, approve v1 kno? ekhane to already approve gulo e dekhabe".
- **Technician's Manage presentations**: **Upload a new version** and the **Approved** list (Download) — no queue, no
  review workspace. The API refuses them the queue, every review transition (claim, approve, ask for changes,
  reject), `request-revision`, waiving, roll back and writing comments (403 `auth.kind_forbidden`); they still read a
  talk, its findings and comments.
- **Reviewing** (approve, ask for changes, reject) is DXG Support staff's and DXG Admins'. Waiving a finding and
  rolling back stay DXG Admins'.
- Unchanged from D-162–D-164: technicians take files in; Room sync is not theirs; support staff run the Speaker
  Ready Room except taking files in.
- Tests: `technician-submits` (no queue, every decision refused; an admin approves and the technician sees and
  downloads it), `admin` (technician queue and approve refused), `speaker-accounts` reads the queue as support staff.

## D-166 (2026-10-13): Approve asks first on the button too; Reject's red is darker — Status: ACCEPTED (Travis)
Travis, reviewing on a practice event: the Approve button acted at once while only the A shortcut asked, and the
Reject button's red text looked faded.
- **Manage presentations → Your decision**: clicking **Approve vN** now opens the same inline confirmation as the
  A shortcut ("Approve vN of “title” by speaker?"); nothing is approved until **Approve** is pressed there.
  Opening Ask for changes or Reject (button or R) closes that confirmation, and Approve closes their message form,
  so only one decision is open at a time.
- **Danger buttons**: `.btn.danger` text uses a new `--destructive-text` token, #b91c1c in light (6.5:1 on white;
  #ef4444 was 3.8:1, below the 4.5:1 text minimum). Dark theme keeps #ef4444. Same change in both apps'
  `globals.css`, which share these blocks.
- Checked by hand on a practice event: Ask for changes (v1 → changes_requested), Reject (v2 → rejected), Approve
  (v1 → approved); practice emails held with status `practice`.

## D-167 (2026-10-13): Open the deck in each desktop's own app, with Download beside it — Status: ACCEPTED (Travis)
Travis: "open in powerpoint ekhane click korbe auto niye ekbare mac er jonno keynote ar windows er joono powerpoint ba
default … pashe ekta download button thakbe. amra ekbar korchilam o abar koro." Reverses D-158's second addendum
(download only).
- **Windows: "Open in PowerPoint"** asks for a five-minute open link and hands it over as
  `ms-powerpoint:ofv|u|<origin>/api/v1/open/<token>/<speaker - talk - vN>.pptx`; the browser asks "Open PowerPoint?";
  if nothing takes it within 2.5 s the file downloads. After a hand-over: "Opened in PowerPoint. Nothing opened? Press
  Download."
- **Mac: "Open in Keynote"** downloads the version and the Mac's default app (Keynote) opens it. No website can hand
  Keynote a file — it takes no link — and the PowerPoint link is not offered on a Mac: tried on a desk Mac without
  PowerPoint (2026-10-13), LibreOffice answered it and opened its start screen with no file. Chrome's "Always open
  files of this type", ticked once, makes the download open by itself; the button's tooltip and the note after it say so.
- **Linux: "Open in LibreOffice"**, the same as a Mac (download; LibreOffice Impress opens it).
- **Download** beside it on every desktop (Travis asked for it, though on a Mac or Linux it does what Open does).
  Phones and tablets show Download alone — checked before the desktop, since a phone's platform field can read like
  a Mac's (found with a phone emulation).
- Restored from D-158's first addendum: `services/openLinks.ts`, `POST /file-versions/:id/open-link` (staff;
  technicians allowed), `GET /api/v1/open/:token/:filename` (no sign-in, an open path), the `open_links` table
  (migration 040, kept since).
- Tests: `open-in-powerpoint.test.ts` back (the link serves the file without a sign-in, more than once, audited;
  expired or made-up links 404; no link without a sign-in) plus technicians and support staff get a link. The link
  fetched through the staff site's own address (as the browser builds it) returns the deck. Desktop detection checked
  against Windows (Chrome, Edge, Firefox), Mac (Chrome, Safari), Ubuntu, Android, iPhone and iPad user agents.
  **Not tested:** PowerPoint on Windows taking the link (no Windows machine here) — check it on a Windows desk.

## D-168 (2026-10-13): DXG·PM Opener for Mac — Open in Keynote opens the deck directly — Status: ACCEPTED (Travis)
Travis, after D-167: Windows shows the browser's "Open …?" prompt, a Mac only downloads; is LibreOffice an option?
Tried on this Mac: LibreOffice 26.2 registers `ms-powerpoint:`, `vnd.libreoffice.command:` and
`vnd.sun.star.webdav:`, launches for each — and sends **no request** for the file (a logging server saw none); given
the same address on its command line it fetches and opens the deck. Keynote takes no link at all. So a browser cannot
open a deck in Keynote or LibreOffice on a Mac; Travis chose a small helper app: "eita koro".
- **DXG·PM Opener** (`tools/mac-opener`): an AppleScript applet registering `dxgpm-open:`. `open.sh` accepts only
  DXG·PM open links (`https://pmp.av-rfpilot.com/api/v1/open/…`; `localhost` / `127.0.0.1` for development) and only
  presentation files (.pptx .ppt .ppsx .pps .potx .key .pdf), strips folders and leading dots from the name, fetches
  to `~/Downloads/DXG-PM/` and opens it with the Mac's default app. Refusals say why in a dialog.
- **Installer: a macOS package** (Travis: "install ki auto hobe na?" — no web page can install software; a package
  is the shortest way). `build.sh` builds the applet in a temporary folder (so this Mac never keeps a stray handler),
  ad-hoc signs it and wraps it with `pkgbuild` + `productbuild` (`pkg/distribution.xml`, `pkg/postinstall`) into
  `dist/DXG-PM-Opener.pkg`, committed (`.gitignore` exception) and served at
  `GET /api/v1/downloads/dxgpm-opener-mac.pkg` (open path). It installs into Applications and its postinstall
  registers `dxgpm-open:` for the person signed in at the Mac, so nothing has to be opened first. Unsigned, a
  downloaded package is refused by Gatekeeper ("no usable signature", macOS 27): the Mac's Privacy & Security
  "Open Anyway" lets it run. An Apple Developer ID (Application + Installer certificates) and notarization remove
  that step; an MDM (Jamf, Intune) can push the package to every desk with no one at it.
- **On a Mac**, "Open in Keynote" now hands the five-minute open link to the opener (`dxgpm-open:<url>`); the browser
  asks "Open DXG·PM Opener?". Nothing takes it within 2.5 s → the file downloads and the page says "To open straight
  in Keynote next time, install DXG·PM Opener". Otherwise "First time on this Mac? install DXG·PM Opener (once per
  Mac)." sits under the buttons. Windows and Linux unchanged from D-167.
- A new production domain needs adding to `open.sh` and a rebuild.
- **Addendum (Travis, same day): tidier, and the offer goes away.** The buttons are items of the page's own row, and
  what there is to say ("Opening in…", "Downloaded…", the install offer, an error) is one line under the whole row
  (`flex-basis: 100%`), so Confirm · Open · Download · Quick look · Check out stay one even line. Once the opener has
  taken a link in a browser, that browser remembers it (`localStorage` `dxgpm.macOpener`) and stops offering the
  installer; if a later click finds no opener, the file downloads, the note is cleared and the offer comes back.
- Tested here: the opener refuses other hosts, look-alike hosts, other API paths, `file:`, .command/.app/.zshrc and
  dead links. From a clean Mac (every copy unregistered — "No application knows how to open URL dxgpm-open:…"), the
  package installed (into the user's Applications, no password) and registered the link with nothing opened; a real
  open link then fetched the deck to `~/Downloads/DXG-PM/` and macOS opened it in the default app (PowerPoint on this
  Mac). The installer route serves the package without a sign-in; `open-in-powerpoint` 5/5. The test browser pane doesn't pass custom links to
  macOS, so there the download fallback and the install offer were seen; the prompt itself is for a real Chrome or
  Safari on a desk Mac. This conflicts with the client's removal of desk apps (D-155) only in kind — tell them.

## D-169 (2026-10-13): A check-in names the technician who helps the speaker — Status: ACCEPTED (Travis)
Travis: "in the speaker ready room, when we assign a desk for the presenter, we need to assign a technician who will
help the speaker to ready the presentation file." Until now `srr_checkins.technician_id` was whoever pressed Check in —
since D-164 that can be support staff or an admin, so the "technician" on the visit, the receipt and the report could
be someone who isn't one.
- **Check in** asks "At which desk?" and then "Who helps them at <desk>?": the event's DXG Technician staff (event
  assignments), the person checking in first and marked "you" when they are one. Required — the API refuses a check-in
  without one (`srr.technician_required`), with someone who isn't a technician on the event
  (`srr.technician_not_found`), or on an event with no technician (`srr.no_technicians`; the button is greyed and says
  a DXG Admin adds one under Event assignments). Only DXG Technician staff — never an admin or support staff, on a
  practice event too (Travis: "Dxg technition will be assigned not the admin or staff"); to practise check-in, assign a
  technician to the practice event.
- `technician_id` now holds the chosen technician; who pressed Check in stays in the audit (`srr.checked_in`, which
  also records `technician_id`). Everything that already showed "technician" (receipt, report, desks, the speaker's
  own view) now shows the right person.
- **Hand-over**: the check-in's header reads "at <desk> · with <technician>", with **Change** when the event has more
  than one technician (`PUT /srr/checkins/:id/technician`); refused after checkout; audited as
  `srr.technician_changed` {from, to}.
- **Check-in page speed**: `checkinDetail` found the speaker's talk through a chain of left joins; under row-level
  security the planner walked every speaker × talk × session pair (18 s per load on the seed event, also on main).
  It is now a `LEFT JOIN LATERAL … LIMIT 1` for the one speaker, with the same "next talk that hasn't ended" order:
  ~30 ms.
- **Who does what at the desk** (Travis: "desk will be created by the dxg staff not technition and also the check in
  also be done by dxg staff and will assign a techition"). **DXG staff** — admins and support staff — set up the desks
  and check the speaker in, assigning the technician (`403 auth.staff_only` for a technician). **The technician**
  goes through the slides and records the speaker's confirmation (`403 auth.technician_only` for anyone else; the
  button is not shown to staff, who see "<technician> goes through the slides with <speaker> and records their
  confirmation"). The receipt email, a hand-over and checking out are either's. Taking a file in stays the
  technician's (D-162). (A first cut made the whole desk technician-only; Travis corrected it the same day.)
- **Confirm is the speaker's, not a second approval** (Travis: "we already approved … why need to confirm again").
  Approve = a reviewer says the file is fine; this step records the speaker's own "this is the one", locks the talk and
  makes the receipt. The button reads **Speaker confirms vN**, and when vN is approved the text says so: "vN is already
  approved by a reviewer. Now <speaker> confirms it's the version they'll present …".
- **The visit's details, open** (Travis: "show the details info, like who approved and emphasise the name of the
  technician"): the check-in's second card leads with **Technician** — the name large, Change for a hand-over, the desk
  and check-in time — then the three steps with who approved, who confirmed and the room copy, and when. They were
  folded under "Details". The header names the technician in bold; the strip's "Next:" line is left out there
  (`hideNext`), since "What to do now" says it.
- Tests: `srr-checkin-technician` (7: staff-only check-in and desks, technician-only confirmation, the choice rules,
  hand-over, practice events); the suites that check in place the seeded technician on their event and name them, and
  record confirmations as them; `srr-open`'s support-staff test checks in and out as support staff and expects a
  technician refused at check-in and desks, and support staff refused at the confirmation.

## D-170 (2026-10-13): Manage presentations says whose file is open — Status: ACCEPTED (Travis)
Travis, on the review workspace: "improvise this section so that it's easier to understand which slide is open on
which presenter". The queue only shaded the open row, and the workspace header named the speaker but not the talk.
- **Queue**: the open row has a bar on its left edge and a **Viewing** tag; every row also shows its version, room
  and time (event zone), so two talks that read alike are told apart. `aria-current` marks the open row.
- **Workspace header**: "Now reviewing", then **<speaker> — <talk>**, then version · file name · size · room · time.
- **Slide viewer**: the toolbar carries "<speaker> · <talk> · vN" beside the slide count (`SlideViewer` `caption`,
  passed by the review workspace only), so it stays in view in full screen. The toolbar now wraps on a narrow screen —
  at phone width Full screen was cut off at the right edge (on main too).

## D-171 (2026-10-13): The practice notes deck opens in Keynote — Status: ACCEPTED (Travis)
Opening Amara Okafor's practice talk in Keynote gave "The file format is invalid". Cause: python-pptx links a notes
master to the presentation when a slide gets notes but never lists it in `p:notesMasterIdLst`; PowerPoint and
LibreOffice cope, Keynote refuses the whole file. The G0-1 generator (`scripts/g0-1-corpus/generate.py`,
`declare_notes_master` in `save_pptx`) now adds the list for any deck with notes. Regenerated:
`normal-10-slides-notes.pptx` (Keynote opens it) and the two corrupt variants made from it; the PDFs differ only by
their LibreOffice timestamps; every other fixture is byte-identical. The practice copy
(`apps/api/assets/practice/normal-10-slides-notes.pptx`) is the new fixture, so practice events started from now on get
it; existing practice events keep the old file. Real speakers' decks, saved by PowerPoint or Keynote, already carry the
list.

## D-172 (2026-10-14): Presentation detail, plainly — Status: ACCEPTED (Travis)
Travis: "improvise the UI of the presentation details … clean and user friendly … remove the 'open inspection report'
button. Local intake can be done by dxg assign technician so do we need to show in the staff portal?"
- **Header**: the talk's title is the page title, with its status; the speaker (bold), room and time under it.
- **What's happening**: the status in one sentence on its own card, with "Final onsite version" / "Restricted" when
  they apply.
- **Current file**: vN · size · where it came from · when it arrived, then the actions — **Preview slides** (main),
  Open in the computer's app and Download (D-167), and **Review this version** only while the version waits for review
  (it opens that version in Manage presentations). **Open inspection report** is gone from this page (the review
  workspace still links the full check report). **Replace file (Local intake)** shows to DXG Technician staff only,
  since taking a file in is theirs (D-162); the hint lines about the Speaker Ready Room are gone.
- **Progress**: the three steps on their own card, without the "Next:" line that repeated "What's happening"
  (`ConfirmationStrip` `hideNext`, the same change as D-169's).
- **Version history**: "From" and "Checks" (Passed) instead of "Source" and "Findings" (clean).

## D-173 (2026-10-14): The event page's header buttons — Status: ACCEPTED (Travis)
- **No "Back to portfolio"** (Travis: "remove the 'back to portfolio' button"): the breadcrumb's **Portfolio** is the
  way back. (For an archived event the old button opened the Archived list; the breadcrumb opens the live portfolio,
  whose Archived button is one click away.)
- **Manage presentations only when something waits** (Travis: "if there are nothing to review, don't show the manage
  presentations of the top right"): it shows "Manage presentations (n) →" when n > 0, and nothing otherwise — it used
  to read "Manage presentations · none waiting". The sidebar's Manage presentations always opens the screen.

## D-174 (2026-10-14): "Today's risk list" becomes "Action needed", grouped by what to do — Status: ACCEPTED (Travis)
Travis: "rename it to 'Action needed' and make the list more meaningful to understand what needs to do." The card was
never only today's — it listed every talk of the event not yet synchronized onsite, by start time, with only the time
of day shown, so a list running over several days read as out of order; each row gave a reason, not an action.
- **Action needed** groups those talks by what happens next, each group with its count, who acts and a link to where
  it's done: **Waiting for the speaker** (missing, needs revision, failed the virus check → Speakers tab), **To review**
  (submitted, checks running → Manage presentations), **To load in the room** (approved — delivering, update pending
  → Room sync), **Needs a room** (approved, no room → Agenda).
- Each row: "Tue, Oct 27 · 09:00 · Ballroom A · **Speaker** — Talk", then the one thing to do in words (e.g. "Copy the
  approved file to the room PC and tick Loaded on Room sync."), and the status chip. The row still opens Presentation
  detail.
- A cancelled session needs nothing and is no longer listed (it used to appear with a "Canceled" chip).
- Same data (`GET /events/:id/risk-list`); SCREEN_SPECS' "Today's risk list" (screen 9) reads as this card.

## D-175 (2026-10-14): No number tiles on the event overview — Status: ACCEPTED (Travis)
Travis: "remove this 5 cards". The overview's tiles — Collected, Approved, Warnings, Missing, Rooms ready (D-065) — are
gone; the page goes from the event's settings straight to **Action needed** (D-174), which names each talk and what to
do, then **Room readiness**. The `Kpi` component stays (the client portal and the import screen use it), and
`GET /events/:id/summary` still returns the counts.

## D-176 (2026-10-14): Room readiness says why a room isn't ready — Status: ACCEPTED (Travis)
Travis asked what "Not ready" meant, then: "say why in each room". A room is Ready when every talk in it is
synchronized onsite — its approved version loaded on the room PC and ticked on Room sync (D-125), cancelled talks
excepted — and the card only said "0 of 2 talks loaded · Not ready".
- Under the loaded count, a room that isn't ready names its talks by what each still needs, in Action needed's words
  (D-174): "To load: Amara Okafor · To review: Tomás Herrera", "Waiting for the speaker: Marcus Lindqvist, Hannah
  Becker". From the fleet's per-talk status; no API change.

## D-177 (2026-10-14): Action needed rows: who, which talk, status — and the action as a label — Status: ACCEPTED (Travis)
Travis: "show only the speaker name and the title with the label, and show the action in an action label" (the layout
chosen: name, title and status on one line, the action below). Each row is now **Speaker** — Talk with its status
label, and under it a short action label — "→ Get the file", "→ Get the new version", "→ Get a clean copy",
"→ Review the file", "→ Wait for the checks", "→ Load on room PC", "→ Load the newer version", "→ Set a room" — with
the full instruction beside it (Travis: "keep the what action need text like before"), e.g. "Copy the approved file
to the room PC and tick Loaded on Room sync." The day, time and room are no longer on the row (Presentation detail has them;
the row still opens it). Groups, counts and links stay as D-174.
- **Addendum (same day): the action label is a link** (Travis: "when I click 'get the new version', it doesn't
  redirect anywhere"). Each label opens where that action is done: the speaker actions (Get the file, Get the new
  version, Get a clean copy) → Communications, where the reminder is sent (Travis's follow-up; the Speakers tab had no
  way to remind); Review the file → Manage presentations; Load on room PC / Load the
  newer version → Room sync; Set a room → the Agenda tab; Wait for the checks → the talk's Presentation detail.
- **Addendum: a reminder for that speaker** (Travis: "make it open the reminder for that speaker"). The speaker labels
  open `/events/:id/comms?remind=<speaker id>`: Communications selects the reminder template and narrows to that
  speaker — the preview as they'd receive it, "Goes to: <name> only", "Audience · 1 (<name> only)" and **Send to
  <name>** — with "Show everyone missing a file" back to the usual list. A speaker asked for changes or whose file
  failed the virus check isn't "missing a file", so they come from the full speaker list. The send carries
  `speaker_ids` (`POST /events/:id/comms/send`, at most 100): only those speakers, and every guard still applies
  (address, bounce, staff address, resend cooldown); an empty list sends to nobody. The risk list gives each talk's
  `speaker_id` for the link. Tests: `comms-one-speaker` (3).
  Note: the reminder template's wording ("We don't have your presentation yet") fits a missing file; for a speaker asked
  for a new version, edit the text before sending, or save a second reminder template.

## D-178 (2026-10-14): A second reminder: "Reminder — new version needed" — Status: ACCEPTED (Travis)
Travis: "create a reminder template for new version needed". The missing-file reminder ("We don't have your
presentation yet") was the only one, and D-177's "Get the new version" opened it for a speaker who had uploaded.
- **The template**, seeded on every event beside the other two (`DEFAULT_TEMPLATES`): "Reminder — new version needed",
  subject "{{event_name}}: please send a new version of your presentation by {{deadline}}" — "We need a new version of
  your presentation for … Please upload it by {{deadline}} … Manage presentations shows our note on what to change,
  and is where you upload the new version." Editable like the others.
- **Existing events** get it from **migration 042** (only where it's missing; re-running changes nothing; the text is
  the default's word for word).
- **Its audience** is speakers asked for changes or whose file failed the virus check (`new_version` on
  `GET /comms`; `audience: "new_version"` on `POST /comms/send`). Communications says "Goes to: Speakers asked for a new
  version, or whose file failed the virus check". It's a reminder, so it can go again after the cooldown.
- **Action needed**: "Get the new version" and "Get a clean copy" open it for that speaker
  (`?remind=<id>&reminder=new_version`); "Get the file" keeps the missing-file reminder.
- **The automatic reminders** use the missing-file reminder by name, never this one (they used to take the first
  template with "reminder" in its name); so does the Speakers screen's "remind those without files".
- Tests: `comms-new-version` (3); `automatic-reminders`, `comms-one-speaker`, `comms-cadence`, `speakers-add-and-send`
  pass.

## D-179 (2026-10-14): A speaker's password is emailed once, when their sign-in is made — Status: ACCEPTED (Travis)
Travis: "user password only sent when we will create a new user. not every time we send them the credentials". Every
email with `{{sign_in}}` (invitation, both reminders, the automatic reminders) used to reissue a new temporary
password for any speaker who hadn't chosen their own, and mail it — so each reminder replaced the last password.
- **Batches** (invitation, reminders, automatic reminders): a temporary password only when the send makes the sign-in.
  A speaker who already has one gets: "Sign in … with this email address and your password — the one we sent you when
  your sign-in was made, or your own if you've changed it. Can't find it? Use 'Forgotten your password?' on the
  sign-in page." Their password is left as it is (`ensureSpeakerSignIn` `reissue: false` → outcome `pending`).
- **"Send sign-in"** on the Speakers screen exists to send it again, so it still issues a fresh temporary password
  (`reissuePassword: true`); so does the explicit "issue sign-in" email.
- **Communications' preview** shows what each template usually carries: the sample password in the invitation, the
  no-password wording in the reminders; the merge field reads "Sign-in details (link; a temporary password only when
  their sign-in is new)". A practice event's stored emails follow the same rule.
- Password reset works for a speaker who never used their temporary password, so "Forgotten your password?" is a real
  way back.
- Tests: `comms-password-once` (3): first invitation carries one; a later reminder carries none and the hash is
  unchanged; Send sign-in issues a fresh one. `cross-event`, `speaker-accounts` and `technician-submits` fail locally
  with or without this change (local seed drift).

## D-180 (2026-10-14): Action needed sends the reminder in place — Status: ACCEPTED (Travis)
Travis: "instead of redirecting to the communication page, show the send reminder button when clicking 'get the new
version'". The speaker actions on Action needed — Get the file, Get the new version, Get a clean copy — no longer
leave the page: the label opens "Send “<reminder>” to <speaker>?" with **Send reminder**, Cancel, and "Preview or edit
in Communications →" (D-177's link, kept one click away). The reminder is the missing-file one for Get the file and
"Reminder — new version needed" (D-178) for the other two; the send names that speaker only, so every guard applies,
and the result is said in place ("Reminder sent to …", "Not sent — already emailed this in the last 24 hours", and on
a practice event "Recorded for … — a practice event never sends"). The other actions (Review the file, Load on room PC,
Set a room) still open their screens. The event summary now returns `is_practice` for that wording.

## D-181 (2026-10-14): Staff are freed from an event when it's archived or over — Status: ACCEPTED (Travis)
Travis: "when an event moves to archive or the event has been done, we should free the staff and technician from the
events." Chosen: on archive, and the day after it ends; removed but kept on record.
- **Archiving** frees the event's support staff and technicians at once: their event roles go (they no longer reach
  the event) and who worked it goes to `event_staff_history` (**migration 043**), audited as `events.staff_released`.
- **The day after the last day** (on the event's clock) the worker frees them too, in the reminder scheduler's tick
  (`releaseEndedEvents`). It runs in production; in development and CI only with `RELEASE_ENDED_EVENTS=1` — the seed
  event (MedTech, March 2026) is over, and many tests rely on its seeded staff. `RELEASE_ENDED_EVENTS=0` turns it off.
- **Not released**: clients (their own event) and DXG Admins (every event — a practice event's owner, for instance).
- **Restoring** an archived event puts nobody back; an **archived** event takes no new staff (409
  `admin.event_archived_conflict`: "Restore the event first"). An event that is over but not archived can still be
  staffed (the seed's tests do).
- **Event assignments**: current events as before; **Finished events** (archived or over, collapsed) list who worked
  each — "Worked this event" from the history (`GET /admin/assignments/history`, DXG Admins) — and any support staff or
  technician not yet freed as "still assigned".
- **Migration 044**, once: events archived before this are cleaned up the same way (111 roles locally).
- Tests: `event-staff-release` (6).

## D-182 (2026-10-14): A technician sees the practice events they're assigned to — Status: ACCEPTED (Travis)
Found testing the technician's site: C. Delgado, assigned to a practice event on Event assignments, reached it from
the sidebar's event switcher but not from the portfolio — the "Practice events" section was hidden from technicians
outright, since they don't start practice events (D-151). Now the section shows for a technician whenever they're on
one: "Practice events you're assigned to: …", the event's card, and no "Start a practice event" button. A technician
on none sees no section, as before; admins and support staff are unchanged. Checked by rendering the portfolio as an
assigned technician, an unassigned one and an admin.

## D-183 (2026-10-14): The email preview shows a password only for a speaker who'd get one — Status: ACCEPTED (Travis)
Travis, on Communications: "upload invitation still showing the password". D-179 sends a temporary password only in the
email that makes a speaker's sign-in, but the preview showed one in every invitation, whoever it was previewed for.
- Each recipient on `GET /comms` carries `has_sign_in` (an account with their address exists). The preview's
  `{{sign_in}}` for the speaker it shows is the temporary-password version only when they have no sign-in yet, and the
  "your password — the one we sent you … Forgotten your password?" version when they have one. With nobody to show,
  the template's usual case (the invitation with a password, a reminder without).
- Under the preview, a line says which and why: "<name> has no sign-in yet, so this email makes one and carries a
  temporary password…" or "<name> already has a sign-in, so no password is sent — only how to sign in…" (shown for a
  template that uses `{{sign_in}}`).
- Sending is unchanged (D-179). Note for production: the deployed release predates D-179, so its invitations still
  carry a password every time until it's deployed.

## D-184 (2026-10-14): Room readiness lists only rooms with talks; the session field says "Room" — Status: ACCEPTED (Travis)
Found on Test Akib Event: Room readiness listed "London — no presentations for this room yet — Ready" beside
"Ball Room A". Rooms are created from a session's room field (`resolveRoom`), which the agenda form labelled
"Location" — so the venue's city was typed in, became a room, and stayed when the session was corrected.
- **Room readiness** (event overview) lists only rooms that have talks. A room with none says nothing about
  readiness. When no room has a talk, it says so instead of an empty table. **Room sync** still lists every room.
- **The agenda's session form** labels the field "Room", with the placeholder "e.g. Ballroom A — the room at the
  venue, not the city".
- Leftover rooms are not deleted: a room may be set up ahead of its talks, and Room sync is where it shows.

## D-185 (2026-10-14): No Print / Email receipt buttons on check-in — Status: ACCEPTED (Travis)
Travis: "we also don't need these two button". The check-in page no longer offers **Print receipt** or **Email
receipt** (D-106's buttons) — after the speaker confirms, or after they've checked out. The speaker's confirmation is
still recorded as before, and the page shows it as "Confirmed: v… · when · desk". The wording that told the desk to
"give them the receipt" is gone. The receipt page and the email endpoint stay in the API and the app, unlinked.

## D-186 (2026-10-14): Mark loaded asks first — Status: ACCEPTED (Travis)
Travis: "we need to add confirmation before mark loaded." On Room sync, **Mark loaded** no longer ticks at once: it
asks "Is v… on the {room} PC?" — tick it only once the file is copied onto that room's PC and opens there; the room
then plays that version — with **Yes, mark loaded** / **Cancel**, the same inline confirmation Undo already had.
Who may tick is unchanged (D-125, D-160): DXG Technicians, DXG Staff (support staff) and DXG Admins on the event.

## D-187 (2026-10-14): Staff hold their kind's full roles on every event they're on — Status: ACCEPTED (Travis)
Found on Room sync: a technician saw no **Mark loaded**. C. Delgado held only "reviewer" on MedTech Forward 2026 — the
seed predates D-151 and gave each technician one role — so the API and the page treated them as a reviewer.
Event assignments gives the whole set (`ROLES_OF_KIND`), but an account given a role by hand, or placed before
D-151, could hold part of it.
- **Migration 045**, once: every support staff member and technician gets the rest of their kind's roles on each
  event they hold a role on — support → project manager + presentation manager; technician → SRR technician + room
  technician + reviewer. It only adds: a hand-granted extra role stays. Archived events and DXG Admins are left alone.
- **Seed**: the seed technicians (C. Delgado, T. Okafor) get the whole technician set on the seed event.
- Checked: admin, event-scope, room-sync-technicians, srr-open, srr-local-intake, srr-checkin-technician, mfa,
  auth-separation and event-staff-release pass; technician-submits-for-speakers fails its one test as before.

## D-188 (2026-10-14): Room sync is the technicians' again — Status: ACCEPTED (Travis)
Travis: "yes, give technicians access to room sync". After D-187 a technician held the roles that tick Mark loaded,
but couldn't open Room sync at all: D-163 had taken it from them ("No access — not part of your access level").
Technicians load the room PCs, so it's theirs again — reversing that part of D-163.
- **API** (`kindRefusal`, `TECHNICIAN_ROOM_SYNC`): a technician may open the room list
  (`GET /events/:id/sync/fleet`), download a room or every room (`approved.zip`) and tick **Mark loaded** / **Undo**
  (`POST /room-files/:id/loaded|unloaded`). The domain rule still decides who may tick (D-125, D-160); an event
  they're not on stays closed. The rest of the event's screens stay support staff's.
- **Every room** of the events they're on, not only rooms of the speakers they helped at check-in (Travis, asked
  again: "All rooms"; D-160 stands). Many speakers never check in, and room PCs are often loaded before the desk
  assigns anyone.
- **Sidebar**: technicians see **Room sync** under ONSITE, after the Speaker Ready Room.
- **Wording**: the no-access page and Staff accounts say technicians work the Speaker Ready Room, Manage
  presentations and Room sync.
- Tests: `room-sync-technicians` (a technician sees every room, downloads, ticks and un-ticks; an event they're not
  on is refused) and `admin` (Room sync dropped from a technician's refused screens).

## D-189 (2026-10-14): Maximum one DXG Technician staff per event — Status: SUPERSEDED by D-192
An administrator can assign one DXG Technician to an event, not two. The capacity is enforced by the API for normal
assignment, direct role grants and access-level conversions, with per-account/per-event transaction locks so concurrent
requests cannot bypass it. A conversion checks every affected event before making changes; a conflict returns 409
`admin.event_technician_conflict` and leaves account access, memberships and sessions untouched.
Count undeleted, non-root Technician accounts with any non-platform role on the event, including deactivated accounts.
Support staff, clients, DXG Admins and released history are outside the limit. Repeating the current technician's
assignment is harmless; replacement requires removing the previous assignment. Existing over-capacity events remain
visible for an administrator to correct explicitly. Development seeds assign only one Technician to the demo event.

## D-190 (2026-10-15): Refuse DXG staff emails when a speaker is added — Status: ACCEPTED
A DXG staff account email cannot be used for a speaker. The Speakers dialog says this beside the email field, and
the API refuses it before creating the speaker or assigning a presentation. The same rule covers Add speaker on the
Agenda, changing an existing speaker's email and spreadsheet-import previews, so no write path can leave an
invitation that will fail only when staff later press Send sign-in. Active and deactivated staff accounts both
reserve their email; deleting an account releases it as before. The existing send-time and batch guards remain as
protection for older records.

## D-191 (2026-10-15): Releases deploy automatically after approval — Status: ACCEPTED (Travis)
Plan A. A push to `production` now ends with a `deploy` job: after `publish`, it waits for approval on the GitHub
environment **production** (required reviewer), then GitHub signs in to AWS with OIDC as **`pmp-github-deploy`**
and runs the SSM document **`PmpDeploy`** on the server (`pmp-prod`, hybrid managed node `mi-02b92f8d2db894f89`).
- **`PmpDeploy`** accepts only a 7-character commit and runs `deploy/server/auto-deploy.sh <commit>` as `ubuntu`.
  The role may send only that document, only to that node — GitHub cannot run anything else on the server.
- **`auto-deploy.sh`**: one deploy at a time (`flock`); reads the live commit, runs `deploy.sh <commit>`, and if it
  fails, runs `deploy.sh <previous>` and fails the job. Tested: a re-deploy of the live commit, and a missing tag
  rolling back without touching the site.
- **No inbound access**: the SSM agent connects out (443); SSH stays limited to the deploying machine.
- A release in progress is never cancelled by a newer push (`cancel-in-progress` off on `production`).
- **Still manual**: copying `deploy/server` to the server when it changes, and `./deploy.sh <commit>` over SSH stays
  the fallback. Run Command on hybrid nodes is billed per use (since 2026-09-30) — one call per release.

## D-192 (2026-10-18): An event takes as many DXG Technicians as its rooms need — Status: ACCEPTED (Travis, from the client's review of 2026-10-15)
Ace, 2026-10-15: "Each event may have different technicians. Each room may have different technicians. Say there's
eight rooms — we may assign one technician to each room, and then have a backup technician. So need to be able to
assign multiple people to a room." Supersedes D-189: the one-technician-per-event capacity is removed.
- **Event assignments** takes any number of DXG Technician staff on an event, through normal assignment, legacy
  role grants and access-level conversions. `admin.event_technician_conflict` is gone; the archived-event refusal
  (D-181) and the account/event transaction locks stay.
- Technicians still work every room of their events (D-160): there is no room-level assignment, so "one per room
  plus a backup" is simply several technicians on the event, and the Speaker Ready Room offers every one of them
  for a check-in (D-169).
- The assignment editor no longer hides technicians from the chooser or explains replacement; its hint reads
  "Assign as many DXG Technicians as the event's rooms need, backups included."
- Seeds place both demo technicians on MedTech again.
- Tests: `event-technicians.test.ts` replaces `event-technician-limit.test.ts` (several join, legacy grants,
  conversion beside an occupant, simultaneous assignments, SRR choices); `srr-checkin-technician` and `mfa`
  adjusted to the seed.

## D-193 (2026-10-18): Only a DXG Admin opens or closes the Speaker Ready Room — Status: ACCEPTED (Travis, from the client's review of 2026-10-15)
Ace, 2026-10-15: "For the Speaker Ready Room open — let's keep that to an admin function." Narrows D-157's switch.
- `PUT /events/:id/srr-open` refuses everyone but DXG Admins (`auth.forbidden`, "Only a DXG Admin can open or close
  the Speaker Ready Room"). Support staff still run the room once it is open (desks, check-in, checkout, the report,
  D-164/D-169) and technicians still work it (intake, sign-off, D-162); neither switches it.
- The switch, and the Speaker Ready Room page's "Not open yet" card that holds it, are shown to DXG Admins only
  (Travis: "dxg technician e to Speaker Ready Room er switch thakbe na"; the card: "ei section ta ki rakhar dorkar
  ache?" — no). Everyone else sees nothing there; a closed room still greys Check in with its reason and the
  check-in page says so. The closed-room messages name the admin alone.
- Local intake without a check-in (`slotIntake`, D-153) keeps its own rule — DXG Admins and support staff on the
  event — it was never tied to the switch.
- Practice events (D-116) still start open, so a support staff owner needs no switch to try things.
- Tests: `srr-open` — technician and support staff both refused in either direction and the room unchanged; the
  support-staff suite has the admin open the room, then runs it as before.

## D-194 (2026-10-26): Client access is the control centre, read-only — Status: ACCEPTED (Travis: "all dekhbe — locally banao")
The Client portal (screen 17) was what a Client access account landed on; Travis never asked for that page in this
round and wants the client's people to see the product the way staff do. Now a Client access account signs in to the
**control centre itself** — same sidebar and top bar, every screen of the events it is placed on (Portfolio, Agenda,
Manage presentations, Files, Communications, Archive builder, Speaker Ready Room, Room sync) — and **changes nothing**.
- **API**: in the staff gate, a `client` kind passes every read (`GET`/`HEAD`, plus the two POSTs that only read: a
  slide preview and a bulk download) on to the event scope, which its client roles and RLS narrow to its own client;
  every other method is 403 `auth.kind_forbidden` ("Client access is read-only"). Nothing else in the API changed.
- **Screens**: the frame carries `.read-only` for a client; the stylesheet hides primary/danger/amber buttons, inputs,
  selects, file pickers, forms, confirmations and upload areas, and `ReadOnlyGuard` hides the plain buttons that act
  (Remove, Rename, Check in, Mark loaded…) by their words, never links. Landing is the portfolio (no portal redirect);
  Create event and practice events are not offered; ADMIN stays hidden by role.
- The Client portal route (`/client/*`) and its API stay reachable but nothing links to them.
- Tests: auth-separation (client reads the four staff routes, every write 403, portal still 200), admin (ten screens'
  reads 200, four writes 403). Walked every staff page as the seeded client account: all 200, no server error.

## D-196 (2026-10-26): Client access is the client's view of the event, not DXG's working screens — Status: ACCEPTED (Travis: "bad diye deo")
D-194 gave Client access the whole control centre read-only. Walking it as the client showed it carried the team's
own work and words — internal review notes marked "DXG staff only", the email templates and delivery log with every
speaker's address, sign-in and reminder state per speaker, the Speaker Ready Room, room loading, the archive's build and
exclusions, inspection findings, and "remind the speaker" instructions the client cannot act on. Travis: take them out.
- **Kept**: Portfolio, the event's Overview (details, Action needed as a status list, Room readiness), Agenda, Speakers
  tab (name, organisation, email, sessions, files, archive permission), a talk's page with its client-lane comments
  (no reviewer's or technician's name), and Files (no reviewer's name, no inspection warnings).
- **Gone for a client** (Travis's second pass took Manage presentations and the archive out too): Manage presentations,
  Communications, the archive builder, Speaker Ready Room (and check-ins, receipts), Room sync, Schedule import, the
  inspection report, Manage speakers (sign-in state, last email, duplicates), event setup (deadlines, reminders,
  branding), Help, and every link to those. The delivered archive still reaches the client by its emailed link.
- **API**: in the staff gate a client kind is refused (`403 auth.kind_forbidden`) on `CLIENT_NOT_OFFERED` — comms,
  email settings/images, srr, `sync/approved.zip`, `archive/scope` and `archive/pdfs`, the approved list, imports and
  the agenda template, the review queue, speaker duplicates, findings, `audit:verify`, admin. The comments read
  returns the `client_visible` lane alone to a client kind; the fleet stays readable because the overview's Room
  readiness is drawn from it. The package download stays open: it is how the delivered archive reaches the client.
- **Screens**: `lib/clientAccess.ts` sends a client off the barred pages to `/no-access?for=kind` (whose text now names
  Client access); the sidebar lists Portfolio, Agenda and Files; the components take a `client` flag for the pieces
  that stay on a shared screen.
- Not changed, Travis's call pending: a client can still download a speaker's file from Files or the talk page whatever
  that speaker's archive permission says; the permission governs the archive only.

## D-197 (2026-10-26): A deck edited at the desk comes back by itself, as a new version for review — Status: ACCEPTED (Travis: "desk er ta banao locally")
Travis, from the check-in page: if the deck is changed in Keynote or PowerPoint after "Open in Keynote", does PMP get
the change? It did not — the opener (D-168) fetched a copy and the app knew nothing of PMP. Travis asked for the desk
side to be built (the room PC during a show is a different matter: no software of ours runs there since D-155).
- **The link takes a file back.** An open link (D-158) still opens for five minutes; it now also *returns* for eight
  hours (`open_links.return_expires_at`). `POST /open/{token}/return` begins an upload, `PUT …/parts/{n}` puts the
  parts, `POST …/complete` names the file and its SHA-256. No sign-in, like the fetch: the link is the credential. The
  file goes through the one intake path (scan → store → inspect → review, I-2) as a version with `source = 'desk_edit'`,
  credited to the staff member who opened it. The approved version is untouched and keeps playing in the room until the
  new one is approved (FR-REV-004); a version still waiting is superseded as by any upload (D-076). The unchanged deck
  (same digest as the version opened) is refused with `409 open_link.unchanged` before anything is stored; a name that
  isn't a presentation file, or a missing digest, `400`; a wrong digest `422 file.checksum_mismatch`; past the window
  `404`. Audited as `file.desk_edit_returned`.
- **The opener watches.** `open.sh` fetches the deck and opens it as before, then starts `watch.sh` on it. The watcher
  runs as a launchd job of the person at the Mac (`~/Library/LaunchAgents/com.dxg.pm.watch.<hash>.plist`), because a
  process the applet starts itself is killed when the applet quits a moment later — and the decks now land in
  `~/Library/Application Support/DXG-PM Opener/Decks/` rather than `~/Downloads/DXG-PM/`, because macOS keeps Downloads
  from a launchd job ("Operation not permitted" on read). Every five seconds it hashes the file; a changed hash that
  stays the same for five more seconds is a save, sent back in 5 MB parts, and the Mac shows a notification with the
  new version number (or that the deck failed the virus check, or can't go back any more). PowerPoint and LibreOffice
  save the `.pptx` in place. Keynote imports a `.pptx` and saves a `.key` beside it: the watcher sees that too, asks
  Keynote (AppleScript) to export it as PowerPoint, and sends the export. Opening the same deck again replaces its
  watcher; the job removes itself when the window ends or the file is gone.
- **On the page.** After the opener takes the link, the check-in page says that a save there comes back as a new
  version for review (until the hour), and looks every six seconds for it arriving — "v12 came back from the desk and
  was sent for review" — so the desk sees it land without pressing anything. Version lists name the source
  "the desk (edited in Keynote or PowerPoint)" / "Speaker Ready Room · Edited at the desk".
- Tested here: `desk-edit-return` 5/5 (two parts assembled in order, from the desk, credited, audited; unchanged 409
  with nothing stored; `.sh` and a bad digest refused; expired window 404); `open-in-powerpoint` 5/5. End to end on
  this Mac with the installed opener: "Open in Keynote" → the deck fetched and opened → the file changed on disk
  (as PowerPoint saving in place) → sixteen seconds later "sent back as v12" in the opener's log, v12 `desk_edit`
  awaiting review on the check-in page, the approved v2 still loaded in the room. The Keynote export step is written but
  not proven on this Mac: Keynote here answers every AppleScript command with "doesn't understand" (-1708) for the
  imported decks, so that path needs a hands-on try on a desk Mac (open → edit → Save as `.key` beside → export).
- Not built, as Travis said: the room PC during a show. Nothing of ours runs there (D-155), so a change made in the
  room cannot reach PMP until something does.


## D-198 (2026-12-07): Every email restyled — a tag, a heading, and cards for what the reader needs — Status: ACCEPTED (Travis picked the structured redesign: "majhkhaner ta e thik ache"; the lean cut was "beshi short")
Travis asked to see every email the platform sends, then how an upgraded design would look, then a cut with the
unneeded text taken out. Shown current / structured / lean side by side, he chose the structured one and kept the
fuller copy.
- **One look for all eleven emails.** Above the message: a status tag (Action needed, Reminder, Confirmed, Security,
  New account…) and a heading that says what the email is for; an inbox preheader. Event mail ends with the message —
  no footer (asked for after the first live test: the header already names the event, and "Just reply to this email"
  pointed at the `noreply@` sender, D-019). Account and password emails, which belong to no event, get a plain
  `DXG·PM  Presentation Management` header instead of a banner and a line of small print about account security.
- **Cards, not lines.** What a speaker has to act on stands in its own card: their presentations (title, time, room),
  the upload deadline with days left, their sign-in (email, and the temporary password in a monospace box that never
  wraps), a reviewer's note, a receipt's details. The services write an `html_source` copy of the message with
  placeholder lines (`[[pmp:presentations]]`, `[[pmp:sign_in]]`, `[[pmp:note]]`, `[[pmp:details]]`,
  `[[pmp:button]]`) that become the cards; the plain-text part is the message as before (`body`). The dispatcher draws
  the HTML from `html_source` when there is one.
- **Staff templates keep working.** In a template (D-178) a merge field on a line of its own — `{{presentations}}`,
  `{{sign_in}}` — becomes its card; inside a sentence it stays text. The deadline card appears only when the template
  doesn't already mention `{{deadline}}`; the text part then gets an "Upload deadline:" line. New events get new
  default copy without the deadline sentence; existing events keep the copy they were seeded with (cards for
  presentations and sign-in still apply; their deadline stays in the sentence).
- **The button follows the content** (amends D-138, which put it right under the banner): after the last card, or where
  the message sets `[[pmp:button]]`, else at the end — with an "Or open <link>" line under it.
- **Days left** count to the end of the deadline day: a date-only deadline is "Due today" on the day, not "Past the
  deadline".
- **The preview is the email.** Communications previews a template by running the same code (`@pmp/email/mail`, the
  browser-safe part of the package) in a sandboxed frame, so what staff see is what is sent.
- **A test send matches the preview.** The sample password (`XXXX-…`, never a real one) appears only when the sample
  speaker has no sign-in yet; for one who has, the test carries the "use your password" wording, as the real send does
  (D-183). Found on the first live test, where the preview and the test disagreed.
- **No email asks the reader to reply.** The sender is no-reply (D-019), so "Already sent it another way? Reply to this
  email and we'll check." (both reminders) and "Anything unclear? Reply to this email." (changes needed / not
  accepted) are gone. Migration 048 takes the reminder line out of every event's saved templates — only that exact
  paragraph, so a team's own edits stay. Asked for after the second live test.
- After a sensitive send the stored payload loses `html_body` and the password inside `look.blocks.sign_in` too.
- Tested here: `look` and `templateMail` tests (placement, cards, standalone fields, days left, escaping), dispatcher
  `html_source`; all eleven emails generated by the real services against the dev database inside a rolled-back
  transaction (no outbox rows left, no `[[pmp:` left in any message) and rendered by the dispatcher, desktop and mobile.

## D-199 (2026-12-13): A refused sign-in says which field is wrong, in a popup; a six-digit code goes in by itself — Status: ACCEPTED (client request; Travis chose separate messages over one shared sentence once the trade-off was put to him)

- **Which half was wrong is said.** Staff and speaker sign-in (one endpoint, D-148) used to answer every refusal with
  "That email and password don't match an account." Now: no account → "No account uses this email address…", a
  turned-off account → "This account has been turned off…", a wrong password → "That password is not correct…", with
  how many tries are left once two or fewer remain, and the lock length when that try locked the account. The code stays
  `auth.invalid_credentials` (401); `detail.field` (`email` | `password`) and `detail.reason` (`no_account`,
  `inactive`, `wrong_password`, `locked`) say which.
- **The trade-off, accepted.** This tells someone probing the form which addresses have accounts — the reason for the
  single sentence. What limits it: five wrong passwords lock an account (`lockoutFor`), every staff account needs its
  six-digit code after the password, and a missing account still costs a full password hash, so timing adds nothing.
  `auth_attempts` already recorded which failure it was.
- **A popup, not a strip.** The client asked for a "sweet alert". It is our own `AlertDialog` (a native `<dialog>`
  opened modally: focus held, Escape and the backdrop close it) in both apps — no library, same look as the rest. Its
  heading comes from `signInAlertTitle` (`@pmp/format`): "Email not found", "Wrong password", "Account locked", "Wrong
  code"… Closing it puts focus back on the field to fix; a refused password or code is cleared.
- **Six digits submits.** On the staff code step and at sign-in-app setup, a sixth digit sends the form. A backup code
  (longer) still waits for Verify. A refused code is cleared, so the same digits never send twice.

## D-200 (2026-12-13): Small fixes from the role-by-role test — Status: ACCEPTED (Travis: "accha age loccally fix koro")

- **Client overview agrees with the room and explains the Files screen.** "Approved" stays a talk with an approved
  version — what its room will show — but its caption no longer claims "latest file approved": when a newer upload is
  waiting behind an approved one it says "N newer file(s) in review" (amber), otherwise "ready for the room". The
  client totals carry `newer_waiting`. The Files screen lists each talk's newest file, which is why it can show one
  fewer approved. "Waiting for approval" is now "In review" so the label is never cut off.
- **Linked media names its slides.** The inspection records `slide_refs` (1-based, presentation order, from each
  slide's own relationships) beside the count; review, inspection and the speaker's message show them. A version
  inspected before this has only the count and no longer reads "on slide ?".
- **Deleting an account clears its "Next: assign … to an event" step**, which led to an account that was gone.
- **Create event and Schedule import refuse a technician and Client access** at the page (`onlyForSupportStaff`), as the
  sidebar and API already did; before, a typed-in address opened a form whose every button was refused.
- **`npm run demo:link` gives a speaker a sign-in** (email + temporary password read from the local mail file), since
  `/t/<token>` links and access codes are retired (D-146, D-148).
