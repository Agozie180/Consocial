import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../server/lib/stock-photo-credentials.js", () => ({
  resolveStockPhotoKey: async () => "test-stock-service",
}));
vi.mock("../server/lib/consocial.js", async () => {
  const { defineActionErrors } = await import("@agent-native/core/action");
  return { studioErrors: defineActionErrors("provider_unavailable") };
});
import search from "./search-stock-photos.js";

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});
afterEach(() => vi.unstubAllGlobals());
const photo = {
  id: 123,
  url: "https://www.pexels.com/photo/example-123/",
  src: {
    large2x: "https://images.pexels.com/photos/123/example.jpeg",
    medium: "https://images.pexels.com/photos/123/medium.jpeg",
  },
  photographer: "QA Photographer",
  photographer_url: "https://www.pexels.com/@qa",
  alt: "A person at a desk.",
};
describe("Pexels search failures", () => {
  it("returns real metadata and correctly encodes a query", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ total_results: 1, photos: [photo] }),
    );
    const result = await search.run(
      { query: "office & coffee", page: 2 },
      {} as never,
    );
    expect(result).toMatchObject({
      total: 1,
      page: 2,
      photos: [{ id: 123, photographer: photo.photographer, alt: photo.alt }],
    });
    expect(fetchMock.mock.calls[0][0]).toContain("query=office%20%26%20coffee");
  });
  it.each([
    "not-json",
    JSON.stringify({ photos: null }),
    JSON.stringify({ total_results: "unknown", photos: [] }),
  ])(
    "turns a malformed response into a retryable provider error",
    async (body) => {
      fetchMock.mockResolvedValue(new Response(body));
      await expect(
        search.run({ query: "office", page: 1 }, {} as never),
      ).rejects.toMatchObject({
        errorCode: "provider_unavailable",
        statusCode: 502,
      });
    },
  );
  it("keeps rate limits distinct from missing credentials", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 429 }));
    await expect(
      search.run({ query: "office", page: 1 }, {} as never),
    ).rejects.toMatchObject({
      errorCode: "provider_unavailable",
      statusCode: 429,
    });
  });
  it("does not leak a provider error response", async () => {
    fetchMock.mockResolvedValue(
      new Response("private provider detail", { status: 401 }),
    );
    await expect(
      search.run({ query: "office", page: 1 }, {} as never),
    ).rejects.toThrow("Check the connected key");
  });
  it("reports network failure as retryable", async () => {
    fetchMock.mockRejectedValue(new Error("private connection detail"));
    await expect(
      search.run({ query: "office", page: 1 }, {} as never),
    ).rejects.toMatchObject({
      errorCode: "provider_unavailable",
      statusCode: 503,
    });
  });
});
