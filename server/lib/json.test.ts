import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { absoluteUrl } from "./json.js";

function restoreEnv() { vi.unstubAllEnvs(); }

describe("absoluteUrl", () => {
  beforeEach(() => {
    restoreEnv();
    vi.stubEnv("APP_BASE_PATH", undefined);
    vi.stubEnv("VITE_APP_BASE_PATH", undefined);
    vi.stubEnv("APP_URL", undefined);
    vi.stubEnv("URL", undefined);
    vi.stubEnv("DEPLOY_URL", undefined);
    vi.stubEnv("BETTER_AUTH_URL", undefined);
  });

  afterEach(() => {
    restoreEnv();
  });

  it("prefixes app-relative URLs with APP_BASE_PATH", () => {
    vi.stubEnv("APP_BASE_PATH", "/assets");

    expect(absoluteUrl("/api/assets/asset-1/content?variant=thumb")).toBe(
      "/assets/api/assets/asset-1/content?variant=thumb",
    );
    expect(absoluteUrl("/library-presets/soft-travel-3d/bag-clay.webp")).toBe(
      "/assets/library-presets/soft-travel-3d/bag-clay.webp",
    );
  });

  it("does not double-prefix URLs that already include APP_BASE_PATH", () => {
    vi.stubEnv("APP_BASE_PATH", "/assets");

    expect(absoluteUrl("/assets/api/assets/asset-1/content")).toBe(
      "/assets/api/assets/asset-1/content",
    );
  });

  it("keeps the mounted path when building absolute URLs", () => {
    vi.stubEnv("APP_BASE_PATH", "/assets");
    vi.stubEnv("APP_URL", "http://localhost:8080");

    expect(absoluteUrl("/api/assets/asset-1/content")).toBe(
      "http://localhost:8080/assets/api/assets/asset-1/content",
    );
  });
});
