# Verification and audit

## Judge-audit improvements — November 7, 2026

[Implementation and fresh-run evidence](audit-improvements.md): 488 tests,
typecheck and bundle build passed; Linux doctor returned no findings and three
reviewed inherited warnings. Browser checks verified stale-copy enforcement,
direct evidence/rule editing and two exact image overlays in real downloads.
A fresh public-source agent run and a separate editorial revision are documented
with their limitations. These changes are local, not a new production acceptance run.

## Supabase migration — November 7, 2026

Production at https://consocial-eight.vercel.app now uses Supabase PostgreSQL
and private Supabase object storage. The initial restore matched all 232 tables
and 423 rows. The final comparison preserved canonical application records;
the 24-hour SSE event queue and three scheduler/lease bookkeeping tables changed
independently as expected. The original Neon database and local dump remain
available for rollback. Neon billing has not been cancelled.

The hosted acceptance run verified:

- Sign-in, campaign list/read/update, persisted revision increments, and stale
  edit rejection (409).
- Valid PNG and text exports, including the exact pixels of a synthetic logo
  uploaded to a private QA brand library.
- Text and screenshot originals saved before redeployment, retrieved afterward
  through campaign actions and downloads with byte-for-byte equality.
- Anonymous campaign/file access denied (401), a second account denied (403),
  and successful owner re-login and reread.

Two configuration defects were found by extending verification beyond the first
successful upload. Configuring only `S3_*` sent campaign files through a fallback
that saved a 30-minute signed URL. Dedicated `AGENT_NATIVE_HOSTED_STORAGE_*`
settings now select durable private blob handles, and the public-upload fallback
is disabled. Missing release-migration mode also allowed startup migration work
to time out and close a database pool used by later sign-ins. Release migrations
are complete and `AGENT_NATIVE_RELEASE_MIGRATIONS=true` is now set.

The binary download routes previously surfaced a denied read as an unhandled
500 despite blocking the file. They now preserve typed authorization, missing
file, temporary storage, and creative-readiness failures as handled HTTP errors.
Five H3 response regressions cover this behavior. **469 tests in 83 files**,
typecheck, and the production build passed. The known Windows doctor path issue
and three reviewed warnings below remain documented; Linux CI verifies scoping.

QA fixtures are private, synthetic test data. These checks did not publish a
meme, approve creative work, or submit a contest entry. The earlier hydration
warning and recording/submission limitations below were not re-audited here.

## Earlier verification — November 6, 2026

## Reproducible checks

| Check | Observed result | Reproduce |
| --- | --- | --- |
| Deterministic suite | **458 tests passed in 82 files** | `pnpm test` |
| Final completion/approval regressions | **23 tests passed in 2 files**, including three added after the full-suite run | `pnpm exec vitest run shared/consocial.test.ts server/lib/consocial.integration.test.ts` |
| TypeScript | Passed | `pnpm typecheck` |
| Live Gemini workflow | Resumed draft completed; subsequent photo revision preserved locked manual text; PNG and copy downloads opened | `node scripts/qa-agent-workflow.mjs` |
| Framework doctor | Linux CI checks the documented parent-owned child tables; three inherited review warnings below | `pnpm agent-native:doctor` |
| Completion/recovery browser regression | Passed: partial save, live checks, approval/export rejection, photo retry, hidden-history keyboard behavior, mobile width | `node scripts/qa-studio-readiness.mjs` |
| Studio smoke check after approval hardening | Passed: sample creation, persisted manual edit, lock, Pexels selection, human approval, outdated approval, history restore, PNG/text downloads, mobile width; no page JS errors | `node scripts/qa-consocial.mjs` |
| Hosted access boundary | Sign-in form is interactive; anonymous campaign reads and PNG/text downloads return 401; bootstrap warning noted below | Public-route smoke check |

Browser checks use an authenticated local QA session from
`node scripts/inspect-browser.mjs`, followed by the indicated script. Chromium
always runs headlessly. Screenshots, downloaded files and sensitive QA sessions
stay under ignored `.tmp/`; never commit the session file.

CI installs the frozen lockfile on Node 24 and runs typecheck, tests, doctor and
build. CI does not use real provider keys. Its first remote result is separate
from these locally measured results.

