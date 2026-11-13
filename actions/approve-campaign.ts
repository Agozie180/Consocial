import { defineAction } from "@agent-native/core/action";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db/index.js";
import {
  campaignResult,
  requireCampaign,
  studioErrors,
} from "../server/lib/consocial.js";
import { campaignResultSchema, checkCampaign } from "../shared/consocial.js";
export default defineAction({
  description:
    "Record human approval of the exact current creative revision. Only call after the user asks to approve. This does not submit or publish anything.",
  schema: z.object({
    id: z.string().describe("Campaign ID"),
    expectedVersion: z
      .number()
      .int()
      .positive()
      .describe("Exact version reviewed"),
  }),
  outputSchema: campaignResultSchema,
  errors: studioErrors,
  needsApproval: true,
  allowPersistentApproval: false,
  run: async ({ id, expectedVersion }) => {
    const row = await requireCampaign(id, "editor");
    const blockers = checkCampaign(row.data, row.mode).filter(
      (c) => c.kind === "block",
    );
    if (blockers.length)
      studioErrors.noWrite(
        `Resolve before approval: ${blockers.map((c) => c.label).join(", ")}`,
        "export_not_ready",
      );
    const updated = await getDb()
      .update(schema.campaigns)
      .set({ approvedVersion: expectedVersion })
      .where(
        and(
          eq(schema.campaigns.id, id),
          eq(schema.campaigns.version, expectedVersion),
        ),
      )
      .returning({ id: schema.campaigns.id });
    if (!updated.length)
      studioErrors.noWrite(
        "The draft changed; review the latest revision.",
        "revision_conflict",
        { statusCode: 409 },
      );
    return campaignResult(id, { sourceText: "excerpt" });
  },
});
