import type { AgentLoopFinalResponseGuardContext } from "@agent-native/core/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("./consocial.js", () => ({ campaignResult: read }));
import { guardCampaignCompletion } from "./campaign-agent.js";

const context = (): AgentLoopFinalResponseGuardContext => ({
  requestText: "Finish one editable meme from this brief.",
  text: "Your draft is ready.",
  messages: [],
  assistantContent: [],
  retryCount: 0,
  executionMode: "foreground" as never,
  toolCalls: [
    {
      name: "update-campaign",
      toolCallId: "write-1",
      input: { id: "campaign-1" },
    },
  ],
  toolResults: [
    {
      name: "update-campaign",
      toolCallId: "write-1",
      content: "saved",
      isError: false,
    },
  ],
});
beforeEach(() => {
  read.mockReset();
});
describe("creative completion guard", () => {
  it("checks the persisted version and gives an honest partial result for missing copy", async () => {
    read.mockResolvedValue({
      campaign: { version: 4 },
      checks: [{ group: "creative", kind: "block", detail: "Add post copy." }],
    });
    const result = await guardCampaignCompletion(context());
    expect(read).toHaveBeenCalledWith("campaign-1");
    expect(result).toMatchObject({
      maxRetries: 1,
      fallbackMessage: expect.stringContaining("partial draft at version 4"),
    });
    expect(result).toMatchObject({
      retryMessage: expect.stringContaining("Preserve all locks"),
    });
  });
  it("allows a verified complete draft without an extra model turn", async () => {
    read.mockResolvedValue({ campaign: { version: 5 }, checks: [] });
    expect(await guardCampaignCompletion(context())).toBeUndefined();
  });
  it("does not call a contest-ready draft complete while a rules blocker remains", async () => {
    read.mockResolvedValue({
      campaign: { version: 6 },
      checks: [
        {
          id: "string-#ContestTag",
          group: "rules",
          kind: "block",
          detail: "Add #ContestTag to the post copy.",
        },
      ],
    });
    const result = await guardCampaignCompletion(context());
    expect(result).toMatchObject({
      fallbackMessage: expect.stringContaining("Add #ContestTag"),
      clearAllText: true,
    });
  });
  it("does not force a draft completion after a small requested revision", async () => {
    const request = context();
    request.requestText = "Make this line shorter.";
    request.text = "I shortened the selected line.";
    expect(await guardCampaignCompletion(request)).toBeUndefined();
    expect(read).not.toHaveBeenCalled();
  });
  it("verifies a completion claim when an automatic continuation replaces the request text", async () => {
    const request = context();
    request.requestText = "Continue the previous run from its saved progress.";
    request.text =
      "I have finalized the Desk Coffee meme campaign. The delivery package is ready for export.";
    read.mockResolvedValue({
      campaign: { version: 4 },
      checks: [
        {
          id: "brief",
          group: "creative",
          kind: "block",
          detail: "Save a summary of the actual brief and its requirements.",
        },
      ],
    });
    const result = await guardCampaignCompletion(request);
    expect(read).toHaveBeenCalledWith("campaign-1");
    expect(result).toMatchObject({
      retryMessage: expect.stringContaining("patch.brief.summary"),
      fallbackMessage: expect.stringContaining("partial draft at version 4"),
      clearAllText: true,
    });
    // On retry exhaustion, replacing the false claim must not preserve it
    // beneath a partial-draft prefix.
    expect(result).not.toHaveProperty("exhaustedDraftPrefix");
  });
  it("checks a saved campaign when the continuation only reads its state", async () => {
    const request = context();
    request.requestText = "Continue the previous run from its saved progress.";
    request.toolCalls[0].name = "get-campaign";
    request.toolResults[0].name = "get-campaign";
    read.mockResolvedValue({
      campaign: { version: 3 },
      checks: [{ group: "creative", kind: "block", detail: "Add post copy." }],
    });
    expect(await guardCampaignCompletion(request)).toMatchObject({
      fallbackMessage: expect.stringContaining("partial draft at version 3"),
    });
    expect(read).toHaveBeenCalledWith("campaign-1");
  });
  it("replaces claims about rejected writes with the actual saved state", async () => {
    const request = context();
    request.text =
      "I completed the core research and design preparation. The brief and three concepts are saved.";
    request.toolResults[0].isError = true;
    read.mockResolvedValue({
      campaign: { version: 1 },
      checks: [
        {
          id: "brief",
          group: "creative",
          kind: "block",
          detail: "Add a brief.",
        },
        { group: "creative", kind: "block", detail: "Add three concepts." },
      ],
    });
    expect(await guardCampaignCompletion(request)).toMatchObject({
      fallbackMessage: expect.stringContaining("partial draft at version 1"),
      retryMessage: expect.stringContaining("Rejected updates did not save"),
      clearAllText: true,
    });
    expect(read).toHaveBeenCalledWith("campaign-1");
  });
  it("withholds a completion claim when the campaign cannot be verified", async () => {
    read.mockRejectedValue(new Error("private storage failure detail"));
    const result = await guardCampaignCompletion(context());
    expect(result).toMatchObject({
      fallbackMessage:
        "I could not verify the saved campaign, so I cannot confirm that the draft is complete.",
      clearAllText: true,
      maxRetries: 0,
    });
    expect(JSON.stringify(result)).not.toContain(
      "private storage failure detail",
    );
  });
  it("does not infer a campaign from unrelated tool calls", async () => {
    const request = context();
    request.toolCalls[0].name = "search-stock-photos";
    expect(await guardCampaignCompletion(request)).toBeUndefined();
    expect(read).not.toHaveBeenCalled();
  });
});
