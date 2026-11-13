import { beforeEach, describe, expect, it, vi } from "vitest";

import { emptyCampaignData } from "../shared/consocial.js";

const readAppStateMock = vi.hoisted(() => vi.fn());
const readAppStateForCurrentTabMock = vi.hoisted(() => vi.fn());
const getAssetRunMock = vi.hoisted(() => vi.fn());
const getCampaignRunMock = vi.hoisted(() => vi.fn());
const getGenerationRunRunMock = vi.hoisted(() => vi.fn());
const getGenerationSessionRunMock = vi.hoisted(() => vi.fn());
const getLibraryRunMock = vi.hoisted(() => vi.fn());
const listAssetsRunMock = vi.hoisted(() => vi.fn());
const listAuditRunsRunMock = vi.hoisted(() => vi.fn());
const listGenerationPresetsRunMock = vi.hoisted(() => vi.fn());
const listGenerationSessionsRunMock = vi.hoisted(() => vi.fn());
const listLibrariesRunMock = vi.hoisted(() => vi.fn());

vi.mock("@agent-native/core", () => ({
  defineAction: (entry: unknown) => entry,
}));

vi.mock("@agent-native/core/application-state", () => ({
  readAppState: readAppStateMock,
  readAppStateForCurrentTab: readAppStateForCurrentTabMock,
}));

vi.mock("./get-asset.js", () => ({
  default: { run: getAssetRunMock },
}));
vi.mock("./get-campaign.js", () => ({
  default: { run: getCampaignRunMock },
}));

vi.mock("./get-generation-run.js", () => ({
  default: { run: getGenerationRunRunMock },
}));

vi.mock("./get-generation-session.js", () => ({
  default: { run: getGenerationSessionRunMock },
}));

vi.mock("./get-library.js", () => ({
  default: { run: getLibraryRunMock },
}));

vi.mock("./list-assets.js", () => ({
  default: { run: listAssetsRunMock },
}));

vi.mock("./list-audit-runs.js", () => ({
  default: { run: listAuditRunsRunMock },
}));

vi.mock("./list-generation-presets.js", () => ({
  default: { run: listGenerationPresetsRunMock },
}));

vi.mock("./list-generation-sessions.js", () => ({
  default: { run: listGenerationSessionsRunMock },
}));

vi.mock("./list-libraries.js", () => ({
  default: { run: listLibrariesRunMock },
}));

import action from "./view-screen.js";

describe("view-screen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readAppStateMock.mockResolvedValue(null);
  });

  it("keeps navigation context when the current library cannot be loaded", async () => {
    readAppStateForCurrentTabMock.mockResolvedValue({
      view: "library",
      libraryId: "lib-missing",
      activeTab: "settings",
    });
    getLibraryRunMock.mockRejectedValue(
      new Error("Asset library not found or not accessible."),
    );
    const ctx = {
      caller: "tool" as const,
      userEmail: "designer@example.com",
      orgId: "org-1",
    };

    const result = await action.run({}, ctx);

    expect(getLibraryRunMock).toHaveBeenCalledWith({ id: "lib-missing" }, ctx);
    expect(result).toMatchObject({
      navigation: {
        view: "library",
        libraryId: "lib-missing",
        activeTab: "settings",
      },
      errors: {
        library: "Asset library not found or not accessible.",
      },
    });
    expect(listGenerationPresetsRunMock).not.toHaveBeenCalled();
    expect(listGenerationSessionsRunMock).not.toHaveBeenCalled();
  });

  it("returns dependent library details when the current library loads", async () => {
    readAppStateForCurrentTabMock.mockResolvedValue({
      view: "library",
      libraryId: "lib-1",
    });
    getLibraryRunMock.mockResolvedValue({
      library: { id: "lib-1", title: "Launch kit" },
    });
    listGenerationPresetsRunMock.mockResolvedValue({
      count: 1,
      presets: [{ id: "preset-1" }],
    });
    listGenerationSessionsRunMock.mockResolvedValue({
      count: 0,
      sessions: [],
    });

    const result = await action.run({});

    expect(result).toMatchObject({
      navigation: {
        view: "library",
        libraryId: "lib-1",
      },
      library: {
        library: { id: "lib-1", title: "Launch kit" },
      },
      generationPresets: {
        count: 1,
        presets: [{ id: "preset-1" }],
      },
      generationSessions: {
        count: 0,
        sessions: [],
      },
    });
    expect(result).not.toHaveProperty("errors");
  });

  it("exposes the saved intake and readable evidence rather than only a campaign title", async () => {
    readAppStateForCurrentTabMock.mockResolvedValue({
      view: "studio",
      campaignId: "campaign-1",
    });
    getCampaignRunMock.mockResolvedValue({
      campaign: {
        id: "campaign-1",
        title: "Misleading project label",
        version: 1,
        approvedVersion: null,
        intake:
          "Make a coffee meme for remote workers. Put #Coffee in the caption only.",
        data: emptyCampaignData("Misleading project label", "brand"),
      },
      sources: [
        {
          id: "source-1",
          title: "Pasted brief",
          status: "user-supplied",
          text: "Put #Coffee in the caption only.",
          url: null,
          attachment: null,
        },
      ],
      checks: [],
    });
    const result = await action.run({});
    expect(result).toMatchObject({
      campaign: {
        intake:
          "Make a coffee meme for remote workers. Put #Coffee in the caption only.",
        intakeTruncated: false,
        sourceCount: 1,
        sourcesTruncated: false,
        sources: [
          {
            id: "source-1",
            excerpt: "Put #Coffee in the caption only.",
            status: "user-supplied",
            textTruncated: false,
            attachment: null,
          },
        ],
      },
    });
  });

  it("bounds automatic campaign context and marks omitted evidence for a full read", async () => {
    readAppStateForCurrentTabMock.mockResolvedValue({
      view: "studio",
      campaignId: "campaign-1",
    });
    getCampaignRunMock.mockResolvedValue({
      campaign: {
        id: "campaign-1",
        title: "Large brief",
        version: 1,
        approvedVersion: null,
        intake: "x".repeat(5000),
        data: emptyCampaignData("Large brief", "brand"),
      },
      sources: Array.from({ length: 12 }, (_, i) => ({
        id: `source-${i}`,
        title: "Evidence",
        status: "user-supplied",
        text: "x".repeat(2000),
        url: null,
        attachment: null,
      })),
      checks: [],
    });
    const result = await action.run({});
    expect(result).toMatchObject({
      campaign: {
        intake: "x".repeat(4000),
        intakeTruncated: true,
        sourceCount: 12,
        sourcesTruncated: true,
        sources: Array.from({ length: 6 }, (_, i) =>
          expect.objectContaining({
            id: `source-${i}`,
            excerpt: "x".repeat(1200),
            textTruncated: true,
          }),
        ),
      },
    });
  });
});
