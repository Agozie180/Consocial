# Hosted setup

Consocial is deployed at https://consocial-eight.vercel.app. Production uses
Supabase PostgreSQL and a private Supabase Storage bucket, with migrations through
application migration 43. The production migration was verified on November 7, 2026. The original Neon database and a local dump are retained for rollback;
Neon billing has not been cancelled.
Provider credentials and auth configuration belong in deployment settings or the
framework's scoped connection vault. Never commit them.

## Private file storage

Hosted campaign attachments and uploaded brand assets use the private
`consocial-files` bucket. Files saved on the Supabase preview remained readable
after the production deployment. Anonymous requests return 401; a different
account receives 403. Pasted briefs and Pexels compositions do not require uploads.

Use the existing Agent-Native storage setup in Settings to connect Builder or an
S3-compatible bucket. Prefer a connection already owned by the workspace. Keep
the bucket private when using S3/R2 for campaign originals. The framework provides
scoped private-blob handles and encrypted AttachmentRefs; Consocial does not need
a second upload credential form or database blob table.

For a deployment-owned private bucket shared by the app's accounts, enable
`AGENT_NATIVE_HOSTED_STORAGE_ENABLED=true` and set
`AGENT_NATIVE_HOSTED_STORAGE_ENDPOINT`, `AGENT_NATIVE_HOSTED_STORAGE_BUCKET`,
`AGENT_NATIVE_HOSTED_STORAGE_REGION`, `AGENT_NATIVE_HOSTED_STORAGE_ACCESS_KEY_ID`,
and `AGENT_NATIVE_HOSTED_STORAGE_SECRET_ACCESS_KEY` in deployment settings.
Set `AGENT_NATIVE_PRIVATE_BLOB_PUBLIC_UPLOAD_FALLBACK=false` so a missing private
provider fails explicitly instead of storing an expiring public-upload URL.

