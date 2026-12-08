# Production — one server (runbook)

Status: **deployed 2026-09-27** (commit `35932fa`) to account 295229565954, us-east-2 — Lightsail
`pmp-prod` (4 GB, static IP `3.146.210.9`), S3 `dxg-pmp-files-295229565954`, IAM user `pmp-server`. DNS for
av-rfpilot.com is at **GoDaddy**, not Route 53. Code is at `/opt/pmp` on the server (a `git archive` of the
commit, not a clone — the server has no GitHub access); SSH as `ubuntu@3.146.210.9`, allowed only from the
deploying machine's IP. Updating (since 2026-10-08, D-149): merge `main` into `production` → CI builds and pushes the images to ECR →
`./deploy.sh <commit>` on the server (§6). Nothing is built on the server.

Day-to-day running (release, health, logs, rollback, backups, incidents) is in **[OPERATIONS.md](OPERATIONS.md)**;
this file is the reference behind it.

Target: DXG staff, their client admins and their speakers, for DXG's events. Accounts are created
by DXG (no public sign-up).

| Address | What |
|---|---|
| `https://pmp.av-rfpilot.com` | Control center (staff, client admins), API under `/api` |
| `https://speakers.av-rfpilot.com` | Speaker portal, API under `/api` |

## 1. Shape

One Linux server running Docker Compose (`deploy/server/docker-compose.yml`):

```
            Internet ── 80/443 ──▶ caddy ──┬─▶ staff    (Next.js, :3000)
                                            ├─▶ portal   (Next.js, :3001)
                                            └─▶ api      (/api/*, :4000) ──┬─▶ postgres (volume)
                                                                          ├─▶ clamav   (virus scan)
             worker (PDF previews, reminders) ──────────────────────────── ├─▶ S3       (files, backups)
             dispatcher (outbox → SES) ─────────────────────────────────── └─▶ SES      (email)
             backup (nightly pg_dump → S3)
```

