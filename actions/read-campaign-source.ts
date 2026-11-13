import { defineAction } from "@agent-native/core/action";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db/index.js";
import { requireCampaign, studioErrors } from "../server/lib/consocial.js";
import { sourceSchema } from "../shared/consocial.js";

export default defineAction({
  description:
    "Read the complete saved text and provenance for one campaign source. Use after get-campaign identifies a relevant source or truncated excerpt; use read-campaign-attachment for image vision.",
  schema: z.object({
    id: z.string().describe("Campaign ID"),
    sourceId: z.string().describe("Saved source ID from get-campaign"),
  }),
  outputSchema: sourceSchema,
  errors: studioErrors,
  http: { method: "GET" },
  run: async ({ id, sourceId }) => {
    await requireCampaign(id);
    const [source] = await getDb()
      .select()
      .from(schema.campaignSources)
      .where(
        and(
          eq(schema.campaignSources.campaignId, id),
          eq(schema.campaignSources.id, sourceId),
        ),
      )
      .limit(1);
    if (!source)
      studioErrors.noWrite(
        "Campaign source not found.",
        "source_not_found",
        { statusCode: 404 },
      );
    return sourceSchema.parse(source);
  },
});
