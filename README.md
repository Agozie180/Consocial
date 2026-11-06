# Consocial

A shared creative studio for contest participants and brand teams. Turn a brief
into sourced requirements, three meme concepts, an editable composition, and a
downloadable PNG with post copy and a delivery checklist.

## Run locally

Requires Node 24 and pnpm 9.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open **http://localhost:8100/projects** and choose **Continue as local dev**.
The development server binds to this computer only. Local data persists in
`data/pglite`; keep that directory when restarting.

Configure Pexels and a funded model provider through the framework's Settings.
For a trusted self-hosted development installation, the same scoped credential
resolver supports keys from an ignored `.env` file; see `.env.example`. Never
commit keys or QA browser sessions.

## What is implemented

- Contest and brand intake from pasted posts, public HTTPS links, files, drag-and-drop,
  and clipboard screenshots. A file alone can start a campaign.
- Private source originals, document text extraction, and screenshots the agent can
  inspect with vision. Add more evidence from the studio's Sources tab.
- Editable briefs with source references, exact wording, explicit unknowns,
  deadlines, and AI-policy status.
- Three concept slots and reaction, comparison, and poster layouts.
- Live Pexels search with photographer attribution and source links.
- Editable text, position, alignment, font size, color, shade, and aspect ratio.
- Existing brand libraries and exact logo overlays with access checks.
- Shared UI/agent actions backed by SQL, optimistic concurrency, text and visual
  locks, immutable revisions, restore, and approval of an exact revision.
- A warning before leaving unsaved edits.
- Authenticated PNG and copy/checklist downloads from a saved revision.
- Deterministic checks for required strings, overflow, missing visuals, unknown
  policy, closed contests, video-only paths, and remaining external tasks.

The nine supplied research examples appear in the project page. JoobEscrow and
the fictional Monday Club have clearly labelled, pre-authored samples. These
are examples, not live agent output. Source snapshots are dated November 4, 2026.

## Agent workflow

The existing Agent-Native chat receives the campaign ID and selected layer.
`.agents/skills/consocial-studio/SKILL.md` guides research, concept development,
Pexels selection, composition, and revisions. UI controls and chat use the same
typed actions, permissions, and database; there is no separate mock AI pipeline.

**Configured agent (November 6, 2026):** Gemini through `@ai-sdk/google`, using
the explicit model `gemini-3.1-flash-lite`. Both a direct generation request and
the app's scoped engine connection test passed with the supplied free-account
key. Configure `GOOGLE_GENERATIVE_AI_API_KEY`, `AGENT_ENGINE=ai-sdk:google`, and
`AGENT_MODEL=gemini-3.1-flash-lite`. Free-account quotas and model availability
still apply. The model is also selectable through the shared Model settings.

The optional OpenAI-compatible adapter remains available for endpoints that
authorize app access. Set `OPENAI_API_MODE=responses` when that endpoint uses
Responses. Model discovery alone does not establish generation access.

## Verification

November 5, 2026: **452 tests across 81 files passed**, typechecking passed,
and the production bundle built successfully. Framework doctor reported no
blocking findings and three inherited access-review warnings. Headless checks
passed for both sample modes, real Pexels search, saved edits, locks, approval,
restore, download buttons, unsaved navigation, mobile layout, and rejection of
unsigned campaign/export requests.
The upload checks cover document parsing, signature and expansion limits, private
attachment scope, concurrent source budgets, file-only creation, clipboard paste,
source persistence, original downloads, and mobile layout.

```sh
pnpm typecheck
pnpm test
pnpm agent-native:doctor
pnpm build
```

Headless browser checks, with the development server running:

```sh
node scripts/inspect-browser.mjs
node scripts/qa-consocial.mjs
node scripts/qa-campaign-intake.mjs
node scripts/check-engine.mjs
```

The browser scripts never open a visible window. They create local sample
campaigns and save screenshots, downloads, and a sensitive local session under
ignored `.tmp/`. The smoke check exercises editing, reload persistence, locks,
live Pexels search, approval invalidation, restore, and PNG/text export. The
database tests exercise competing writes and immutable history.

## Limits and deployment

- X/Twitter link retrieval is not configured. Links remain attached to the evidence;
  paste the announcement/replies or upload screenshots. The agent's vision tool
  opens screenshots when a funded, vision-capable model is connected.
- Uploads support PNG, JPG, WebP, PDF, DOCX, TXT and Markdown, up to 8 MB per
  file and six files per intake. A campaign has a twelve-source limit. Document
  text previews are limited to 18,000 characters. For scanned PDFs, upload screenshots
  of the relevant pages or paste their text. Originals remain downloadable.
- This studio exports static images. Pexels stock photos do not substitute for
  an exact mascot or an approved character reference.
- Exports retrieve the selected Pexels image again; photo availability and the
  network can affect export. The composition and selected photo metadata remain
  saved even when a download fails.
- Team permissions use framework sharing. Multi-user team review has not yet
  been exercised with separate real accounts.
- Most of the new studio copy is English; full localization remains future work.
- Nothing posts to social media, submits an entry, or verifies external tasks.

The production bundle compiles, but deployment requires a persistent PostgreSQL
`DATABASE_URL`, a strong `BETTER_AUTH_SECRET`, appropriate app URL/auth settings,
and production media storage for uploaded brand assets. Campaign attachments use
the core AttachmentRef/private-blob contract; configure a durable private provider
and a stable encryption key for production. The app's development-only provider
stores private files under ignored `data/campaign-files` and is disabled with
`DATABASE_URL` or production mode. Keep those files with your local PGlite data.
Development PGlite and
local dev sign-in are not a hosted production setup. Apply release migrations
with `pnpm migrate:production` using the production configuration.

Vercel uses the committed `vercel.json`, Node 24, and pnpm 9 with the frozen
lockfile. Configure provider credentials in the deployment environment; set
`OPENAI_API_MODE=responses` only when the compatible endpoint uses that protocol.
For Vercel Hobby, set `AGENT_NATIVE_VERCEL_CRON_SCHEDULE=0 9 * * *` and a
`CRON_SECRET`; the daily schedule limits automatic background-job recovery.
Release migrations have been applied through app migration 43 on the configured
production database. Database, auth, model access, and durable upload storage are
separate deployment requirements.

## Foundation and attribution

Consocial extends the Agent-Native **Assets** scaffold, Core `0.223.0`, Toolkit,
and Creative Context. It reuses framework authentication, chat, shared actions,
SQL integration, permissions, asset libraries, and related UI. The Consocial
campaign model, research workflow, meme editor, checks, and export path are
app-owned additions. See the existing license files for inherited code terms.

Photos are supplied by [Pexels](https://www.pexels.com/), with the selected
photographer credited in the studio and delivery package. The sample photograph
is by [SHVETS production](https://www.pexels.com/photo/a-man-throwing-white-papers-9052797/).
