# Consocial — a meme that understands the assignment

**People and the agent edit the same sourced meme. Locked text and exact-revision
approval are enforced by the shared actions.**

[![Verify Consocial](https://github.com/Agozie180/Consocial/actions/workflows/verify.yml/badge.svg)](https://github.com/Agozie180/Consocial/actions/workflows/verify.yml)

| Try it | Inspect it | Record it |
| --- | --- | --- |
| [Live studio](https://consocial-eight.vercel.app/projects) · sign-in required | [Verification & audit](docs/verification.md) | [90-second Clips demo guide](docs/demo.md) · recording pending |

Built for the [Builder Agent-Native Hackathon](https://www.builder.io/hackathon),
with a $10,000 total ranked prize pool. [Rubric and submission preparation](docs/hackathon.md).
No entry has been submitted and no award is claimed.

Contest participants lose time untangling requirements; brand teams lose context
when a generated image becomes a flat file. Consocial carries the brief, evidence,
three concepts, editable photo/character composition, human edits, and delivery copy through one
shared studio. The user can edit directly or ask the agent to revise the same work.

## Try the complete workflow

Open the live studio and sign in, or run locally below. Choose **Monday Club** for
a clearly labelled fictional sample that needs no model or Pexels search key.
Edit a caption, save it, lock the layer, inspect Review, and export PNG plus copy.
Sample photo downloads still need an internet connection.

With the configured agent, start a brand campaign with this brief:

> Fictional coffee brand Quiet Hours, for remote workers. Make a dry, relatable
> meme about a meeting that could have been an email. Use real office photography,
> include #QuietHours in post copy, and make no product-performance claims.

Then edit and lock a text layer, and ask:

> Change only the background photo. Preserve every text layer and all locks.

The existing wording is preserved and marked for review when the design changes.
Use **Update copy with agent**, or edit/check the caption and alt text before exporting.
For a researched product example, see the [new live-run evidence](docs/audit-improvements.md).

## How it works

```mermaid
flowchart LR
  Brief[Brief / URLs / attachments] --> Sources[Campaign-scoped evidence]
  Sources --> Studio[Shared creative studio]
  Human[Direct edits] --> Actions[Typed Agent-Native actions]
  Agent[Agent-Native chat / Gemini] --> Actions
  Actions <--> SQL[SQL campaigns + immutable revisions]
  SQL <--> Studio
  Pexels[Pexels photos + attribution] --> Studio
  Studio --> Review[Completion checks + exact-version review]
  Review --> Export[PNG + caption / alt text / checklist]
```

| Mechanism | Where it is enforced |
| --- | --- |
| A stale agent write cannot silently replace a newer human edit | `update-campaign` and a transactional `expectedVersion` comparison |
| Locked text cannot be replaced or deleted in an edit, even if that edit also unlocks it | Shared `assertUnlocked` validation; separate unlock requests require human approval |
| Approval belongs to the reviewed version | Explicit human decision and `approvedVersion`; a later edit makes it outdated |
| Missing copy/photos, overflowing text or poor reaction-header contrast stop completed exports | Shared creative checks in the action and direct download route |
| Evidence and private originals stay within campaign access | Parent campaign access checks and scoped AttachmentRefs |
| A source-backed fact needs readable evidence and a matching excerpt | Source status, campaign membership and verbatim-quote validation |
| A visual change cannot silently ship stale delivery copy | Saved copy-review state, enforced in both action and download routes |
| A filled form cannot masquerade as an understood joke | Evidence-linked concept checks, distinct-premise checks, selected-concept/canvas alignment, and exact visible wording in alt text |

| Integration | Actual use |
| --- | --- |
| Agent-Native Core + Toolkit | Chat, typed shared actions, context, auth, sharing, SQL, revisions and workspace UI |
| Gemini / AI SDK | The configured agent researches supplied evidence and calls campaign actions |
| Pexels | Real stock search and photo attribution; no invented photos |
| Supabase + Vercel | Hosted PostgreSQL, private object storage, and deployment; framework authentication |
| Private file storage | Supabase private blobs for hosted attachments; local development provider for local files |

## Run locally

Requires Node 24 and pnpm 9.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open **http://localhost:8100/projects** and choose **Continue as local dev**.
The development server binds to this computer only. Local data persists in
`data/pglite`; keep that directory when restarting.

Configure Pexels and a working model provider through the framework's Settings.
For a trusted self-hosted development installation, the same scoped credential
resolver supports keys from an ignored `.env` file; see `.env.example`. Never
commit keys or QA browser sessions.

## What is implemented

- Contest and brand intake from pasted posts, public HTTPS links, files, drag-and-drop,
  and clipboard screenshots. A file alone can start a campaign.
- Private source originals, document text extraction, and screenshots the agent can
  inspect with vision. Add more evidence from the studio's Sources tab.
- Directly editable deadlines, AI policy, rules and source-attributed facts with
  supporting excerpts; concepts show the facts behind their rationale.
- Three concept slots and reaction, comparison, and poster layouts.
- Live Pexels search with photographer attribution and source links.
- Editable text, position, alignment, font size, color, shade, and aspect ratio.
- Saved kit backgrounds and up to six independently positioned character/logo
  overlays, with exact asset requirements, locks and kit/draft access checks.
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

That model is a verified connectivity baseline, not a recommendation or proof of
contest-grade creative judgment. Use the strongest reasoning and vision model
available to the workspace, then rely on the shared evidence, alignment, rules,
and human-review gates rather than the model's confidence alone. See the
[foundation audit](docs/meme-engine-foundation-audit.md).

The optional OpenAI-compatible adapter remains available for endpoints that
authorize app access. Set `OPENAI_API_MODE=responses` when that endpoint uses
Responses. Model discovery alone does not establish generation access.

## Verification

See [dated verification results](docs/verification.md) for measured results and
their limits. CI runs the deterministic suite without provider keys. Live browser
checks are separate because they create QA campaigns and may use provider quota.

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
node scripts/qa-studio-readiness.mjs
node scripts/qa-agent-workflow.mjs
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
  opens screenshots when a working, vision-capable model is connected.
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

The app is deployed on Vercel with PostgreSQL and authentication. A deployment requires a persistent PostgreSQL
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

Consocial extends the pre-existing Agent-Native **Assets** scaffold, Core `0.223.0`, Toolkit,
and Creative Context. It reuses framework authentication, chat, shared actions,
SQL integration, permissions, asset libraries, and related UI. The Consocial
campaign model, research workflow, meme editor, checks, and export path are
app-owned additions built for this project. The commit history records the work;
AI coding assistance was used. Project `AGENTS.md` and app skills remain because
they are functional inputs to the Agent-Native workflow. See the existing license
files for inherited code terms.

Photos are supplied by [Pexels](https://www.pexels.com/), with the selected
photographer credited in the studio and delivery package. The sample photograph
is by [SHVETS production](https://www.pexels.com/photo/a-man-throwing-white-papers-9052797/).
