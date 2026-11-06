# Hosted setup

Consocial is deployed at https://consocial-eight.vercel.app. The production
database uses Neon PostgreSQL, with migrations through application migration 43.
Provider credentials and auth configuration belong in deployment settings or the
framework's scoped connection vault. Never commit them.

## Remaining file-storage connection

The hosted deployment currently has no durable object-storage provider. Pasted
briefs, Pexels compositions and generated image/copy downloads do not require
uploaded-file storage. Campaign attachments and uploaded brand assets do.

Use the existing Agent-Native storage setup in Settings to connect Builder or an
S3-compatible bucket. Prefer a connection already owned by the workspace. Keep
the bucket private when using S3/R2 for campaign originals. The framework provides
scoped private-blob handles and encrypted AttachmentRefs; Consocial does not need
a second upload credential form or database blob table.

For a deployment-owned S3-compatible bucket, Core recognizes `S3_ENDPOINT`,
`S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`.
The inherited Assets adapter also recognizes these names. A public base URL is
optional for the private provider. Use a stable framework secret-encryption key
across deployments so saved AttachmentRefs remain readable. Follow the installed
Core storage documentation when configuring encryption rather than inventing a
new app-specific key format.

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
finishing change does not add a schema migration. Vercel uses Node 24, pnpm 9 and
the frozen lockfile. Keep any local server terminal stopped after verification.
