# Runtime failure audit — November 7–13, 2026

The user's reported failures were reproduced through authenticated requests and
real browser flows. The candidate fixes are now verified on the protected audit
preview. Production still runs the previous release until the final deployment
is approved.

## Confirmed faults and changes

- Production used Supabase's session pooler for Vercel runtime traffic. Logs
  reported `EMAXCONNSESSION` with a 15-client pool limit; auth, agent and setup
  requests failed together. Runtime connections must use transaction mode on
  6543, with the migration connection kept separate.
- An extended hosted run exposed a second database failure hidden by Better
  Auth's five-minute login cache. Concurrent session reads hit Core's eight-second
  operation deadline and then reported `CONNECTION_ENDED`/401. Vercel's runtime
  configuration gives database operations a bounded 20-second deadline. This
  deadline alone did not fix the failure: longer runs still lost authentication.
  Verification now pins a Cookie header containing the real signed session and
  no optional login-cache cookie on every request. Removing that cookie only at
  startup was insufficient because subsequent responses could restore it.
  The database and Vercel functions are in the same US East region.
- The generic hosted credential resolver ignored the configured deployment
  Pexels key. The stock action now has an authenticated, standalone-only service
  fallback for Pexels' public catalog, while preserving scoped overrides and
  reporting credential-store outages honestly.
- Campaign creation could save successfully without dispatching its agent
  request. Awaiting `sendToAgentChat` did not confirm delivery. A combined new-tab
  send could also be cancelled with `reference-target-changed`. The app now opens
  an explicit thread and uses the public confirmed, targeted handoff. Confirmation
  waits up to 60 seconds; a timeout acknowledges that a request may already be
  running. A real-runtime regression accepts a receipt delayed by 15 seconds
  without cancellation or a duplicate submission.
- Hosted SSR and browser builds produced different CSS hashes when styles were
  imported as URLs and linked manually, causing React hydration error 418.
  Styles now use side-effect imports and React Router's shared asset manifest.
  The hosted page-load regression checks loaded stylesheet identities, hydration,
  interactivity, and reload, and fails on browser runtime errors.
- Automatic studio context exposed the title and source IDs but omitted the
  original intake and source text. A real fresh run invented a different brief
  from the test campaign's title. The snapshot now includes bounded original
  text, provenance and attachment metadata, with explicit truncation markers.
- Small nested edits required complete brief/composition objects, causing
  unnecessary missing-field failures and repeated model calls. Nested patches
  now preserve omitted fields and locks. Full validation, revision conflicts,
  evidence checks and explicit unlock approval still apply.
- Draft completion checks omitted the saved brief and three selected concepts.
  They now check those fields, and the agent's final-response guard verifies the
  persisted creative blockers before claiming a complete draft. Automatic
  continuations use “Continue from where you left off.” as request text; the
  guard now also recognizes whole-draft completion claims and successful
  campaign reads. Its fallback replaces contradictory completion text and
  explicitly identifies a missing `patch.brief.summary`.
- New generated layers were sometimes locked by the agent, leading it to request
  permission to undo its own mistakes. Draft instructions and schema guidance
  now require unlocked new layers and dark text on the reaction header.
- Optional image generation incorrectly blocked the primary stock-photo setup.
  It is optional; the stock workflow uses Pexels and the configured chat engine.
- The generic first-run setup also made the entire campaign page inert for a
  new account. Skipping its role survey led to another provider-setup screen even
  when the deployment's Google/Pexels actions worked. This standalone service
  now sets the supported `onboarding.firstRun: "off"` app configuration. Shared
  Settings, personal provider overrides, authentication and engine readiness
  checks remain active. Browser regressions do not bypass this with test cookies
  or force clicks.
- Governed asset cloning checked only kit read access before saving a reference.
  It now requires editor access before resolving or reading the source bytes.

## Evidence collected during the audit

- Initial suite: 488 tests in 88 files passed despite the runtime failures.
- Protected preview: configured Google and Pexels actions, sign-in/session,
  18 concurrent authenticated reads, inaccessible X source handling, and pasted
  text persistence passed.