The first GitHub run passed **461 tests in 82 files** and typecheck, then caught
six inherited library/session child tables missing from the documented raw-SQL
denylist. Their normal actions authorize through the parent library/session.
The manifest now records that access model rather than adding a second ownership
model or disabling the guard. Core 0.223.0's doctor matches this schema using a
forward-slash path, so its Windows run misses the tables and can report the
denylist entries as stale. Linux CI is the authoritative scoping check; the
installed framework was not patched.

## Findings and fixes

| Finding | Change | Evidence |
| --- | --- | --- |
| A brand draft with no required hashtags could pass creative checks with blank post copy | Caption and alt text are required for completed exports; partial drafts still save | `shared/consocial.test.ts`, SQL integration test and browser regression |
| Direct download URLs bypassed the action's overflow/completeness checks | Action, PNG renderer and binary/text route use one creative guard | SQL integration tests and direct HTTP requests in browser regression |
| Review reflected only saved checks while the user was editing | Review computes the same deterministic checks immediately on the local draft and labels unsaved preview | Browser regression |
| A slow external photo appeared as a black canvas region | Preview shows loading/error state and retry; the saved composition stays intact | Forced photo-network failure and successful retry in headless Chromium |
| Closed chat history could still receive keyboard focus | Hidden history is inert | Browser regression |
| Agent unlocked a background in a separate call despite a preserve-locks instruction | Unlocks require per-call framework approval; restore and creative approval require human decisions too | Real framework approval predicate, HTTP refusal and explicit UI unlock checks |
| Agent placed white setup text on a white reaction header | Known-surface contrast check blocks completion and export | Contrast regression and visual export inspection |
| Stock-photo campaign turns preloaded unrelated image/video/template tools | Initial tool list now prioritizes campaign operations; the other actions remain discoverable | `server/plugins/agent-chat.ts`; live chat verification |
| Sign-in retained Assets-template feature descriptions | Marketing copy now describes sourced memes, editable layers and exact-version delivery | Auth plugin configuration |

The suspected invalid Pexels photo was **not** a broken saved asset: it decoded at
867 × 1300 and displayed successfully. Closed chat rows were correctly clipped;
the actual issue addressed was keyboard focus, not a reproduced mouse overlay.

## Doctor warnings reviewed

The static guard flags three inherited actions because they authorize through
helpers rather than an inline `assertAccess`. They remain visible; no suppression
was added:

- `clone-creative-context-asset`: reads through a governed clone-reference
  resolver, validates the immutable media hash/identity and uses library helpers.
- `generate-image`: delegates library/draft and template access to existing
  helpers; generation remains part of the inherited Assets capabilities.
- `merge-duplicate-templates`: scopes its reads and mutations to the authenticated
  owner and organization; cross-owner diagnostics require an organization admin.

These reviews are not a full security audit or proof of multi-account production
behavior. New campaign actions enforce parent-resource access explicitly.

## Scope of evidence

Earlier November 5 checks exercised local source uploads, parsing bounds,
attachment isolation, source budgets, edits, approval, restore and exports. They
are historical evidence, not new live-hosted upload tests.

The configured Gemini free-account key previously passed direct generation and
the app engine connection test. A successful connection does not guarantee every
later multi-step turn: the first new live workflow trial hit an engine stream error
after saving three concepts. Its partial state remained available for resumption.
After narrowing the initial tool list and resuming the saved state, it completed
the draft in one observed 19.5-second continuation. This is not a fresh-draft
latency benchmark or a general reliability claim. The photo revision was then
rechecked after closing the separate-unlock loophole; an unapproved HTTP unlock
returned 409, explicit UI unlock worked, and the agent preserved locked manual
text and post copy through a different Pexels image and actual exports.

At the November 6 checkpoint, hosted storage was not configured and authenticated
hosted uploads were not yet verified. The November 7 migration checks above
supersede that storage limitation; multi-user team review remains unverified.
X/Twitter retrieval is not configured.
Clips recording and official submission are separate remaining steps.

The deployed `/projects` bootstrap reports recoverable React error #418 before
redirecting to `/sign-in`. Two fresh browser contexts reached the interactive
sign-in form, and unsigned data/download requests remained denied. A supported
static loading fallback did not remove the warning, so the original shell was
retained. The exact hydration mismatch remains unresolved; this is not a clean
browser-console result or a claim that hosted authenticated workflows were tested.
