# Meme engine foundation audit — November 13, 2026

This audit traces the live Consocial path from campaign intake through source
reading, brief extraction, concept development, Pexels selection, editable
composition, completion checks, approval, and export. It does not claim that any
model or deterministic validator can guarantee a contest win.

## Why weak memes could be marked ready

1. **Completion measured presence, not understanding.** Three concept objects,
   one selected ID, any text, any visual, a caption, and alt text were enough to
   pass the creative gate. Empty or generic reasoning, fact-free concepts, and
   paraphrases of one premise were not rejected.
2. **The generator graded itself.** The same agent turn researched, ideated,
   selected, composed, and announced completion. The prompt did not enforce a
   separate editorial pass with a causal-joke or two-second-read test.
3. **Source payloads could overwhelm the model.** `get-campaign` returned every
   complete source on every read and campaign write. Twelve 18,000-character
   sources can exceed 200,000 characters before the model reasons about them,
   increasing truncation and attention loss.
4. **Evidence links were optional at completion.** `factIndexes` was optional,
   facts could be absent, and a concept could therefore sound specific without
   proving which campaign mechanism created the joke.
5. **The selected concept and canvas could diverge.** A concept could be selected
   while the saved layout or visible setup/payoff belonged to another idea.
6. **Visual fit was not reviewed.** Pexels metadata was authentic, but any real
   photo could satisfy the visual check even when its expression or scene did
   not carry the punchline.
7. **Accessibility copy could be generic.** Non-empty alt text passed even when
   it omitted the exact words visible in the meme.
8. **Contest blockers were inconsistently enforced.** Approval considered all
   blockers, but the agent completion guard and export readiness gate considered
   creative blockers only. Missing required wording, assets, supported format,
   or established AI eligibility could be ignored during completion/export.
9. **Model capability remains a ceiling.** The documented deployment used a
   Flash-Lite model. It is economical and can operate the tools, but one observed
   live run still needed a separate Codex editorial pass for causal logic and
   alternate-concept quality. A lightweight model cannot be treated as proof of
   contest-grade taste.

## Foundation changes

- `get-campaign` now returns bounded source excerpts for agent work. The new
  `read-campaign-source` action reads one complete saved source with campaign
  access checks. The human Sources UI still requests full text.
- The system prompt and Consocial skill now require four passes: research,
  ideation, visual direction, and editorial review.
- Non-sample drafts now block completion unless they contain source-linked brief
  facts, three evidence-linked concepts with explicit reasoning, and distinct
  comic premises.
- The selected concept's layout, setup, and payoff must match the editable
  canvas. Alt text must contain every exact visible text layer.
- Photo-description/query mismatch is surfaced for human review instead of
  being silently treated as proof of visual fit.
- The final-response guard and export path now respect every blocking creative
  or rules check.
- Action descriptions, UI dispatch prompts, shared screen context, and
  `AGENTS.md` now teach the same source-reading and creative-review sequence.

## What still requires human judgment

The engine can now prevent many confidently wrong or structurally shallow
drafts from being called complete. It still cannot deterministically prove
originality, cultural timing, taste, organizer preference, or that a joke will
win. Before submission, a creator should compare the three premises, verify the
photo reaction at full size, check current rules and AI eligibility, and choose
the version that is funniest to the actual contest audience.
