import { defineAction } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { nanoid } from "nanoid";
import { z } from "zod";

import { getDb, schema } from "../server/db/index.js";
import { campaignResult, studioErrors } from "../server/lib/consocial.js";
import { exampleData, researchExamples } from "../shared/consocial-examples.js";
import { campaignResultSchema } from "../shared/consocial.js";
export default defineAction({
  description:
    "Open an explicitly labelled, pre-authored JoobEscrow or fictional brand sample. Uses a November 4 research snapshot and a credited Pexels image; does not claim fresh agent research.",
  schema: z.object({
    example: z
      .enum(["joob", "brand"])
      .describe(
        "joob = researched contest sample; brand = fictional Monday Club sample",
      ),
  }),
  outputSchema: campaignResultSchema,
  errors: studioErrors,
  run: async ({ example }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail)
      studioErrors.noWrite("Sign in to open a sample.", "not_authenticated", {
        statusCode: 401,
      });
    const id = nanoid(),
      sourceId = nanoid(),
      now = new Date().toISOString(),
      data = exampleData(example),
      brand = example === "brand";
    const title = brand
      ? "Monday Club · sample"
      : "The trust-me contract · sample";
    const intake = brand
      ? "Sample brand campaign for fictional Monday Club coffee. Playful office humor."
      : researchExamples[0].note;
    data.brief.facts = [
      {
        text: data.brief.summary,
        sourceIds: [sourceId],
        status: brand ? "user-supplied" : "source-backed",
        evidence: [{ sourceId, quote: data.brief.summary }],
      },
    ];
    data.concepts = data.concepts.map((idea) => ({
      ...idea,
      factIndexes: [0],
    }));
    await getDb().transaction(async (tx) => {
      await tx.insert(schema.campaigns).values({
        id,
        title,
        mode: brand ? "brand" : "contest",
        intake,
        data,
        ownerEmail,
        orgId: getRequestOrgId(),
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(schema.campaignSources).values({
        id: sourceId,
        campaignId: id,
        url: brand ? null : researchExamples[0].url,
        title: brand
          ? "Fictional brand sample"
          : "JoobEscrow research snapshot",
        text: intake + "\n" + data.brief.summary,
        status: brand ? "user-supplied" : "research-snapshot",
        retrievedAt: brand ? now : "2026-11-04",
        note: brand
          ? "Pre-authored example. Not a real company."
          : "Imported from the supplied November 4, 2026 research. Only the research date is known; current rules have not been rechecked.",
        links: brand
          ? []
          : ["https://www.joobescrow.com/", "https://www.joobescrow.com/faq"],
      });
      await tx.insert(schema.campaignRevisions).values({
        campaignId: id,
        version: 1,
        data,
        title,
        note: "Opened pre-authored sample",
        createdAt: now,
      });
    });
    return campaignResult(id);
  },
});
