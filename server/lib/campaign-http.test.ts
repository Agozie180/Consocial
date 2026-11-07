import { defineActionErrors } from "@agent-native/core/action";
import { attachmentFailureToError } from "@agent-native/core/private-blob";
import { ForbiddenError } from "@agent-native/core/sharing";
import { H3 } from "h3";
import { describe, expect, it } from "vitest";

import { withCampaignHttpErrors } from "./campaign-http.js";

async function responseFor(operation: () => Promise<unknown>) {
  const app = new H3();
  app.get("/download", () => withCampaignHttpErrors(operation));
  return app.request("http://localhost/download");
}

describe("Campaign binary route errors", () => {
  it("returns 403 without exposing the private campaign identifier", async () => {
    const response = await responseFor(async () => {
      throw new ForbiddenError("No access to campaign private-campaign-id");
    });
    expect(response.status).toBe(403);
    expect(await response.text()).not.toContain("private-campaign-id");
  });

  it("keeps a temporary storage failure retryable over HTTP", async () => {
    const response = await responseFor(async () => {
      throw attachmentFailureToError({
        status: "storageUnavailable",
        reason: "provider_unavailable",
        whoCanFix: "self_resolving",
      });
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      data: {
        errorCode: "attachment_storage_unavailable",
        details: { retryable: true, reason: "provider_unavailable" },
      },
    });
  });

  it("returns a missing original as 404", async () => {
    const response = await responseFor(async () => {
      throw attachmentFailureToError({
        status: "notFound",
        reason: "blob_missing",
      });
    });
    expect(response.status).toBe(404);
  });

  it("preserves the action's export-readiness status", async () => {
    const errors = defineActionErrors("export_not_ready");
    const response = await responseFor(async () => {
      errors.noWrite(
        "Complete the caption before exporting.",
        "export_not_ready",
        {
          statusCode: 409,
        },
      );
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      data: { errorCode: "export_not_ready" },
    });
  });

  it("passes through successful binary contents", async () => {
    const bytes = Buffer.from([137, 80, 78, 71]);
    const response = await responseFor(async () => bytes);
    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
  });
});
