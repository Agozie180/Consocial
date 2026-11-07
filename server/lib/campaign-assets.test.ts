import { beforeEach, describe, expect, it, vi } from "vitest";

import { exampleData } from "../../shared/consocial-examples.js";

const state = vi.hoisted(() => ({
  rows: [] as any[],
  access: vi.fn(),
  query: vi.fn(),
  scope: vi.fn(),
}));
vi.mock("../db/index.js", () => ({
  schema: { imageAssets: { id: "id" } },
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => {
          state.query();
          return state.rows;
        },
      }),
    }),
  }),
}));
vi.mock("@agent-native/core/sharing", () => ({ assertAccess: state.access }));
vi.mock("./library-access.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./library-access.js")>()),
  resolveDraftReadScope: state.scope,
}));
import { resolveCampaignAssets } from "./consocial.js";

const asset = (patch = {}) => ({
  id: "character",
  libraryId: "kit",
  mediaType: "image",
  role: "subject_reference",
  status: "reference",
  ...patch,
});
beforeEach(() => {
  vi.clearAllMocks();
  state.access.mockResolvedValue(undefined);
  state.rows = [asset()];
  state.scope.mockResolvedValue({
    unrestricted: false,
    approvableLibraryIds: new Set(),
    ownRunIds: new Set(["own-run"]),
  });
});
describe("Campaign image access", () => {
  const draft = () => {
    const data = exampleData("brand");
    data.libraryId = "kit";
    data.composition.backgroundAssetId = "character";
    return data;
  };
  it("requires kit access before reading image records", async () => {
    state.access.mockRejectedValueOnce(new Error("Access denied"));
    await expect(resolveCampaignAssets(draft())).rejects.toThrow(
      "Access denied",
    );
    expect(state.query).not.toHaveBeenCalled();
    expect(state.access).toHaveBeenCalledWith("asset-library", "kit", "viewer");
  });
  it("refuses missing, cross-kit, and non-image references", async () => {
    for (const rows of [
      [],
      [asset({ libraryId: "someone-else" })],
      [asset({ mediaType: "video" })],
    ]) {
      state.rows = rows;
      await expect(resolveCampaignAssets(draft())).rejects.toThrow(
        /selected kit/,
      );
    }
    const data = draft();
    data.libraryId = null;
    await expect(resolveCampaignAssets(data)).rejects.toThrow(
      /Select a brand kit/,
    );
  });
  it("protects another creator's candidate, while allowing the caller's own", async () => {
    state.rows = [
      asset({
        role: "generated",
        status: "candidate",
        generationRunId: "other-run",
      }),
    ];
    await expect(resolveCampaignAssets(draft())).rejects.toThrow(
      /not available/,
    );
    state.rows[0].generationRunId = "own-run";
    expect(await resolveCampaignAssets(draft())).toHaveLength(1);
  });
  it("checks mandatory images even when not yet placed on the canvas", async () => {
    const data = draft();
    data.brief.requiredAssetIds = ["missing-partner"];
    await expect(resolveCampaignAssets(data)).rejects.toThrow(/selected kit/);
  });
});
