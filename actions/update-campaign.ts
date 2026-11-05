import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import {
  requireCampaign,
  saveCampaignRevision,
  validateReferences,
  studioErrors,
} from "../server/lib/consocial.js";
import {
  campaignDataSchema,
  campaignResultSchema,
  assertUnlocked,
} from "../shared/consocial.js";
export default defineAction({
  description:
    "Patch a campaign's brief, three concepts, composition, copy, delivery, or brand kit. Requires current expectedVersion; preserves omitted fields and locked layers. Every edit creates an immutable revision.",
  schema: z.object({
    id: z.string().describe("Campaign ID"),
    expectedVersion: z
      .number()
      .int()
      .positive()
      .describe(
        "Current version from get-campaign; stale edits fail with a conflict",
      ),
    title: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .optional()
      .describe("Optional new title"),
    patch: campaignDataSchema
      .partial()
      .describe(
        "Only the fields to change; include complete nested objects for any changed field",
      ),
    note: z
      .string()
      .min(1)
      .max(250)
      .describe("Short description of this revision"),
  }),
  outputSchema: campaignResultSchema,
  errors: studioErrors,
  run: async ({ id, expectedVersion, title, patch, note }) => {
    const old = await requireCampaign(id, "editor");
    if (old.version !== expectedVersion)
      studioErrors.noWrite(
        "Read the latest campaign before applying this edit.",
        "revision_conflict",
        { statusCode: 409 },
      );
    const data = campaignDataSchema.parse({ ...old.data, ...patch });
    try {
      assertUnlocked(old.data.composition, data.composition);
    } catch (error) {
      studioErrors.noWrite((error as Error).message, "locked_layer", {
        statusCode: 409,
      });
    }
    await validateReferences(id, data);
    return saveCampaignRevision(
      id,
      expectedVersion,
      data,
      title ?? old.title,
      note,
    );
  },
});
