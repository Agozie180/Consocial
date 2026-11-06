import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { requireCampaign, studioErrors } from "../server/lib/consocial.js";
import { exportRevision, assertCreativeReady } from "../server/lib/meme-export.js";
import { checkSchema, checkCampaign } from "../shared/consocial.js";
export default defineAction({
  description:
    "Prepare downloadable PNG and text delivery links for an exact saved revision. Includes caption, alt text, credits, and outstanding submission steps; never publishes or claims submission.",
  schema: z.object({
    id: z.string().describe("Campaign ID"),
    version: z
      .number()
      .int()
      .positive()
      .describe("Exact saved version to export"),
  }),
  outputSchema: z.object({
    id: z.string(),
    version: z.number(),
    approved: z.boolean(),
    imageUrl: z.string(),
    copyUrl: z.string(),
    caption: z.string(),
    altText: z.string(),
    checks: z.array(checkSchema),
  }),
  errors: studioErrors,
  run: async ({ id, version }) => {
    const campaign = await requireCampaign(id);
    const { revision } = await exportRevision(id, version);
    const checks = checkCampaign(revision.data, campaign.mode);
    assertCreativeReady(revision.data, campaign.mode);
    return {
      id,
      version,
      approved: campaign.approvedVersion === version,
      imageUrl: `/api/consocial/${id}/export?version=${version}&format=png`,
      copyUrl: `/api/consocial/${id}/export?version=${version}&format=txt`,
      caption: revision.data.caption,
      altText: revision.data.altText,
      checks,
    };
  },
});
