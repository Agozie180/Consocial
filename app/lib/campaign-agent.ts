import {
  generateTabId,
  requestAgentChatThreadOpen,
  sendToAgentChatAndConfirm,
} from "@agent-native/core/client/agent-chat";

export const CREATE_CAMPAIGN_DRAFT_MESSAGE =
  "Read the campaign's saved intake and source text with get-campaign. Follow that actual brief, save three distinct concepts, and finish one editable meme using a suitable Pexels stock photo. Save the structured brief, selected concept, complete composition, post caption, and alt text. Keep new text and photo layers unlocked. Read back the saved campaign and resolve all creative blockers before reporting completion. Do not approve or publish it.";

export async function sendCampaignToAgent(
  message: string,
  context: string,
  newThread = false,
) {
  // Give the request a stable recipient before the lazy sidebar changes its
  // active thread. A combined newTab send can otherwise be cancelled when the
  // previous composer's reference target changes during mounting.
  const targetTabId = newThread ? generateTabId() : undefined;
  if (targetTabId) {
    requestAgentChatThreadOpen({ threadId: targetTabId, newThread: true });
  }
  const result = await sendToAgentChatAndConfirm(
    {
      message,
      context,
      chatTarget: "local",
      submit: true,
      openSidebar: true,
      ...(targetTabId ? { tabId: targetTabId, targetTabId } : {}),
    },
    // Hosted startup and receipt delivery can exceed the runtime's 10 s default
    // even after the request has started. This waits for the existing submission;
    // it neither resubmits the prompt nor changes the agent's execution budget.
    { timeoutMs: 60_000 },
  );
  if (!result.delivered) {
    throw new Error(
      result.reason === "timeout"
        ? "Your campaign is saved, but confirmation from the agent is taking longer than expected. Check Agent chat before retrying; the request may already be running."
        : "Your campaign is saved, but the agent did not accept the request. Open Agent chat and retry from this campaign.",
    );
  }
  return result;
}
