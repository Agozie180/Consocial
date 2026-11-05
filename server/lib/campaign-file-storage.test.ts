import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import {
  registerPrivateBlobProvider,
  unregisterPrivateBlobProvider,
  mintAttachmentRef,
  resolveAttachment,
  deleteAttachment,
  type PrivateBlobProvider,
} from "@agent-native/core/private-blob";
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";

import { createCampaignDevStorage } from "./campaign-file-storage.js";

let root: string, provider: PrivateBlobProvider;
beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "consocial-files-test-"));
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("DATABASE_URL", "");
  provider = createCampaignDevStorage(root);
  registerPrivateBlobProvider(provider);
});
afterAll(async () => {
  unregisterPrivateBlobProvider(provider.id);
  vi.unstubAllEnvs();
  // Only the exact directory created by mkdtemp above is removed.
  if (
    path.dirname(root) === os.tmpdir() &&
    path.basename(root).startsWith("consocial-files-test-")
  )
    await fs.rm(root, { recursive: true, force: true });
});
describe("Private campaign attachment storage", () => {
  it("uses core refs, preserves bytes, and rejects different owners and organizations", async () => {
    const data = Buffer.from("Private campaign brief");
    const minted = await mintAttachmentRef({
      data,
      filename: "brief.txt",
      mimeType: "text/plain",
      ownerEmail: "creator@example.test",
      orgId: "team-one",
      metadata: { purpose: "consocial-campaign-source" },
    });
    expect(minted.status).toBe("ok");
    if (minted.status !== "ok") return;
    const scope = { ownerEmail: "creator@example.test", orgId: "team-one" };
    const opened = await resolveAttachment(minted.ref, scope);
    expect(opened.status).toBe("ok");
    if (opened.status === "ok") expect(opened.file.data).toEqual(data);
    expect(
      (
        await resolveAttachment(minted.ref, {
          ...scope,
          ownerEmail: "stranger@example.test",
        })
      ).status,
    ).toBe("forbiddenScope");
    expect(
      (await resolveAttachment(minted.ref, { ...scope, orgId: "team-two" }))
        .status,
    ).toBe("forbiddenScope");
    expect((await deleteAttachment(minted.ref, scope)).status).toBe("ok");
    expect((await resolveAttachment(minted.ref, scope)).status).toBe(
      "notFound",
    );
  });
  it("never activates for production or a hosted database", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(provider.isConfigured()).toBe(false);
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "postgres://example.invalid/app");
    expect(provider.isConfigured()).toBe(false);
    vi.stubEnv("DATABASE_URL", "");
  });
  it("refuses path traversal in handles", async () => {
    await expect(
      provider.read({
        id: "../../outside",
        provider: provider.id,
        opaque: true,
        encrypted: false,
      }),
    ).rejects.toThrow("Invalid file handle");
  });
});
