# Render services, secrets and connection budgets

What runs on Render, what each part reads from AWS Secrets Manager, and how many connections each
holds. The general hosting notes are in [Infrastructure](../infrastructure.md); the worker's are in
its [infrastructure documentation](../../../sto-info-file-scan-worker/docs/infrastructure.md).

- [The services](#the-services)
- [Deploy order](#deploy-order)
- [Secrets](#secrets)
- [Connection budgets](#connection-budgets)
- [Confirmed on Render](#confirmed-on-render)

## The services

| Service                                        | Type                              | How it starts                                                                                      | Health                                                       |
| ---------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Backend (`sto-info-backend`)                   | Web service, Node runtime         | Build `npm install; npm run build`; pre-deploy `npm run migration:run`; start `npm run start:prod` | Render probes `/health/ready`                                |
| File scan worker (`sto-info-file-scan-worker`) | Background worker, Docker runtime | The image's entrypoint (s6): migrations, then `clamd`, `freshclam` and the worker                  | Not probed; the worker pauses itself, and writes a heartbeat |
| PostgreSQL                                     | Managed, PostgreSQL 18            | —                                                                                                  | —                                                            |
| Redis                                          | Managed, Starter                  | —                                                                                                  | —                                                            |

### The backend

- **Migrations, then start.** Production runs `npm run migration:run` as Render's pre-deploy
  command, on a separate instance after the build and before the new instance starts, and then
  starts with `NODE_OPTIONS=--max-old-space-size=384 npm run start:prod` (both as in
  `render/production.yaml`, and read back from Render on 2 December 2026). The effect is what
  `start:render` (`npm run migration:run && npm run start:prod`) gives elsewhere: every deploy runs
  the build's pending migrations before the API starts. If the pre-deploy command fails or runs
  past Render's 30 minutes, the whole deploy fails and the previous one keeps serving. Render's
  documentation does not say whether a rollback runs the pre-deploy command again. Against a newer
  database it would find nothing to do in any case.
- **Then the restore check.** `main.ts` runs `RestoreCheckService.run()` after the application is
  built and before `app.init()`, so nothing listens — no route, socket, queue worker or scheduled
  job — until the four ledgers have been compared with the database. While the quarantine bucket
  or the database cannot be reached it retries, doubling from 1 second to 60, for as long as it
  takes. See [Restore](restore.md#what-the-boot-does-by-itself).
- **Health check `/health/ready`.** A database ping. Because the server does not listen until the
  restore check has finished, a deploy whose check cannot finish never goes healthy, and the
  previous instance keeps serving. See [Readiness and heartbeats](readiness-and-heartbeats.md).
- **Plan: 512 MB, with the heap capped at 384 MiB** (FC-044). Set
  `NODE_OPTIONS=--max-old-space-size=384` in the start command, not as an environment variable,
  which Render would give the build too, and `nest build` needs more than 384 MB. Uncapped, Node let
  the heap grow to 775 MiB after the launch load's longest replay and the process to about 1 GB;
  capped, every load scenario still passed with the heap at most 322 MiB and about 550 MiB resident
  on Windows. The resident set on Render's Linux is measured in FC-052; FC-044's acceptance
  evidence, kept with the Fleet Community plans, has the load figures.
- **Instances.** One, with auto-scaling off ([Infrastructure](../infrastructure.md#scaling-configuration)).
  More are safe: the restore check and the alert cron each hold a PostgreSQL advisory lock, and
  chat's socket.io traffic goes through the Redis adapter.
- **Deploys.** The service is `sto-info-backend`, in Frankfurt, and deploys automatically on each
  commit to the `production` branch (read from Render on 2 December 2026).

### The file scan worker

Declared in the worker's `render/production.yaml`; the reasons are in ADR-0020 and the worker's
[infrastructure documentation](../../../sto-info-file-scan-worker/docs/infrastructure.md).

- **Docker**, because `clamd` lives in the image. The signature database is baked in at build time,
  so `clamd` answers about seven seconds after the container starts.
- **Region Frankfurt**, to keep uploaded roster material in the EU.
- **Plan: `standard`, the smallest with 2 GB of memory.** `render/production.yaml` names it. Measured
  peaks are about 1,068 MiB through a signature reload, with `ConcurrentDatabaseReload no`; see
  [Scanner signatures](scanner-signatures.md#reloads-and-memory).
- **One instance.** `render/production.yaml` sets no count. Several can run at once safely — an attempt is
  claimed by one statement against a unique constraint — but each holds its own copy of the
  signature database.
- **No disk.** Bytes are streamed from the quarantine bucket to `clamd` and never written down.
- **`branch: production`, `autoDeploy: false`.** The worker is deployed by hand, after the backend.
- **Environment.** `render/production.yaml` fixes `FILE_SCAN_SCHEMA_VERSION` 2, `DB_SCHEMA` `sto_info_worker`,
  `TYPEORM_SYNCHRONIZE` false, `SCAN_CONCURRENCY` 1, `CLAMAV_HOST` 127.0.0.1, `CLAMAV_PORT` 3310,
  `CLAMAV_MAX_DEFINITION_AGE_HOURS` 48, `CLAMAV_HEALTH_POLL_MS` 30000, `SCAN_UNHEALTHY_RETRY_MS`
  60000, `WORKER_HEARTBEAT_INTERVAL_MS` 30000 and `STRANDED_VERDICT_RESEND_INTERVAL_MS` 600000. The
  rest (`AWS_*`, `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_QUARANTINE_BUCKET_NAME`, `REDIS_URL`,
  `DB_*` and `BACKEND_DB_ROLE`) are set in the dashboard.

### PostgreSQL and Redis

One PostgreSQL instance serves both applications: the backend owns `sto_info_app`, the worker owns
`sto_info_worker`, and each has its own role. The worker's role has no rights in the backend's
schema beyond the foreign key into `file_asset`; the backend's role reads only the worker's
`scan_usage`, `scan_engine_status` and `worker_heartbeat_status` views. See
[Database](../database.md#a-second-schema-owned-by-the-file-scan-worker).

Redis holds rate limiting, the BullMQ queues and chat's socket.io adapter. It is load-bearing for
file safety: while it is down no upload can be scanned, so none is published.
[Infrastructure](../infrastructure.md#redis-service-configuration) has the plan.

### Staging: tribble

A third environment, for the Fleet Community branch whole:
`tribble.startrekonline.info` and `tribble-api.startrekonline.info`, described by
`render/staging.yaml` in each repository. Its plans are Development's, except that its backend is
on starter, since the workspace's 750 free instance hours a month are nearly spent by Development's
backend alone, and its Key Value instance is on the smallest paid plan, a workspace being allowed
one free instance. Each
repository also carries `render/development.yaml` and `render/production.yaml`, recording those
projects' services as they run, so that a Blueprint instance per project and branch can take them
over; a value the file does not assert is `sync: false`, and a sync leaves it alone. The backend's
blueprint declares the
PostgreSQL instance (`sto_info_app_tribble`, PostgreSQL 18) and the Key Value instance; the
worker's entry and the frontend's blueprint set what they cannot link to by hand. `NODE_ENV` is
`staging`, so uploads land under `staging/` in the shared buckets, and `APP_FRONTEND_URL` lets
the site through CORS and the chat socket. Staging has its own AWS secrets, with their own
`dbPassword` (the password Render generated) and `cloudflareOriginVerifySecret`, and needs the
same Cloudflare work as Development: a Transform Rule on `tribble-api.`, the CDN hostname, and
the worker's role in the new database with the grants below.

## Deploy order

0. **Once, before the worker's first deploy: grant its role what its foreign key needs.** Nothing
   in either repository's migrations makes this grant, because neither knows the other's role. As
   the database owner:

   ```sql
   GRANT USAGE ON SCHEMA sto_info_app TO <worker role>;
   GRANT REFERENCES ON sto_info_app.file_asset TO <worker role>;
   ```

   Nothing else in `sto_info_app`: the worker does not read the registry and must not write it.
   Without the grant, the worker's first migration fails and its container stops.

   **Check that the `sto_info_worker` schema does not exist yet.** The worker's first migration
   creates it with `CREATE SCHEMA IF NOT EXISTS`, so it belongs to the worker's role. A schema
   that is already there is skipped. If any other role owns it, even empty, the worker cannot
   create its `_migrations` table: its log shows `permission denied for schema sto_info_worker`,
   and `migrate` exits 1 and stops the container on every start. The worker's role cannot take
   the schema over, because the database owner on Render is not a superuser and so cannot hand
   it across with `ALTER SCHEMA … OWNER TO`. As the database owner, check:

   ```sql
   SELECT pg_get_userbyid(nspowner) AS owner,
          (SELECT count(*) FROM pg_class WHERE relnamespace = n.oid) AS objects
     FROM pg_namespace n
    WHERE nspname = 'sto_info_worker';
   ```

   No row is what you want. If the schema belongs to another role and holds nothing, drop it
   (`DROP SCHEMA sto_info_worker;` refuses if anything is inside), then deploy the worker again.
   This happened in production on 2 December 2026, with the schema owned by the backend's role.

1. **The backend first.** Its migrations must run before the worker's, because the worker's
   `file_scan_attempt` has a foreign key into `sto_info_app.file_asset`. The failure the other way
   round is loud: the worker's migration does not apply and its container stops.
2. **Wait for the backend to go live.** Its log shows `[reconcile] Restore check finished - …`
   before it listens.
3. **Then the worker**, by hand (`autoDeploy: false`). Its `migrate` oneshot runs its migrations;
   if they fail, the container stops rather than running a worker that cannot work.
4. **Check the heartbeat.** Scan Diagnostics shows the new worker process, `PAUSED` with
   `SCANNER_NOT_ASKED` or `SCANNER_UNREACHABLE` while `clamd` loads its database, then `RUNNING`.
   The old process's last row says `STOPPING`. See
   [Readiness and heartbeats](readiness-and-heartbeats.md).

## Secrets

Each service names its secret in `AWS_SECRET_NAME` and reads it with the two AWS keys Render
holds, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. Those two, per service, are the only
credentials in Render's environment: there is no `DB_PASSWORD` anywhere. Locally both applications
share `sto_info_app_local_dev`. Production's backend reads `sto_info_app_prod`. The production worker
has a secret of its own, read by its own IAM user, which may only call `GetSecretValue` on that one
secret (FC-059). Its name is whatever the worker's `AWS_SECRET_NAME` holds on Render.

Never paste a value into a ticket, a log, a chat or this repository. The shapes below are key names
only. How keys are rotated and revoked is in
[Security](../security.md#secrets-management-policy-silvergold).

### What the backend reads

From the code (`SecretsService.getSecret` callers), as of FC-042:

| Key                                                               | Read by                                                             | Without it                                                                         |
| ----------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `jwtSecret`                                                       | Authentication                                                      | Nobody can sign in                                                                 |
| `dbPassword`                                                      | `config/typeorm.config.ts`                                          | No database                                                                        |
| `sesEmailHmacSecret`                                              | The SES webhook, to hash recipient addresses                        | Addresses are hashed with an empty key, with a warning                             |
| `cloudflareImagesAccountId`                                       | `ImageUploadsService`                                               | No picture publishing                                                              |
| `cloudflareImagesGatedApiKey`                                     | `ImageUploadsService`: publishes, signs, lists and deletes pictures | **Refuses to start**                                                               |
| `cloudflareR2GatedAccessKey`, `cloudflareR2GatedSecret`           | The public R2 bucket's client (legacy Character portraits)          | **Refuses to start**                                                               |
| `cloudflareR2QuarantineAccessKey`, `cloudflareR2QuarantineSecret` | The quarantine bucket: uploads and the four ledgers                 | Uploads fail; the restore check retries for ever                                   |
| `cloudflareR2ExportsAccessKey`, `cloudflareR2ExportsSecret`       | The exports bucket: chat transcripts (FC-035)                       | Transcripts fail                                                                   |
| `rosterErasureKey`                                                | Roster erasure's HMAC (FC-038)                                      | Erasure and preview answer 503; once anybody is erased, roster uploads are refused |
| `cloudflareImagesSigningKey`                                      | Signed picture addresses (FC-040)                                   | Nothing is signed; new pictures go up public                                       |

The three `Gated` keys are required at boot: `ImageUploadsService` names every missing one and the
API does not start. They replaced `cloudflareImagesApiKey`, `cloudflareR2AccessKey` and
`cloudflareR2Secret`, which are **no longer read** — they are what a build from before FC-012
reads, and retiring them is half of what stops such a build publishing unscanned uploads. See
[Rollback](rollback.md#retiring-the-old-credentials-at-release). `cloudmersiveApiKey` is no longer
read either.

**Still to add to production before the Fleet Community v1 release**:

- `cloudflareR2ExportsAccessKey` and `cloudflareR2ExportsSecret`;
- `rosterErasureKey` — a long random string, kept for good: without it the suppression list
  cannot be matched;
- `cloudflareImagesSigningKey`, from Cloudflare's R2 and Images › Images › Keys;
- the three renamed keys, `cloudflareImagesGatedApiKey`, `cloudflareR2GatedAccessKey` and
  `cloudflareR2GatedSecret`, holding **new** tokens.

[Environment variables](../environment-variables.md#aws-secrets-manager-secret-shape) has the full
shape.

### What the worker reads

Exactly three keys: `dbPassword` (its own role's), `cloudflareR2QuarantineReadKey` and
`cloudflareR2QuarantineReadSecret` — a token that may only read the quarantine bucket. One bucket
serves every environment, so **every quarantine credential is a production credential**, whichever
environment issued it. See the worker's
[environment variables](../../../sto-info-file-scan-worker/docs/environment-variables.md#aws-secrets-manager).

## Connection budgets

The backend's deploy starts the new instance before the old one stops, and the old one keeps
serving until the new one is healthy. The worker's overlaps the same way. Render's zero-downtime
deploy covers background workers as well as web services. It starts the new instance, sends the old
one `SIGTERM` 60 seconds after the new one is live, and sends `SIGKILL` if the old one has not
exited after the shutdown delay (30 seconds by default). A persistent disk would turn this off, but
neither service has one ([Render: deploys](https://render.com/docs/deploys)). For the length of a
deploy, then, a service holds its connections twice. Plan for that peak, not the steady state.

### Redis

Measured locally on 28 September 2026 ([Infrastructure](../infrastructure.md#redis-service-configuration)):

| Holder                                      | Connections                                                                                                                 |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Each backend instance                       | About 14: one for rate limiting, about ten for BullMQ's queues and workers, two for the chat adapter, one for chat presence |
| Each worker instance                        | About 4                                                                                                                     |
| One backend and one worker, both mid-deploy | About 36                                                                                                                    |

The Starter plan allows 250. The failed-jobs list and the operations alerts use the queues the
application already holds and open no connections of their own.

### PostgreSQL

Neither application sets a pool size: `config/typeorm.config.ts` passes no `poolSize` or `extra`,
and nor does the worker's. So node-postgres's default applies, **at most 10 connections per
DataSource**, opened as needed.

| Holder                                      | DataSources                                                                                                                                       | Connections at most                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Each backend instance                       | One (`TypeOrmModule.forRootAsync` in `app.module.ts`)                                                                                             | 10. The restore check and the alert run each hold one of them for their advisory lock while they work |
| Each worker instance                        | One (`app.module.ts`)                                                                                                                             | 10                                                                                                    |
| The backend's pre-deploy `migration:run`    | Two in turn, in a separate process that exits before the API starts: a bootstrap one that creates the schema if absent, then the migration runner | A couple, briefly, while the old instance is still serving                                            |
| The worker's `migrate` oneshot              | The same pattern                                                                                                                                  | A couple, briefly                                                                                     |
| One backend and one worker, both mid-deploy |                                                                                                                                                   | About 44                                                                                              |

Add one for each person connected with `psql`, and 10 for any script that starts its own
application context against the database (`scripts/replay-fleet-rosters.ts` does). Each further
backend instance adds 10, and 10 more while it deploys.

Production's `max_connections` is 103, with 3 of them kept for superusers, so 100 are left for
the two applications' roles. Neither `sto_info_app_prod_user` nor `sto_info_worker` has a limit of
its own. The peak above, about 44, leaves more than half spare. On 2 December 2026, with only the
backend running, 5 were in use. If the budget ever gets too tight, the fix is a `poolSize` in both
applications' TypeORM options, not a larger plan by default.

## Confirmed on Render

Read from the live account through Render's API and its billing page, and from Render's documentation, on
2 December 2026 (FC-059, [#1471](https://app.shortcut.com/startrekonlineinfo/story/1471)).

| Fact                       | Production                                                                                                                                                                                                                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL                 | `sto_info_app_prod` (`dpg-cv30odqj1k6c739qlpug-a`), PostgreSQL 18, plan `basic_256mb` (0.1 CPU, 256 MB), Frankfurt. No high availability, no read replicas, no connection pooler                                                                                                                                                   |
| Its disk                   | 1 GB, with disk autoscaling **off**. The database was 68 MB                                                                                                                                                                                                                                                                        |
| Its connection limit       | `max_connections` 103, of which 3 are kept for superusers: see [PostgreSQL](#postgresql) above                                                                                                                                                                                                                                     |
| Point-in-time recovery     | Render backs up every paid instance continuously. The workspace is on the **Pro** plan, so the window is the **past 7 days** (it would be 3 on Hobby). A recovery cannot target the last ten minutes. It makes a **new** instance and leaves the original in place ([Render: backups](https://render.com/docs/postgresql-backups)) |
| Logical backups            | None are taken automatically. Exports are made on demand from the database's Recovery page, and Render keeps each for 7 days whatever the workspace plan                                                                                                                                                                           |
| Backend                    | `sto-info-backend` (`srv-ctppvgqj1k6c739m17i0`), web service, Node, plan `starter` (0.5 CPU, 512 MB), Frankfurt, one instance, health check `/health/ready`, auto-deploy on commit to `production`                                                                                                                                 |
| File scan worker           | `sto-info-file-scan-worker` (`srv-dc7p8ctg1s2s73fmntbg`), background worker, Docker, plan `standard` (1 CPU, 2 GB), Frankfurt, one instance, no auto-deploy, branch `production`                                                                                                                                                   |
| Key Value                  | `sto-info-redis-rate-limiting` (`red-d5kiis3e5dus73aatql0`), Valkey 8.1.4, plan `starter`, Frankfurt, `maxmemoryPolicy` `noeviction`, persistence `journal_snapshot`                                                                                                                                                               |
| Regions                    | All four are in Frankfurt, so the worker and the backend reach PostgreSQL and Key Value on Render's private network                                                                                                                                                                                                                |
| Secrets                    | The backend reads `sto_info_app_prod`. The worker reads a secret of its own: see [Secrets](#secrets)                                                                                                                                                                                                                               |
| Worker deploys             | Overlap old and new instances like the backend's: see [Connection budgets](#connection-budgets)                                                                                                                                                                                                                                    |
| A fresh signature download | **Manual Deploy › Clear build cache & deploy** on the worker's Deploys page                                                                                                                                                                                                                                                        |

### Still open

- **The 1 GB disk with autoscaling off.** The database is far from full. Turning on disk
  autoscaling, or an alert on disk use, would stop a full disk from making the database read-only.
- **The backend on 512 MB with `NODE_OPTIONS=--max-old-space-size=384`** (FC-044). The cap is set.
  Next, run the launch load against Render and confirm the resident set stays inside the plan
  through a long replay and the chat peak. If it does not, move to the next plan up and leave the
  cap unchanged. This belongs to the release rehearsals.
- **Only what comes through Cloudflare is served** (FC-044). Production's
  `cloudflareOriginVerifySecret` and the Transform Rule on `api.startrekonline.info` are in place
  (FC-059). Once the release is deployed, check that:
  - the site, sign-in and chat's socket work through Cloudflare;
  - a request straight to the origin is refused `403`, while `/health/ready` still answers.

  Then switch off the service's `onrender.com` subdomain, which was still on on 2 December 2026.
  The backend refuses to start without the secret. See
  [Infrastructure: origin proxy trust](../infrastructure.md#origin-proxy-trust).