- Fresh local campaign `v_iavmB_yMk-JGC_nJ9lD`: confirmed agent handoff, correct
  saved brief, three concepts, real photo, unlocked layers, caption and alt text,
  no creative blockers, and loaded photo. The browser recorded no page errors or
  failing app responses. Completion took 156 seconds before the nested-patch fix.
- The Linux doctor passed with no findings. Three inherited heuristic warnings
  use app-owned authorization helpers: clone, generation and template merge.
  Clone now enforces editor access; generation deliberately allows private
  viewer drafts; merge remains scoped to the caller and organization.

The first test-browser host denied external image requests; a normal test process
loaded the actual Pexels image. That was not an app photo defect. A separate run
also hit Google's free-tier input-token rate limit. Provider quota is distinct
from an absent API key and from the database connection failure.

## Reproduction and limits

Use `qa-runtime-connectivity.mjs` and `qa-campaign-agent.mjs` as described in
[deployment.md](deployment.md). The latter creates through the actual UI, checks
the shared delivery receipt and completed chat, verifies the saved hashtag stays
in post copy, and requires the photo to load. Use `--with-x` for X plus pasted text.
`qa-campaign-revision.mjs` checks manual edits, lock enforcement, partial photo
changes, stale-copy review, real downloads and the reloaded saved design.

X/Twitter retrieval is not configured. An inaccessible X URL is retained as a
source; pasted text and screenshots are usable user-supplied evidence. Tests do
not imply access to login-only X posts, creative approval, publishing, a contest
entry, unlimited provider quota, or proof that no other defect exists.

## Resumed verification — November 8–9, 2026

- Typecheck passed; **524 tests in 92 files passed** with `pnpm test`, including
  the regression that inspects rendered caption pixels in exported PNGs.
- Doctor passed under Ubuntu/WSL with no findings and the three documented
  authorization-helper warnings. The Windows scanner compares native paths to
  a literal `/server/db/schema.ts` suffix, producing six false stale-denylist
  findings. The real table restrictions remain in place.
- Hosted page loads and reloads now pass the stylesheet, hydration, and
  interactivity checks. Hydration is no longer the unresolved release blocker.
- The configured Google and Pexels actions respond. X access limitations and
  pasted-text persistence pass. All browser agent requests retain
  `gemini-3.1-flash-lite`; no model or API key was replaced.
- Earlier saved complete drafts passed manual text/caption preservation, locks,
  refusal of an unapproved unlock, stale-copy export blocking, actual PNG/text
  downloads, and reload. A complete saved draft alone did not establish a healthy
  workflow: authentication subsequently failed during fresh campaign creation.

### Sustained authentication failure

The November 8 uncached observer recorded **11 failed reads out of 32**, taking
about 20 seconds each, while other concurrent reads completed in roughly
0.4–1.3 seconds. PostgreSQL showed a backend waiting on `ClientRead` during a
`sync_events` write for more than 266 seconds. Other connections were generally
idle. This correlates the failures with a stalled connection; it does not prove
the exact underlying socket or serverless lifecycle cause.

Installed Core 0.223.0 fixes its serverless pool maximum at one and schedules
durable sync persistence without awaiting it. Its request-pool retention applies
to Cloudflare scopes, not the Vercel process pool. Increasing
`AGENT_NATIVE_DB_POOL_MAX` therefore cannot address this installed code path.
No private runtime wrapper, package patch, or second database client was added
to the application.

A preview created with a deployment-only sync flag still reproduced the failure
(2 of 320 sustained reads failed). Deployment metadata did not list that flag,
so that attempt was insufficient evidence of the intended configuration.

The next preview explicitly configured `AGENT_NATIVE_SYNC_EVENTS_DISABLE=1` in
Vercel's **Preview** environment. Deployment metadata then listed the setting.
Core's built-in fallback uses the already-persisted action/application-state/
settings markers, while local chat tool completion continues to refresh queries.
This experiment changes replay capabilities: durable sync replay and the hosted
Realtime Sync Gateway are unavailable with it. It is not a verified fix.

