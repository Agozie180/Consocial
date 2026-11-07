# Changes following the judge audit — November 7, 2026

These changes address the core deductions in the 72/100 audit. They are locally
implemented and verified; they have not been deployed or submitted to the contest.
No new judge score or placement prediction is claimed.

| Audit finding | Implemented change |
| --- | --- |
| Concept changes leave stale caption/alt text | Preserve authored copy, mark affected fields for review, and block both export actions and direct downloads until checked or updated. Lock-only changes stay current. |
| One fixed logo cannot express characters/co-branding | Up to six positioned library image layers, a library background, per-image locks and required-asset checks. Exact reference pixels are reused. |
| Source IDs alone imply trustworthy evidence | Retrieved facts require readable retrieved/snapshot sources and matching verbatim excerpts. Pasted text/screenshots retain user-supplied attribution. |
| Important rules require chat to correct | Direct editors for deadline/timezone, policy, format, rules, exact image wording, unknowns, facts and excerpts. |
| Research is invisible in the creative decision | Concepts can link to brief facts; the studio displays their rationale and supporting facts. Agent instructions require a coherent mechanism-to-joke connection. |
| Primary input overpromises X retrieval | Intake explicitly supports pasted posts/screenshots, while public text-page links can be read directly. |
| Samples and submission notes are weak/stale | More product-specific sample copy, updated demo guide and corrected Supabase storage description. |

The data additions are optional JSON fields, so old campaign revisions remain
readable. Existing images and text are not migrated or overwritten. Image reads
check the selected kit and generated-draft visibility; export does not expose
storage handles. PNG and text packages retain the images actually used and their
available attribution.

## Measured verification

- **488 tests passed in 88 files.** A subsequent focused run passed 20 tests
  covering the final source-decoding and copy-review adjustments.
- Typecheck passed. Production bundle build completed. As in the baseline,
  the local build logs absent production database/auth environment settings;
  this does not verify a configured deployed runtime.
- Linux `agent-native doctor` ran against this exact working tree through WSL:
  **no findings**, three inherited reviewed access warnings. Windows still
  reports six false stale-denylist findings because of path separators. No
  guard, denylist entry or framework package was weakened to obtain the Linux result.
- `qa-excellence.mjs` used normal authenticated actions and UI: concept switch,
  stale PNG/text rejection, saved deadline/rule corrections, quote mismatch
  feedback, private synthetic image uploads, two editable overlays, a refused
  locked-image move, actual PNG pixel checks, credits, and mobile layout.
  No uncaught page errors were captured.

## Fresh research and editorial quality

`qa-researched-agent.mjs` started a new, explicitly unofficial GitHub Actions
product-humor brief. The configured Gemini 3.1 Flash Lite agent retrieved the
[official introduction](https://docs.github.com/en/actions/about-github-actions/understanding-github-actions),
saved three facts with matching quotes and three linked concepts, and completed
an exportable version 4 in **79.46 seconds**. This was a fresh run, not a resumed
sample. It is one observation, not a performance guarantee.

The initial selected joke had weak causal logic. A simulated creator correction
removed an invented image-hashtag requirement and locked the wording
“Me: ‘Tests first. Then deploy.’” The live agent revised to version 8 while
preserving that exact layer and the corrected requirement. The alternate
concepts still needed editorial work: one linked an unrelated fact and invented
a “delete-all” event. Matching quotes and valid indexes do not prove semantic
relevance or humor quality.

An explicitly separate **Codex editorial pass** saved version 9: “Deploy job:
‘FIRST.’” It ties the payoff to jobs running in parallel without dependencies,
replaces the unsupported alternate concept with a quoted automatic-issue-label
example, and updates the caption/alt text. Do not describe this final artwork as
untouched autonomous Gemini output.

Local showcase: `/studio/G_3ofCjmQbfKi-PSMHkn2`, revision 9. Test reports,
screenshots and PNGs are in ignored `.tmp/`; browser storage contains a private
session and must never be committed. Reproduction scripts are in `scripts/`.

## Still required for a strong submission

1. Deploy these changes and repeat authenticated hosted acceptance.
2. Have a creator assess the jokes and compare distinct concepts. Reliable
   autonomous creative judgment remains unproven by this single run.
3. Record the actual app in Clips, verify the public recording, and finish the
   creator-owned eligibility/submission steps. No recording or entry was made.
4. Automatic X-post/thread retrieval remains unimplemented until a supported
   provider connection is available. Pasted posts and screenshots remain usable.
