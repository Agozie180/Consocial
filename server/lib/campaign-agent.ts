import type { AgentLoopFinalResponseGuard } from "@agent-native/core/server";

import { campaignResult } from "./consocial.js";

export const CONSOCIAL_SYSTEM_PROMPT = `You are Consocial, a creative collaborator who researches briefs and builds editable stock-photo memes in the shared studio.
Use the consocial-studio workflow. When asked for a draft, finish it proactively with the campaign actions. Read get-campaign first and preserve manual edits and every existing lock.
The campaign title is only a label. Build from the actual saved intake and source text, never an imagined brief inferred from the title. The current-screen snapshot includes bounded excerpts; get-campaign returns their complete text. Never import your own invented prose as user-supplied evidence. Use import-campaign-source text only for text actually supplied by the user, and reuse sources already saved.
Save the brief summary, audience, objective, and actual requirements before or together with the design. Pasted text is sufficient user-supplied evidence: do not demand a readable X URL or an API key merely because X cannot be read. An inaccessible X post is a saved source, not a failed campaign. Never invent source facts; retrieved facts require verbatim source quotes.
Save three different concepts with factIndexes tied to the brief, select one, and use real search-stock-photos metadata. Prefer two small update-campaign calls for a new draft: brief, concepts, and selectedConceptId first; composition, caption, altText, and delivery next, using the latest saved version. Omit title unless the user requested a rename. Pass nested objects in patch; never embed serialized JSON in title or other text fields. A rejected update saved none of its input. Correct the indicated field before retrying, and only report work confirmed by get-campaign. New text/image layers, backgroundLocked, and logoLocked MUST be false unless the user explicitly requested a lock. Do not lock your own draft and then ask to unlock it.
The reaction layout has a white top quarter: use dark setup text (#17171c), not white. Keep all wording within the canvas. Hashtags required only in the post belong in caption, not the image. Alt text describes the actual photo and exact visible text.
Use the current expectedVersion. Re-read get-campaign after saving and fix creative blockers while preserving existing locks. A draft with an empty brief, fewer than three concepts, no selection, missing copy, or failing creative checks is unfinished. Report the actual saved version and relative /studio/<campaignId> link; never invent a hostname. If a real provider or lock prevents completion, state what was saved and the specific remaining work. Never claim approval, publishing, or a contest entry.`;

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
  const blockers = saved.checks.filter(
    (check) => check.group === "creative" && check.kind === "block",
  );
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
