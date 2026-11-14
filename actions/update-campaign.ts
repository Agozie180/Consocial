import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import {
  requireCampaign,
  saveCampaignRevision,
  validateReferences,
  studioErrors,
} from "../server/lib/consocial.js";
import { applyCampaignEdit } from "../shared/campaign-edit.js";
import {
  campaignDataSchema,
  campaignResultSchema,
  assertUnlocked,
  briefSchema,
  compositionSchema,
} from "../shared/consocial.js";
import { fitConceptLayers } from "../shared/meme-recipes.js";
export default defineAction({
  description:
    "Patch a campaign's brief, three evidence-linked concepts, composition, copy, delivery, or brand kit. Requires current expectedVersion; preserves omitted fields and locked layers. Every edit creates an immutable revision. Partial saves are allowed; a finished draft must have distinct concepts, a selected concept matching the canvas, exact visible wording in alt text, and no blocking creative or rules checks. Read get-campaign after saving to verify completion.",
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
      .describe(
        "Optional campaign name, at most 160 characters. Omit unless the user requested a rename. Design and copy belong in patch, never in this title.",
      ),
    patch: campaignDataSchema
      .partial()
      .extend({
        brief: briefSchema.partial().optional(),
        composition: compositionSchema.partial().optional(),
      })
      .describe(
        "Only fields to change. Omitted brief and composition properties are preserved, including locks and nullable fields. Supply complete arrays when changing layers, concepts, facts, rules or delivery.",
      ),
    reviewCopy: z
      .array(z.enum(["caption", "altText"]))
      .max(2)
      .optional()
      .describe(
        "Copy fields checked against the final design and brief. Supply both to confirm both; omitted means changed copy is current and unchanged copy becomes stale after a design change.",
      ),
    fitText: z
      .boolean()
      .optional()
      .describe(
        "Re-place the unlocked setup and payoff layers for the saved layout and auto-fit their font size and style after applying the patch. Use for new drafts and layout changes instead of hand-tuning coordinates. Locked and extra layers are unchanged.",
      ),
    note: z
      .string()
      .min(1)
      .max(250)
      .describe("Short description of this revision"),
  }),
  outputSchema: campaignResultSchema,
  errors: studioErrors,
  // The agent must not work around a locked-layer rejection by unlocking in a
  // second call. The shared UI proves a human click; chat/MCP asks for approval.
  allowPersistentApproval: false,
  needsApproval: async ({ id, patch }) => {
    if (!patch.composition) return false;
    const old = (await requireCampaign(id, "editor")).data.composition;
    const next = { ...old, ...patch.composition };
    return (
      (old.backgroundLocked && !next.backgroundLocked) ||
      (old.logoLocked && !next.logoLocked) ||
      old.layers.some(
        (layer) =>
          layer.locked &&
          next.layers.some((n) => n.id === layer.id && !n.locked),
      ) ||
      (old.imageLayers ?? []).some(
        (layer) =>
          layer.locked &&
          next.imageLayers?.some((n) => n.id === layer.id && !n.locked),
      )
    );
  },
  run: async ({
    id,
    expectedVersion,
    title,
    patch,
    note,
    reviewCopy,
    fitText,
  }) => {
    const old = await requireCampaign(id, "editor");
    if (old.version !== expectedVersion)
      studioErrors.noWrite(
        "Read the latest campaign before applying this edit.",
        "revision_conflict",
        { statusCode: 409 },
      );
    const effectivePatch = fitText
      ? {
          ...patch,
          composition: {
            ...patch.composition,
            layers: fitConceptLayers({
              ...old.data.composition,
              ...patch.composition,
            }),
          },
        }
      : patch;
    const data = campaignDataSchema.parse(
      applyCampaignEdit(old.data, effectivePatch, reviewCopy),
    );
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
