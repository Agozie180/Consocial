import { defineAction } from "@agent-native/core/action";
import { accessFilter } from "@agent-native/core/sharing";
import { desc } from "drizzle-orm";
import { z } from "zod";

import { getDb, schema } from "../server/db/index.js";
export default defineAction({
  description: "List your recent Consocial campaigns, newest first.",
  schema: z.object({}),
  outputSchema: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      mode: z.string(),
      version: z.number(),
      approvedVersion: z.number().nullable(),
      updatedAt: z.string(),
    }),
  ),
  http: { method: "GET" },
  run: async () =>
    getDb()
      .select({
        id: schema.campaigns.id,
        title: schema.campaigns.title,
        mode: schema.campaigns.mode,
        version: schema.campaigns.version,
        approvedVersion: schema.campaigns.approvedVersion,
        updatedAt: schema.campaigns.updatedAt,
      })
      .from(schema.campaigns)
      .where(accessFilter(schema.campaigns, schema.campaignShares))
      .orderBy(desc(schema.campaigns.updatedAt))
      .limit(50),
});
