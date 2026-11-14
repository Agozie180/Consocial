import {
  generateTabId,
  requestAgentChatThreadOpen,
  sendToAgentChatAndConfirm,
} from "@agent-native/core/client/agent-chat";

export const CREATE_CAMPAIGN_DRAFT_MESSAGE =
  "Read the campaign index with get-campaign, then call read-campaign-source for each relevant complete source and read image attachments when present. Extract source-linked mechanisms and constraints before ideating. Create three genuinely different comic premises with specific, compressed setups and payoffs that end on the funniest word, choose the strongest, and finish one editable meme using a Pexels photo whose described reaction supports the payoff. Save the composition with fitText so the type is sized for the layout. Make the selected concept, layout, visible setup/payoff, caption, and exact-wording alt text agree. Keep new layers unlocked. Read back the saved campaign and resolve every blocking creative or rules check before reporting completion. Do not promise a win, approve, publish, or submit it.";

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