That preview passed **330 uncached session reads**, including 320 sustained
reads, mixed concurrent reads, batched reads, and an idle-connection check.
The slowest session read was 4.306 seconds; the 95th percentile was 1.081 seconds.
A six-minute database observer recorded 126 samples and no transaction lasting
more than five seconds. These are bounded runtime observations, not a guarantee
against every future connection failure.

A subsequent normal agent run, without the additional session-polling load,
saved a complete version-3 design and then reproduced the failure. Campaign
reads returned HTTP 500, thread reads returned 503, and application-state/run
reads returned 401. Sanitized runtime logs again show `CONNECT_TIMEOUT` and
`FAILED_TO_GET_SESSION`, with database deadlines near 20 seconds. This disproves
the sync experiment as a sufficient remedy. Extra session traffic may affect
instance lifetime; a passing stress run cannot replace the ordinary workflow.
The Preview setting was subsequently removed for the standard-runtime check
below; it was never applied to production.

### Agent input and completion verification

The same run returned real Pexels photos but saved no creative edits: three
`update-campaign` calls embedded serialized composition/copy JSON inside the
optional title string. The title limit correctly rejected them. The response
then incorrectly claimed that the brief and concepts had been saved.

The app's completion guard had only examined successful campaign tool calls.
It now reads the actual campaign even after a rejected update, through the same
access-checked reader, and replaces unsupported completion claims. If the saved
state cannot be read, the fallback explicitly says completion could not be
verified. New regressions cover both cases. Draft instructions now prefer two
smaller updates and omit the optional title unless a rename was requested;
validation and title limits remain intact.

Some earlier model requests also returned actual HTTP 503 high-demand errors.
Those provider responses are separate from database/authentication failures.
The observed Gemini `thoughtSignature` replay warning in Core 0.223.0 is not an
established cause of every stream error. The local 0.226.0 reference has the same
metadata handling; no upgrade or dependency patch was made.

### Missing captions in exported PNGs

Visual inspection exposed a separate defect: the studio showed both captions,
but the hosted PNG contained only the photograph. Earlier checks verified the
PNG signature and overlays without checking caption pixels, so they missed it.

Exports now convert the shared caption layout to SVG outlines using bundled,
licensed Liberation Sans regular/bold fonts. The browser retains editable SVG
text. No host-installed font is required. Only `opentype.js` and its types were
added; no existing dependency version was changed.

On the protected November 9 preview, the version-7 PNG of the saved QA campaign
was downloaded and visually inspected: both the black setup and white outlined
payoff are visible, correctly oriented, and within the canvas. The browser
check selected the unlocked punchline, edited it without saving, confirmed the
canvas update, and reloaded the original saved text. The campaign stayed at
version 7 with its setup lock intact and no browser runtime errors. The PNG
contains 18,021 dark caption pixels in the white header. Evidence is saved in
ignored `.tmp/resume-font-export.*` files.

### Hosting isolation check

The deployment was using Vercel Fluid compute, which can serve concurrent
requests in one process, while installed Core fixes that process's SQL pool at
one connection. An isolated preview now tests Vercel's standard request mode.
The first attempt inherited a 10-second function limit and saved a complete
draft before the host stopped chat. This was a confirmed host timeout, not a
provider or credential failure.

`nitro.config.ts` sets the built server's function limit to 60 seconds. Putting
this option in the Vite plugin only configures Nitro's development path in
Core 0.223.0; the release builder separately loads the root Nitro configuration.
With the correct limit, a normal hosted run passed campaign creation, real agent
continuation, three concepts, Pexels, complete editable composition, revision,
manual-copy preservation, lock enforcement, sync polling, actual PNG/text
downloads, and reload. The downloaded PNG was visually inspected with both
captions present. The subsequent session check passed 20 sustained uncached
reads, 18 concurrent reads, batched reads, and idle-connection recovery.
Reports are `.tmp/resume-standard60-*`.

That passing preview still contained the prior sync-disable setting. The final
standard-runtime preview restored normal sync and then passed fresh campaign
creation, the delayed confirmed agent handoff, three concepts, a real Pexels
photo, complete unlocked composition, revision, manual-copy preservation, lock
enforcement, polling, visible PNG captions, text/PNG downloads, reload, 40
sustained uncached session reads, 18 concurrent reads, batched reads, and idle
connection recovery. The project's Fluid default was restored after each
isolated preview was created; production has not been changed.

