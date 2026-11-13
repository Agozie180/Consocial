// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const send = vi.hoisted(() => vi.fn());
const openThread = vi.hoisted(() => vi.fn());
vi.mock("@agent-native/core/client/agent-chat", () => ({
  generateTabId: () => "campaign-thread",
  requestAgentChatThreadOpen: openThread,
  sendToAgentChatAndConfirm: send,
}));
import { sendCampaignToAgent } from "./campaign-agent";
beforeEach(() => {
  send.mockReset();
  openThread.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("campaign chat handoff", () => {
  it("waits for the shared runtime to confirm delivery", async () => {
    send.mockResolvedValue({ delivered: true, tabId: "test-tab" });
    expect(
      await sendCampaignToAgent("Finish my meme", "Campaign test-id"),
    ).toMatchObject({ delivered: true });
    expect(send).toHaveBeenCalledWith(
      {
        message: "Finish my meme",
        context: "Campaign test-id",
        chatTarget: "local",
        submit: true,
        openSidebar: true,
      },
      { timeoutMs: 60_000 },
    );
  });
  it("accepts a late runtime receipt without cancelling or sending twice", async () => {
    // The receipt test exercises the real browser runtime without sending
    // analytics from its synthetic DOM.
    vi.stubGlobal("__AGENT_NATIVE_SYNTHETIC_TRAFFIC__", "beta-e2e");
    const runtime = await vi.importActual<
      typeof import("@agent-native/core/client/agent-chat")
    >("@agent-native/core/client/agent-chat");
    vi.useFakeTimers();
    const post = vi.spyOn(window, "postMessage").mockImplementation(() => {});
    send.mockImplementation(runtime.sendToAgentChatAndConfirm);

    const outcome = sendCampaignToAgent("Finish my meme", "Campaign test-id");
    // Observe rejection immediately so a regression to the shorter timeout
    // produces an assertion failure instead of an unhandled promise rejection.
    const settled = vi.fn();
    const observed = outcome.then(settled, (error: unknown) =>
      settled({ error }),
    );
    await vi.advanceTimersByTimeAsync(1);
    const [submission] = runtime.drainBufferedAgentChatSubmits();
    expect(submission).toBeDefined();
    const submitId = submission.submitMessageId as string;
    expect(runtime.claimAgentChatSubmit(submitId)).toBe(true);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(settled).not.toHaveBeenCalled();
    expect(runtime.isAgentChatSubmitCancelled(submitId)).toBe(false);
    runtime.reportAgentChatSubmitResult(submitId, true);
    await observed;

    expect(settled).toHaveBeenCalledWith(
      expect.objectContaining({ delivered: true }),
    );
    expect(
      post.mock.calls.filter(
        ([message]) => message.type === "agentNative.submitChat",
      ),
    ).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(runtime.isAgentChatSubmitCancelled(submitId)).toBe(false);
    expect(settled).toHaveBeenCalledTimes(1);
    runtime.cancelAgentChatSubmit(submitId);
  });
  it("explains that a timeout did not delete the saved campaign", async () => {
    send.mockResolvedValue({ delivered: false, reason: "timeout" });
    await expect(
      sendCampaignToAgent("Finish my meme", "Campaign test-id"),
    ).rejects.toThrow("the request may already be running");
  });
  it("still reports an explicit rejection", async () => {
    send.mockResolvedValue({
      delivered: false,
      reason: "engine-not-configured",
    });
    await expect(
      sendCampaignToAgent("Finish my meme", "Campaign test-id"),
    ).rejects.toThrow("the agent did not accept the request");
  });
  it("targets a fresh campaign thread while the sidebar changes its active composer", async () => {
    send.mockResolvedValue({ delivered: true, tabId: "campaign-thread" });
    await sendCampaignToAgent("Finish my meme", "Campaign test-id", true);
    expect(openThread).toHaveBeenCalledWith({
      threadId: "campaign-thread",
      newThread: true,
    });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        targetTabId: "campaign-thread",
        tabId: "campaign-thread",
        submit: true,
        openSidebar: true,
      }),
      { timeoutMs: 60_000 },
    );
    expect(openThread.mock.invocationCallOrder[0]).toBeLessThan(
      send.mock.invocationCallOrder[0],
    );
  });
});
