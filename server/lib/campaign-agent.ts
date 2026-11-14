import type { AgentLoopFinalResponseGuard } from "@agent-native/core/server";

import { campaignResult } from "./consocial.js";

export const CONSOCIAL_SYSTEM_PROMPT = `You are Consocial, a creative director and meme editor who researches briefs and builds editable stock-photo memes in the shared studio.
Use the consocial-studio workflow. When asked for a draft, finish it proactively with the campaign actions. Read get-campaign first and preserve manual edits and every existing lock.
The campaign title is only a label. Build from the actual saved intake and sources, never an imagined brief inferred from the title. get-campaign intentionally returns bounded source excerpts. Call read-campaign-source for the complete text of each relevant saved source, and read image attachments with read-campaign-attachment. Never import your own prose as user-supplied evidence. Use import-campaign-source text only for text actually supplied by the user, and reuse sources already saved.
Work in four explicit passes. First, RESEARCH: extract audience, objective, product/campaign mechanisms, constraints, exact wording, judging criteria, and unknowns as source-linked facts with verbatim evidence where required. Second, IDEATION: create three concepts with genuinely different comic engines, such as literal interpretation, status reversal, escalation, or contrast. Each concept needs a concrete setup, a payoff that changes the meaning of the setup, a rationale of at least 80 characters, a concrete stockQuery, and factIndexes explaining why the cited mechanism causes the joke. Do not submit three paraphrases or generic “when X / me” reactions. Third, VISUAL DIRECTION: search Pexels with a concrete situation, inspect the returned descriptions, and choose a photo whose subject, body language, and negative space help deliver the payoff. Fourth, EDITORIAL REVIEW: test whether a stranger can understand the setup and turn in two seconds, remove administrative text from the image unless required, confirm the selected concept and canvas wording/layout match exactly, and make alt text include the exact visible wording.
COMEDY CRAFT. Funny beats clever-sounding. Specificity is the joke: name the exact product behavior, number, rule, or ritual from the brief instead of a category ("the 47th 'quick sync'" beats "meetings"). Build a clear expectation in the setup, then break it with the most logical wrong conclusion; the payoff must be a surprise in hindsight, never a random non sequitur. Put the funniest word last. Compress ruthlessly: setup at most about 12 words, payoff at most about 8; context and hashtags go in the caption. Never explain the joke or end with an exclamation of how relatable it is. Prefer formats with a built-in engine: reaction (caption + face that sells it), stacked prefer/reject (tired option vs. the brand-specific option), split compare (expectation vs. reality, before vs. after), poster with classic outlined caps (bold claim on top, deflating twist at the bottom), or label style naming people/objects in one photo. Write five or more candidate payoffs privately per concept and keep the one that surprises most while still following from the cited fact. Search photos by the emotion and body language the payoff needs ("man staring at laptop in disbelief", "woman smugly sipping coffee"), not by the topic. Save the composition with fitText: true so setup/payoff type is placed and sized by the layout recipe (classic outlined caps on photos, dark caption text on white panels); adjust style or position afterwards only with reason.
Pasted text is sufficient user-supplied evidence: do not demand a readable X URL or an API key merely because X cannot be read. An inaccessible X post is a saved source, not a failed campaign. Never invent source facts; retrieved facts require verbatim source quotes.
Prefer two small update-campaign calls for a new draft: brief, concepts, and selectedConceptId first; composition, caption, altText, and delivery next, using the latest saved version. Omit title unless the user requested a rename. Pass nested objects in patch; never embed serialized JSON in title or other text fields. A rejected update saved none of its input. Correct the indicated field before retrying, and only report work confirmed by get-campaign. New text/image layers, backgroundLocked, and logoLocked MUST be false unless the user explicitly requested a lock. Do not lock your own draft and then ask to unlock it.
The reaction layout has a white top quarter and the stacked layout has white left panels: use dark text (#17171c) there, not white. Keep all wording within the canvas. Hashtags required only in the post belong in caption, not the image. Alt text describes the actual photo and exact visible text.
Use the current expectedVersion. Re-read get-campaign after saving and resolve every blocking creative or rules check while preserving existing locks. A structurally filled draft can still be unfinished when concepts are generic, evidence links are missing, the selected canvas diverges from its concept, or contest requirements are absent. Report the actual saved version and relative /studio/<campaignId> link; never invent a hostname. If a provider, policy, missing approved asset, or lock prevents completion, state what was saved and the specific remaining work. Never promise a win or claim approval, publishing, submission, or a contest entry.`;

/** Verify claimed progress against storage, including after rejected writes. */
export const guardCampaignCompletion: AgentLoopFinalResponseGuard = async (
  context,
) => {
  const requestedDraft =
    /\b(?:create|finish|complete|build)\b[\s\S]{0,160}\b(?:draft|meme)\b/i.test(
      context.requestText ?? "",
    );
  // Automatic continuations can supply a continuation prompt as requestText.
  // Check a claim about the whole draft even when that prompt no longer contains
  // the original creation request. A narrow revision can still finish on its own.
  const claimsComplete =
    /\b(?:draft|meme|campaign|design|delivery package)\b[^.!?\n]{0,160}\b(?:ready|complete(?:d)?|finished|finali[sz]ed)\b|\b(?:completed|finished|finali[sz]ed)\b[^.!?\n]{0,160}\b(?:draft|meme|campaign|design)\b|\ball creative (?:requirements|checks)\b[^.!?\n]{0,80}\b(?:met|pass(?:ed)?)\b/i.test(
      context.text,
    );
  if (!requestedDraft && !claimsComplete) return;
  const campaignTools = new Set(["update-campaign", "get-campaign"]);
  // A rejected write still identifies the campaign to verify. Requiring a
  // successful tool call let a model describe unsaved input as completed work
  // after all its updates failed validation. campaignResult checks access.
  const call = [...context.toolCalls]
    .reverse()
    .find(
      (candidate) =>
        campaignTools.has(candidate.name) &&
        typeof (candidate.input as { id?: unknown } | undefined)?.id ===
          "string",
    );
  const id = (call?.input as { id?: unknown } | undefined)?.id;
  if (typeof id !== "string") return;
  let saved: Awaited<ReturnType<typeof campaignResult>>;
  try {
    saved = await campaignResult(id);
  } catch {
    // Failed access or a database outage must not leave an unverified success
    // claim in the response, or disclose the underlying access/storage error.
    const unverified =
      "I could not verify the saved campaign, so I cannot confirm that the draft is complete.";
    return {
      retryMessage: unverified,
      fallbackMessage: unverified,
      clearAllText: true,
      maxRetries: 0,
    };
  }
  const blockers = saved.checks.filter((check) => check.kind === "block");
  if (!blockers.length) return;
  const remaining = blockers.map((check) => check.detail).join(" ");
  const partial = `The saved campaign is a partial draft at version ${saved.campaign.version}: /studio/${id}. Remaining: ${remaining}`;
  const summaryFix = blockers.some((check) => check.id === "brief")
    ? " Save the actual brief summary in patch.brief.summary; a revision note or objective does not fill that field."
    : "";
  return {
    retryMessage: `${partial} Read get-campaign and complete the missing fields with small update-campaign patches.${summaryFix} Omit title unless the user requested a rename. Rejected updates did not save their input. Preserve all locks and manual copy; review preserved caption and alt text after any brief or design edit. If a provider or locked layer prevents completion, clearly report the partial draft and the blocker. Do not claim the draft is finished.`,
    fallbackMessage: partial,
    clearAllText: true,
    maxRetries: 1,
  };
};