Only Caddy is published. It obtains and renews TLS certificates itself (Let's Encrypt), adds HSTS
and security headers, and replaces `X-Forwarded-For` with the address it saw. Each app and its API
share one origin, so the staff cookie (`pmp_session`) and the speaker cookie (`pmp_presenter`) each
stay on their own site, and the browser never makes a cross-site call.

Background jobs run in **`worker`** (D-103), not the API: PDF previews (LibreOffice, in the API
image, which the worker shares) and automatic reminders. The API only queues work — a row in
Postgres plus a `NOTIFY` — so the API can now be run as more than one instance. More than one worker
is also safe (conversions are claimed with `SKIP LOCKED`, reminders run under an advisory lock).
If the worker stops, the sites keep working but previews stay "queued" and no reminders go out:
`/ops/health` then reports `"worker":"stale"` (see §8). Its container health check fails after two
minutes without a heartbeat.

## 2. Cost (estimate, us-east-2)

| Item | Monthly |
|---|---|
| Server: Lightsail 4 GB / 2 vCPU / 80 GB SSD — what `pmp-prod` is. ClamAV takes ~1.5 GB, LibreOffice and the two Next servers the rest; ~1.6 GB free in steady state | $24 |
| S3: presentations + PDFs + archives + 30 days of backups, a few GB–tens of GB | ~$1–5 |
| SES: $0.10 per 1,000 emails | <$1 |
| ECR: the four app images, last 10 releases kept (~1 GB per release, compressed) | ~$1 |
| Data transfer out beyond the Lightsail allowance | usually $0 |
| **Total** | **≈ $30 / month** |

4 GB is enough for DXG's events as long as images are built **one at a time** (§6) — three Next/npm builds at
once leave nothing for ClamAV. Below 4 GB, ClamAV is killed. The 8 GB plan ($44) is the step up if that ever
binds; nothing else in the stack needs it.

## 3. One-time AWS setup (a person runs these; nothing is created by the code)

Use the `rfpilot` AWS profile (the account where SES for av-rfpilot.com lives), region `us-east-2`.

1. **S3 bucket** — private, versioned, encrypted, with backups expiring:
   ```bash
   aws s3api create-bucket --bucket <bucket> --region us-east-2 --create-bucket-configuration LocationConstraint=us-east-2
   aws s3api put-public-access-block --bucket <bucket> --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
   aws s3api put-bucket-versioning --bucket <bucket> --versioning-configuration Status=Enabled
   aws s3api put-bucket-encryption --bucket <bucket> --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
   aws s3api put-bucket-lifecycle-configuration --bucket <bucket> --lifecycle-configuration '{"Rules":[{"ID":"backups-30d","Filter":{"Prefix":"backups/"},"Status":"Enabled","Expiration":{"Days":30},"NoncurrentVersionExpiration":{"NoncurrentDays":30}}]}'
   ```
   Retention of presentations follows the product's own rules (archive, deletion); do not add a
   lifecycle rule for anything but `backups/`.
2. **IAM user for the server** with only: `s3:GetObject`, `s3:PutObject`, `s3:ListBucket` on the bucket,
   and `ses:SendEmail` / `ses:SendRawEmail` for `noreply@av-rfpilot.com` with configuration set
   `pmp-email`. Create an access key; it goes in the server's `.env` only.
3. **SES** — `av-rfpilot.com` is already verified with production access in `us-east-2`. For delivery,
   bounce and complaint events: an SNS topic subscribed to the `pmp-email` configuration set's event
   destination, with an HTTPS subscription to `https://pmp.av-rfpilot.com/api/v1/webhooks/email`
   (after the server is up; the API confirms the subscription and verifies every message's
   signature). Put the topic ARN in `SNS_TOPIC_ARNS`. Bounces then suppress the address for good
   (D-097).
4. **Server** — Lightsail (or EC2) Ubuntu 24.04, 4 GB / 80 GB (§2), static IP, firewall open to 22 (your IP only),
   80 and 443. Install Docker Engine + the compose plugin.
5. **DNS** — `A` records for `pmp.av-rfpilot.com` and `speakers.av-rfpilot.com` → the static IP
   (`AAAA` too if the server has IPv6). Caddy cannot obtain certificates until these resolve.
6. **Images (D-149)** — four private ECR repositories `pmp-api`, `pmp-dispatcher`, `pmp-staff`, `pmp-portal`
   (us-east-2; tags immutable, scan on push, lifecycle: untagged after 1 day, keep the last 10). An IAM role
   **`pmp-github-image-push`** that GitHub Actions assumes with OIDC (no stored keys) and that may push to
   `repository/pmp-*` only. Its trust policy allows **only the `production` branch**, and this repository uses
   GitHub's *immutable* OIDC subject, so the `sub` must be the ID form —
   `repo:BayshoreCommunication@134770953/dxg-presentation-platform@1351180254:ref:refs/heads/production`; the plain
   `repo:BayshoreCommunication/dxg-presentation-platform:…` form is refused ("Not authorized to perform
   sts:AssumeRoleWithWebIdentity"). Check with `gh api repos/<repo>/actions/oidc/customization/sub`. The server's
   `pmp-server` policy gains `ecr:GetAuthorizationToken` and pull-only actions (`BatchGetImage`,
   `GetDownloadUrlForLayer`, `BatchCheckLayerAvailability`) on `repository/pmp-*`.

## 4. First deploy

```bash
git clone git@github.com:BayshoreCommunication/dxg-presentation-platform.git && cd dxg-presentation-platform/deploy/server
cp .env.example .env            # fill in every value (§5)
docker compose build
docker compose up -d postgres clamav     # ClamAV downloads ~300 MB of signatures on first start
docker compose --profile ops run --rm migrate
docker compose run --rm --no-deps --entrypoint node api scripts/bootstrapAdmin.ts \
  --email <first admin's work email> --name "<Name>" \
  --client "<first client>" --event "<first event>" --starts YYYY-MM-DD --ends YYYY-MM-DD --timezone America/New_York
docker compose up -d
```

The bootstrap prints a **one-time password** — hand it over directly, never by email. First sign-in
forces a new password and authenticator enrolment. It refuses to run once any platform admin exists.
**Never run `db:seed` in production** — it is demo data.

Check: `https://pmp.av-rfpilot.com/login` and `https://speakers.av-rfpilot.com/login` load with a valid
certificate; `https://pmp.av-rfpilot.com/ops/health` returns `{"status":"ok","database":"up"}`.

## 5. Settings (`deploy/server/.env`)

`deploy/server/.env.example` lists every value. The API **refuses to start** in production if any
of these is missing or unsafe (`apps/api/src/config.ts`): https `STAFF_BASE`/`PORTAL_BASE`,
`PGHOST`/`PGPASSWORD`, `FILE_STORAGE=s3` + `S3_BUCKET`, `CLAMAV_HOST`, `MAIL_TRANSPORT=ses` +
`MAIL_FROM`, `TRUST_PROXY=1`, and no `DEV_MFA_SECRET`. Compose derives most of them from the few
values in `.env`.

Email banners (D-138) are fetched by speakers' mail clients from `PUBLIC_API_BASE/api/v1/email-banner/…`.
`PUBLIC_API_BASE` is optional and defaults to `PORTAL_BASE` (the speakers' host proxies `/api`, Caddyfile); set it
only if mail should load images from another host. A change to speaker-email rendering needs the **dispatcher**
rebuilt, not only the api.

Images (D-149): `PMP_IMAGE_PREFIX=295229565954.dkr.ecr.us-east-2.amazonaws.com/` (set once, trailing slash) and
`PMP_TAG` (the release commit — `deploy.sh` writes it; do not edit by hand). Unset, compose uses the locally built
`pmp-api:latest` etc. (the §6 fallback).

Optional: `AUTH_RATE_LIMIT` (sign-in attempts per address per 5 minutes, default 30 in production),
`REMINDERS_DISABLED=1`, `EMAIL_DNS_CHECK=0`, `CORS_ORIGINS` (extra allowed origins).

## 6. Updating

Since 2026-10-08 (D-149) **nothing is built on the server**. GitHub Actions builds the four app images and pushes
them to ECR; the server pulls them. Since 2026-10-15 (D-191) the deploy itself is automatic once approved. A release
is three moves:

1. **Release** — on GitHub, open a pull request from `main` into **`production`** and merge it. Only the
   `production` branch publishes images; `main` and pull requests run every check but push nothing.
2. **Wait for CI** — the `production` run goes `checks` → `invariants` → `images` → four `publish` jobs. Its
   summary prints the deploy command with the 7-character commit (the merge commit, if GitHub made one).
3. **Approve the deploy** — the run's `deploy` job waits on the GitHub environment **production**: open the run →
   **Review deployments** → **Approve**. GitHub signs in as `pmp-github-deploy` (OIDC) and runs the SSM document
   `PmpDeploy` on the server (node `mi-02b92f8d2db894f89`), which runs `auto-deploy.sh <commit>`: `deploy.sh`, and on
   failure `deploy.sh <previous commit>`. The job log shows the whole output; a red job means it rolled back.
   **Fallback** (GitHub or SSM unavailable) — the manual deploy, as before:
   ```bash
   ssh -i ~/.ssh/pmp-lightsail.pem ubuntu@3.146.210.9
   cd /opt/pmp/deploy/server && ./deploy.sh <commit>
   ```

`deploy.sh` (in this folder) does, in order, stopping at the first failure: sign in to ECR (with the server's key,
through the `backup` container's aws cli) → **pull all four images before anything changes** → database backup
(prints the S3 key) → write `PMP_TAG=<commit>` into `.env` → migrations → `docker compose up -d --no-build` → checks
(each container on the new image, api healthy, `/ops/health` through the public URL) → record
`/opt/pmp/.deployed-commit` → prune unused images older than a week and old build cache. It ends with
`Deployed <commit>` and the rollback command.

**Rollback:** `./deploy.sh <previous commit>` — the script prints it. Migrations are forward-only, so the older
code runs on the newer schema; every migration so far only adds. Restore a backup (§7) only if the data is wrong.
The previous release's images stay on the server for a week, so a rollback needs no download.

**When `deploy/server` itself changes** (this compose file, the Caddyfile, `clamd.conf`, `deploy.sh`, `backup/`),
copy it to the server before deploying — it never touches `.env`, which is not in git:

```bash
git fetch origin && git archive origin/production deploy/server \
  | ssh -i ~/.ssh/pmp-lightsail.pem ubuntu@3.146.210.9 'sudo tar -x -C /opt/pmp && sudo chmod +x /opt/pmp/deploy/server/deploy.sh'
```
If `backup/` changed, also `docker compose build backup && docker compose up -d backup` (it is the one image still
built on the server; small, and it rarely changes). A Caddyfile change needs `docker compose restart caddy`.

**From outside**, then record the deploy in `docs/PROJECT_STATE.md` (backup key, commit) and commit that:

```bash
curl -s https://pmp.av-rfpilot.com/ops/health        # {"status":"ok","database":"up","worker":"up"}
curl -s https://speakers.av-rfpilot.com/ops/health   # the same
curl -so /dev/null -w '%{http_code}\n' https://pmp.av-rfpilot.com/login        # 200
curl -so /dev/null -w '%{http_code}\n' https://speakers.av-rfpilot.com/login   # 200
```

**Fallback — building on the server** (only if ECR or GitHub Actions is unavailable): remove the `PMP_IMAGE_PREFIX`
and `PMP_TAG` lines from `.env`; compose then names the images `pmp-api:latest` etc. again. Copy the commit up with
`git archive <commit> | ssh … 'sudo tar -xz -C /opt/pmp'` (delete files git no longer tracks — `tar` never removes
anything, and a stale `.tsx` once broke a build), then build **one image at a time in the foreground** (the box has
4 GB; never pipe `build` through `tail`, it hid a failure once) — `docker compose build api`, `staff`, `portal`,
`dispatcher` — and run the migrate / `up -d` / checks steps above by hand. Every deploy from 2026-09-27 to
2026-10-05 went this way; the records in `docs/PROJECT_STATE.md` are the log.

## 7. Backups and restore

- **Database** — `backup` dumps nightly (hour `BACKUP_HOUR_UTC`, default 07:00 UTC) to
  `s3://<bucket>/backups/pmp-<timestamp>.dump`, kept 30 days by the lifecycle rule. Take one now:
  `docker compose exec backup backup.sh now`.
- **Files** — S3 with versioning; nothing to back up on the server (it holds only in-progress parts).
- **Restore drill (do it once before launch, and after any schema change you are nervous about):**
  ```bash
  aws s3 cp s3://<bucket>/backups/<file>.dump ./restore.dump
  docker compose stop api worker dispatcher
  docker compose exec -T postgres pg_restore -U pmp -d pmp --clean --if-exists --no-owner < restore.dump
  docker compose --profile ops run --rm migrate
  docker compose up -d
  ```

## 8. Monitoring

- **Uptime** (set up 2026-09-27, account 295229565954): two Route 53 health checks —
  `pmp-pmp` (`0549a2f5-0569-4166-9318-7d9fce9dda58`) and `pmp-speakers`
  (`249a0365-6462-415f-87e0-729d51b9d791`) — request `https://<host>/ops/health` every 30 s from
  ~16 locations and pass only if the body contains `"status":"ok"` (so a down database fails
  too). Unhealthy after 3 failed checks. CloudWatch alarms `pmp-uptime-pmp` / `pmp-uptime-speakers`
  (**us-east-1** — Route 53 metrics exist only there) fire on 2 unhealthy minutes out of 3 (late
  metrics are ignored, not counted as down) and email
  SNS topic `pmp-uptime-alerts` → dxgrfptool@gmail.com, again on recovery. Cost ≈ $1–3/month.
  Status: Route 53 console → Health checks, or
  `aws route53 get-health-check-status --health-check-id <id> --profile rfpilot`.
  `/ops/health` is not rate-limited; keep it that way or the checkers will trip the alarm.
- **Worker**: `curl -s https://pmp.av-rfpilot.com/ops/health` → `"worker":"up"`. `"stale"` means it
  stopped (`docker compose ps worker`, `docker compose logs worker`, `docker compose up -d worker`).
  Alerted (set up 2026-09-28): a third Route 53 check, `pmp-worker`
  (`f8957cd0-18e2-44e8-966a-a413b2ebeaf1`), on the same URL passes only if the body contains
  `"worker":"up"`; alarm `pmp-uptime-worker` (us-east-1, same 2-of-3-minutes rule) emails the same SNS
  topic. It also fires when the staff site is down — read it together with `pmp-uptime-pmp`: both
  firing means the site; only this one means the worker. The site checks match `"status":"ok"` only,
  so a stopped worker never looks like a site outage.
- **Logs**: `docker compose logs -f api worker dispatcher`. Worth watching: `[dispatcher] not sent to …`
  (suppressed or invalid addresses), `[reminders] …`, `pdf` failures, `refusing to start`.
- **Disk**: alert at 80 %. Docker **build cache** is what fills it — 55 GB of the 61 GB used on 2026-10-04, against
  70 MB of database — and `docker image prune` does not touch it; `docker builder prune -f --filter until=24h` does
  (§6 step 8). `docker system df` shows the split.
  **Container logs** are the other filler, and `docker system df` does not show them: on 2026-10-31 a
  single container's `*-json.log` reached 62 GB, the disk hit 100 %, Postgres crash-looped on
  `No space left on device`, and the API died with it (login answered 502 until 2026-11-05). Since then
  every service in `docker-compose.yml` caps its log at 3 × 50 MB — the cap applies to a container only
  once it is recreated (`docker compose up -d --force-recreate`), and the API now survives a database
  restart instead of exiting. To find and free it:
  `sudo sh -c 'du -sh /var/lib/docker/containers/*/*-json.log' | sort -h | tail -3`, then
  `sudo truncate -s 0 <that file>` (not `rm` — Docker holds it open, so no space comes back). Then
  `docker compose restart postgres`, wait for "ready to accept connections", and restart
  `api worker dispatcher clamav`. Never `docker volume prune` — `pmp_pgdata` is the database.
- **SES**: bounce and complaint rates in the SES console (keep bounce < 2 %, complaints < 0.1 %).

## 9. Rehearsal (before every significant change)

The same stack runs locally with MinIO in place of S3 and `*.localhost` hosts on port 8443:

```bash
cd deploy/server
docker compose -f docker-compose.yml -f docker-compose.rehearsal.yml --env-file rehearsal.env up -d
```
2026-09-27 rehearsal: 21/21 smoke checks through Caddy — both sites over HTTPS with HSTS; first-admin
bootstrap → forced password change → authenticator enrolment; Secure/HttpOnly session cookie;
signed-in server-rendered pages; a speaker signing in on the portal's origin; a real `.pptx` uploaded
in parts, scanned by **clamd** (audit: `scanner: clamd, verdict: clean`), stored in S3 under its
SHA-256 key, converted to PDF by LibreOffice and served back from S3 — with **no file left on the
API server's disk**. It found and fixed three production-only bugs: extensions created in the wrong
schema on a fresh database (migration 021), a ClamAV config that never became ready, and an upload
folder the unprivileged API user could not write.

## 10. Go-live checklist

- [ ] AWS: bucket, IAM user + key, SNS topic + subscription, server, DNS (§3)
- [ ] `.env` filled; `docker compose up` starts with no "refusing to start"
- [ ] First admin bootstrapped; signed in; password changed; authenticator enrolled
- [ ] Staff accounts created for the DXG team (Staff accounts screen), each with the right event roles
- [ ] A test event end to end: agenda import → speaker invited → **email arrives with a working
      `https://speakers.av-rfpilot.com/t/…` link** → upload → PDF preview → approve → archive package
- [ ] Bounce test: send to `bounce@simulator.amazonses.com` → the address is suppressed afterwards
- [ ] Backup taken and **a restore drill done** (§7)
- [ ] Uptime monitor and SES bounce/complaint alarms set (§8)
- [ ] Open product gates acknowledged (below)

**Product gates still open** (from the project's own plan, not infrastructure): the 17-screen visual
sign-off with DXG (G0-6b), and the Room Agent PowerPoint proof of concept on Windows hardware
(G0-1) — the in-room playback path is not proven until it passes.
