import { defineAction } from "@agent-native/core/action";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db/index.js";
import {
  requireCampaign,
  saveCampaignRevision,
  validateReferences,
  studioErrors,
} from "../server/lib/consocial.js";
import { campaignResultSchema } from "../shared/consocial.js";
export default defineAction({
  description:
    "Restore an earlier campaign revision as a new version. Use only when the user explicitly asks to restore history; this replaces the full design, including locks.",
  schema: z.object({
    id: z.string().describe("Campaign ID"),
    expectedVersion: z.number().int().positive().describe("Current version"),
    version: z
      .number()
      .int()
      .positive()
      .describe("Historical version to restore"),
  }),
  outputSchema: campaignResultSchema,
  errors: studioErrors,
  needsApproval: true,
  allowPersistentApproval: false,
  run: async ({ id, expectedVersion, version }) => {
    await requireCampaign(id, "editor");
    const [row] = await getDb()
      .select()
      .from(schema.campaignRevisions)
      .where(
        and(
          eq(schema.campaignRevisions.campaignId, id),
          eq(schema.campaignRevisions.version, version),
        ),
      )
      .limit(1);
    if (!row)
      studioErrors.noWrite(
        "That revision was not found.",
        "campaign_not_found",
        { statusCode: 404 },
      );
    await validateReferences(id, row.data);
    return saveCampaignRevision(
      id,
      expectedVersion,
      row.data,
      row.title,
      `Restored version ${version}`,
    );
  },
});
