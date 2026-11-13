import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resolve: vi.fn(),
  deploy: vi.fn(),
  email: "test@example.test" as string | undefined,
  request: {} as Record<string, unknown>,
  workspace: {} as { isWorkspace?: boolean; appsJson?: string },
}));
vi.mock("@agent-native/core/server", () => ({
  resolveSecretDetailed: mocks.resolve,
  readDeployCredentialEnv: mocks.deploy,
}));
vi.mock("@agent-native/core/app-config", () => ({
  getAppConfig: () => ({ workspace: mocks.workspace }),
}));
vi.mock("@agent-native/core/server/request-context", () => ({
  getRequestUserEmail: () => mocks.email,
  getRequestContext: () => mocks.request,
}));
vi.mock("./consocial.js", async () => {
  const { defineActionErrors } = await import("@agent-native/core/action");
  return {
    studioErrors: defineActionErrors(
      "not_authenticated",
      "provider_unavailable",
      "setup_required",
    ),
  };
});
import { resolveStockPhotoKey } from "./stock-photo-credentials.js";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.email = "test@example.test";
  mocks.request = {};
  mocks.workspace = {};
  mocks.resolve.mockResolvedValue({ value: null, lookupFailed: false });
  mocks.deploy.mockReturnValue("test-deployment-service");
});
describe("Pexels credential ownership", () => {
  it("uses the configured standalone service when the scoped resolver refuses deployment fallback", async () => {
    expect(await resolveStockPhotoKey()).toBe("test-deployment-service");
    expect(mocks.resolve).toHaveBeenCalledWith("PEXELS_API_KEY");
    expect(mocks.deploy).toHaveBeenCalledWith("PEXELS_API_KEY");
  });
  it("preserves personal and organization overrides", async () => {
    mocks.resolve.mockResolvedValue({
      value: "test-personal-service",
      lookupFailed: false,
      source: "user",
    });
    expect(await resolveStockPhotoKey()).toBe("test-personal-service");
    expect(mocks.deploy).not.toHaveBeenCalled();
  });
  it("reports a store outage instead of claiming a key is missing or charging a fallback", async () => {
    mocks.resolve.mockResolvedValue({ value: null, lookupFailed: true });
    await expect(resolveStockPhotoKey()).rejects.toMatchObject({
      errorCode: "provider_unavailable",
      statusCode: 503,
    });
    expect(mocks.deploy).not.toHaveBeenCalled();
  });
  it.each([{ isWorkspace: true }, { appsJson: "[]" }])(
    "does not share service credentials across workspace apps: %j",
    async (workspace) => {
      mocks.workspace = workspace;
      await expect(resolveStockPhotoKey()).rejects.toMatchObject({
        errorCode: "setup_required",
      });
      expect(mocks.deploy).not.toHaveBeenCalled();
    },
  );
  it.each(["isSyntheticTraffic", "agentRunAnonymous"])(
    "does not use the shared service for %s",
    async (flag) => {
      mocks.request = { [flag]: true };
      await expect(resolveStockPhotoKey()).rejects.toMatchObject({
        errorCode: "setup_required",
      });
      expect(mocks.deploy).not.toHaveBeenCalled();
    },
  );
  it("requires authentication even when the deployment has a service key", async () => {
    mocks.email = undefined;
    await expect(resolveStockPhotoKey()).rejects.toMatchObject({
      errorCode: "not_authenticated",
      statusCode: 401,
    });
    expect(mocks.resolve).not.toHaveBeenCalled();
    expect(mocks.deploy).not.toHaveBeenCalled();
  });
  it("asks for setup only when no permitted credential exists", async () => {
    mocks.deploy.mockReturnValue(undefined);
    await expect(resolveStockPhotoKey()).rejects.toMatchObject({
      errorCode: "setup_required",
      statusCode: 409,
    });
  });
});