A separate request-lifetime diagnostic confirmed Vercel already supplies the
request's `waitUntil` hook. The unnecessary adapter, its test, and the Vercel SDK
dependency were removed. No pool wrapper or framework patch was retained.

### Gemini capacity fallback and revision replay safety

A fresh hosted revision later failed after 29 seconds with persisted lifecycle
`error:http_429`. It had already saved a different Pexels photo while preserving
the locked manual text, so blindly replaying that model call could have repeated
tool writes. The Google engine registry now retries one supported backup model
only when a 429, 503 or 529 capacity stop occurs before any text, thinking, tool
input or tool call. Empty final-content frames from the failed attempt are
buffered so the combined stream still emits exactly one final assistant-content
event. Once the model has emitted user-visible or tool output, the original
failure is preserved and no fallback replay occurs.

Direct protected-preview probes informed the fallback order. The supported
same-family `gemini-3.5-flash-lite` completed a bounded prompt in 26 seconds;
the engine default `gemini-3.8-flash` did not complete within one minute. The
wrapper therefore keeps same-family fallback ahead of the default. Unit coverage
uses the real AI SDK error envelope and covers 429, 503, 529, empty content,
non-capacity errors, text/tool-call replay safety, fallback selection and
one-time registry installation.

The current audit preview then created a labelled private campaign and reached
version 9 with three concepts, a real Pexels photo and zero creative blockers.
Its optional title request independently exceeded Core's 10-second title limit
and returned 502; Vercel logs confirmed `completeText timed out after 10000ms`,
while the campaign agent stream and saved draft completed. Revision QA therefore
validates the persisted campaign directly instead of treating optional title
generation as the campaign result.

A subsequent hosted revision passed at version 13: photo `7710167` changed to
`7256355`, the locked manual setup stayed exact, alt text included both exact
visible strings, creative blockers were zero, PNG and text exports downloaded,
the studio reloaded, and a fresh authenticated context reopened the saved state.
The exported PNG was visually inspected with both captions legible and correctly
placed. The text package contained the preserved caption, exact alt text and
Pexels attribution under `IMAGE CREDITS`.

An additional stress revision submitted one user-authored request and no replay,
but the model stopped after partially saving version 19: it changed to Pexels
photo `9068398`, preserved both text layers and locks, and updated exact alt text,
yet left `review-caption` unresolved. This was not a provider error or duplicate
submission. After visually checking the saved photo against the preserved
caption, one atomic `update-campaign` review advanced the private QA draft to
version 20; a read-back proved the entire composition and both copy fields were
unchanged and creative blockers were zero. This extra run is retained as model
quality evidence rather than rounded up to an automatic-revision pass.

### Release status

The candidate is ready for a production deployment decision. On November 13,
the current worktree passed typecheck, the complete **532-test / 92-file** suite
and the release build. The unchanged schema/configuration revision previously
passed Linux doctor with no findings. Doctor retains three documented heuristic
warnings; the governed clone path now checks editor access, generation
intentionally permits private viewer drafts, and template merge is scoped to the
caller and organization. Windows doctor still reports six false stale-denylist
findings because that version compares native paths to a literal POSIX suffix;
Linux confirms the protected tables are present, so the denylist was not
weakened.

The protected audit alias was also rechecked on November 13. Its page and reload
passed stylesheet identity, hydration, and interactivity checks. The authenticated
runtime passed 40 sustained uncached session reads, 18 concurrent reads, batched
reads, and idle-connection recovery. The earlier final normal-sync run remains
the creation-to-export evidence for agent delivery, Pexels, X plus pasted-source
handling, saved revisions, locks, copy review, visible PNG captions, downloads,
and reload.

Production has not received these source changes. The Preview-only sync-disable
experiment was removed and was never applied to production. No campaign approval
or external submission was performed. Private evidence is under ignored
`.tmp/resume-*` and `.tmp/recovery-fallback*` reports. Cookies, provider keys,
and full runtime logs must remain uncommitted; auth error logs can contain session
tokens.
