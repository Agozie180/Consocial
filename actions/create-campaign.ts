import { defineAction } from "@agent-native/core/action";
import { ATTACHMENT_REF_MAX_CHARS } from "@agent-native/core/private-blob";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { nanoid } from "nanoid";
import { z } from "zod";

import { getDb, schema } from "../server/db/index.js";
import { sourceFromAttachment } from "../server/lib/campaign-attachments.js";
import { campaignResult, studioErrors } from "../server/lib/consocial.js";
import { extractUrls } from "../server/lib/source-reader.js";
import { MAX_CAMPAIGN_FILES } from "../shared/campaign-intake.js";
import {
  emptyCampaignData,
  campaignResultSchema,
} from "../shared/consocial.js";

export default defineAction({
  description:
    "Create a private Consocial contest or brand campaign from a user's brief. Then read sources, save three concepts, source a Pexels photo, and design the meme.",
  schema: z
    .object({
      title: z.string().trim().min(1).max(160).describe("Campaign name"),
      mode: z
        .enum(["contest", "brand"])
        .describe("Creator contest or brand campaign"),
      intake: z
        .string()
        .trim()
        .max(15000)
        .describe("User's pasted brief, links, and creative instructions"),
      attachments: z
        .array(z.string().max(ATTACHMENT_REF_MAX_CHARS))
        .max(MAX_CAMPAIGN_FILES)
        .optional()
        .describe(
          "Complete AttachmentRefs returned by file upload; never truncate them",
        ),
    })
    .refine(
      (v) => v.intake.trim() || v.attachments?.length,
      "Add a brief, link, or file",
    ),
  outputSchema: campaignResultSchema,
  errors: studioErrors,
  link: ({ result }) => ({
    url: `/studio/${result.campaign.id}`,
    label: result.campaign.title,
  }),
  run: async ({ title, mode, intake, attachments = [] }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail)
      studioErrors.noWrite(
        "Sign in to create a campaign.",
        "not_authenticated",
        { statusCode: 401 },
      );
    const id = nanoid(),
      now = new Date().toISOString(),
      data = emptyCampaignData(title, mode);
    const uploaded: Awaited<ReturnType<typeof sourceFromAttachment>>[] = [];
    for (const ref of [...new Set(attachments)])
      uploaded.push(await sourceFromAttachment(ref));
    await getDb().transaction(async (tx) => {
      await tx.insert(schema.campaigns).values({
        id,
        title,
        mode,
        intake,
        data,
        ownerEmail,
        orgId: getRequestOrgId(),
        createdAt: now,
        updatedAt: now,
      });
      if (intake.trim())
        await tx.insert(schema.campaignSources).values({
          id: nanoid(),
          campaignId: id,
          url: null,
          title: "Your creative brief",
          text: intake,
          status: "user-supplied",
          retrievedAt: now,
          note: "Supplied by the user; external claims have not been independently checked.",
          links: extractUrls(intake),
        });
      for (const source of uploaded)
        await tx
          .insert(schema.campaignSources)
          .values({
            ...source,
            id: nanoid(),
            campaignId: id,
            url: null,
            retrievedAt: now,
          });
      await tx.insert(schema.campaignRevisions).values({
        campaignId: id,
        version: 1,
        data,
        title,
        note: "Campaign created",
        createdAt: now,
      });
    });
    return campaignResult(id, { sourceText: "excerpt" });
  },
});
