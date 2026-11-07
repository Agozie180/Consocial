# Hosted setup

Consocial is deployed at https://consocial-eight.vercel.app. Production uses
Supabase PostgreSQL and a private Supabase Storage bucket, with migrations through
application migration 43. The production migration was verified on November 7,
2026. The original Neon database and a local dump are retained for rollback;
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

This project's verified Supabase connection uses the session pooler on port 5432
for both `DATABASE_URL` and `DATABASE_URL_UNPOOLED`. The transaction-pooler path
on port 6543 failed the hosted signup check. The database password and storage
credentials are separate. For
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