The inherited Assets adapter separately uses `S3_ENDPOINT`, `S3_BUCKET`,
`S3_REGION`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`; point these at the same
private bucket. Core's scoped credential resolver does not generally use these
deployment credentials for authenticated hosted accounts. Configuring only the
five `S3_*` values can therefore send campaign attachments through the encrypted
public-upload fallback, which saves the adapter's 30-minute signed URL. Such
attachments can initially download successfully and fail after the URL expires.

Use a stable framework secret-encryption key
across deployments so saved AttachmentRefs remain readable. Follow the installed
Core storage documentation when configuring encryption rather than inventing a
new app-specific key format.

### Supabase database and files

Supabase offers a [Free plan](https://supabase.com/pricing) with usage limits for
PostgreSQL and Storage. The Consocial project was created on that plan; confirm
the current allowance in the provider dashboard before increasing usage.
The installed framework requires PostgreSQL and does not accept a Turso/libSQL
URL. Moving only campaign tables to Turso would leave the framework database
dependency in place.

Use the Supabase **transaction pooler on port 6543 for `DATABASE_URL`**. Keep
`DATABASE_URL_UNPOOLED` on the separate session/direct connection used for release
migrations. Using session mode (5432) for Vercel runtime traffic exhausted its
15-client session pool and caused authentication, agent and settings requests to
fail. The transaction runtime passed sign-in, provider actions, and 18 concurrent
authenticated reads on the November 7 failure-audit preview. Core already disables
prepared statements for Supabase poolers; do not add a second connection layer.
Set `DB_OP_TIMEOUT_MS=20000` in Vercel's deployment environment: the default eight-second operation
deadline caused pooled reads to time out during a hosted session refresh. A
longer deadline alone did not fix the later connection stalls. The runtime check
pins the actual signed session in every request's Cookie header without its
optional five-minute cache; a one-time removal can be undone by `Set-Cookie`.
It exercises sustained concurrent and batched reads and reconnection after the
serverless SQL connection's 20-second idle timeout.

Keep Vercel **Fluid compute disabled** for this project. Core 0.223.0 fixes the
serverless PostgreSQL pool maximum at one connection, while Fluid can execute
many authenticated requests concurrently inside one warm process. In live
campaign generation that combination queued Better Auth, application-state and
agent-run reads behind the same connection until they hit the 20-second timeout.
Standard request isolation passed the creation, revision, export and sustained
session checks. Apply the project setting before deploying:

```sh
vercel project update consocial --fluid-compute off --yes --scope agozie180s-projects
```

Do not replace this hosting boundary with per-request SQL health probes: those
probes also compete for the one connection and made the concurrent page-load
burst less reliable.

An earlier failure-audit preview explicitly tested
`AGENT_NATIVE_SYNC_EVENTS_DISABLE=1` in Vercel's **Preview** environment. Core
0.223.0's built-in fallback avoided detached `sync_events` writes and used
persisted action/application-state/settings markers for polling, but a normal
agent run still reproduced database/session timeouts. The experiment was removed
before the final normal-sync verification and was never applied to production.
Do not use it as a connection remedy: it also removes durable sync replay and the
hosted Realtime Sync Gateway.
Read [failure-audit.md](failure-audit.md) for the latest verification status.

Do not try to fix this by increasing `AGENT_NATIVE_DB_POOL_MAX`: the installed
serverless implementation fixes its pool maximum at one, despite broader pool
configuration guidance in the bundled documentation. No framework package or
database client has been patched.

The database password and storage credentials are separate. For
files, create a private bucket and copy the endpoint, region and S3 access keys
from the project's Storage settings into both sets of variables above. Retain
the full endpoint path (usually `/storage/v1/s3`). Both private campaign blobs
and the asset adapter include that path in their signed requests. Leave the
public base URL unset for a private bucket.

Before changing the live database, back up the Neon database, restore its app
and framework tables into the new PostgreSQL project, and compare row counts
and campaign revisions. Preserve the existing auth and secret-encryption keys.
Verify sign-in, saved campaigns, agent edits and private uploads on a preview
using the new database before switching production. Retain Neon until the new
deployment and rollback have been checked. Only then disconnect any billed
Neon resource; changing `DATABASE_URL` alone does not cancel its billing.

After connecting storage, test through normal application actions:

1. Upload a small text brief and screenshot to a new private test campaign.
2. Reload and read their metadata/text through `get-campaign`.
3. Open the screenshot with `read-campaign-attachment` and download both originals.
4. Recheck after a fresh deployment; the files must survive server restarts.
5. Verify that an unsigned request and a different account cannot read them.
6. Upload a permitted brand logo, apply it as an exact overlay, and export it.

The local development provider only runs without `DATABASE_URL` and in development
mode. Its files live in `data/campaign-files`; retain that directory together with
`data/pglite`. It is intentionally not used by Vercel.

## Release checks

Run `pnpm typecheck`, `pnpm test`, `pnpm agent-native:doctor`, and `pnpm build`.
Apply new release migrations explicitly with `pnpm migrate:production`; this
finishing change does not add a schema migration. Set
`AGENT_NATIVE_RELEASE_MIGRATIONS=true` on the deployed environments after the
release migration succeeds. This prevents request startup from running the
migration pipeline again; a startup migration timeout was observed closing a
pool used by later sign-in requests on the Supabase preview.
Vercel uses Node 24, pnpm 9 and
the frozen lockfile. Keep any local server terminal stopped after verification.

Exercise the authenticated deployed runtime as well as the build. With a private
Playwright storage-state file, run:

```sh
node scripts/qa-runtime-connectivity.mjs https://your-deployment.example --storage-state .tmp/session.private.json
node scripts/qa-page-load.mjs https://your-deployment.example --storage-state .tmp/session.private.json
node scripts/qa-campaign-agent.mjs https://your-deployment.example --storage-state .tmp/session.private.json --with-x --start-delay-ms 15000
node scripts/qa-campaign-revision.mjs https://your-deployment.example --storage-state .tmp/session.private.json --campaign <private-qa-campaign-id>
```

Also run the longer read-only session check. It keeps checking the database
after responses refresh the login cache:

```sh
node scripts/qa-runtime-connectivity.mjs https://your-deployment.example --storage-state .tmp/session.private.json --session-only --session-rounds 80 --report .tmp/session-stability.json
```

Run an ordinary creation-to-export workflow without that extra polling as well.
Continuous session traffic can keep serverless instances active and hide a
failure after the normal agent lifecycle. Passing the stress check alone does
not establish recovery after an idle period or completed chat.

The creation check fails on unfinished creative state, false completion, browser
errors, authentication failures, and a missing real photo. The revision check
verifies the displayed saved copy, manual edits, locks, poll delivery, stale-copy
export blocking, and the actual PNG/text downloads after a reload. It checks
caption pixels in reaction PNGs; also visually inspect both captions in the
downloaded image. Exported captions use bundled font outlines, while the
browser's canvas retains editable text.

These checks use the configured provider connections and create labelled private
QA drafts. They never publish or submit an entry. Keep session files and reports
under ignored `.tmp/`. Protected previews require the Vercel CLI's authorized
protection bypass cookie in that session; never disable protection for a test.

The final normal-sync audit preview passed creation through export, revision and
reload, followed by 40 sustained uncached session reads, 18 concurrent reads,
batched reads, and idle-connection recovery. A November 13 refresh passed the
page-load/reload regression and the same authenticated runtime checks. Production
still requires an explicit deployment of the verified source revision.

Pexels searches use scoped user/organization credentials first. This standalone
app may use its deployment-owned `PEXELS_API_KEY` for the public stock catalog.
That fallback is unavailable to anonymous or synthetic runs and workspace apps;
a credential-store failure remains a retryable failure, not a missing-key prompt.
Google model credentials continue through the framework's configured engine.

`agent-native.config.ts` disables the generic first-run connection wizard for
this service-provisioned standalone app. The wizard otherwise blocks a new
account's campaign page with another provider setup despite working deployment
credentials. Personal connections and model configuration remain in Settings;
the shared engine readiness checks still report a genuinely missing connection.
