import { defineActionErrors } from "@agent-native/core/action";
import { assertAccess } from "@agent-native/core/sharing";
import { and, desc, eq } from "drizzle-orm";

import {
  campaignSchema,
  checkCampaign,
  sourceSchema,
  type CampaignData,
} from "../../shared/consocial.js";
import { getDb, schema } from "../db/index.js";

export const studioErrors = defineActionErrors(
  "not_authenticated",
  "campaign_not_found",
  "revision_conflict",
  "locked_layer",
  "invalid_reference",
  "source_limit",
  "provider_unavailable",
  "setup_required",
  "export_not_ready",
  "invalid_attachment",
);
export async function requireCampaign(
  id: string,
  role: "viewer" | "editor" = "viewer",
) {
  await assertAccess("campaign", id, role);
  const [row] = await getDb()
    .select()
    .from(schema.campaigns)
    .where(eq(schema.campaigns.id, id))
    .limit(1);
  if (!row)
    studioErrors.noWrite("Campaign not found.", "campaign_not_found", {
      statusCode: 404,
    });
  return campaignSchema.parse(row);
}
export async function campaignResult(id: string) {
  const campaign = await requireCampaign(id);
  const [sources, revisions] = await Promise.all([
    getDb()
      .select()
      .from(schema.campaignSources)
      .where(eq(schema.campaignSources.campaignId, id)),
    getDb()
      .select({
        version: schema.campaignRevisions.version,
        note: schema.campaignRevisions.note,
        createdAt: schema.campaignRevisions.createdAt,
      })
      .from(schema.campaignRevisions)
      .where(eq(schema.campaignRevisions.campaignId, id))
      .orderBy(desc(schema.campaignRevisions.version))
      .limit(50),
  ]);
  return {
    campaign,
    sources: sources.map((source) => sourceSchema.parse(source)),
    revisions,
    checks: checkCampaign(campaign.data, campaign.mode),
  };
}
export async function validateReferences(id: string, data: CampaignData) {
  const sources = await getDb()
    .select({ id: schema.campaignSources.id })
    .from(schema.campaignSources)
    .where(eq(schema.campaignSources.campaignId, id));
  const known = new Set(sources.map((s) => s.id));
  for (const fact of data.brief.facts) {
    if (
      fact.sourceIds.some((source) => !known.has(source)) ||
      (fact.status === "source-backed" && !fact.sourceIds.length)
    )
      studioErrors.noWrite(
        "Every source-backed fact needs evidence from this campaign.",
        "invalid_reference",
      );
  }
  if (data.libraryId)
    await assertAccess("asset-library", data.libraryId, "viewer");
  if (data.composition.logoAssetId) {
    const [asset] = await getDb()
      .select()
      .from(schema.imageAssets)
      .where(eq(schema.imageAssets.id, data.composition.logoAssetId))
      .limit(1);
    if (!asset || !data.libraryId || asset.libraryId !== data.libraryId)
      studioErrors.noWrite(
        "Choose a logo from this campaign's brand kit.",
        "invalid_reference",
      );
    await assertAccess("asset-library", asset.libraryId, "viewer");
  }
  if (
    data.selectedConceptId &&
    !data.concepts.some((c) => c.id === data.selectedConceptId)
  )
    studioErrors.noWrite(
      "The selected concept does not belong to this campaign.",
      "invalid_reference",
    );
  if (
    new Set(data.composition.layers.map((l) => l.id)).size !==
    data.composition.layers.length
  )
    studioErrors.noWrite("Text layer IDs must be unique.", "invalid_reference");
}
export async function saveCampaignRevision(
  id: string,
  expectedVersion: number,
  data: CampaignData,
  title: string,
  note: string,
) {
  const now = new Date().toISOString();
  await getDb().transaction(async (tx) => {
    const changed = await tx
      .update(schema.campaigns)
      .set({ title, data, version: expectedVersion + 1, updatedAt: now })
      .where(
        and(
          eq(schema.campaigns.id, id),
          eq(schema.campaigns.version, expectedVersion),
        ),
      )
      .returning({ id: schema.campaigns.id });
    if (!changed.length)
      studioErrors.noWrite(
        "This draft changed while you were editing. Reload the latest version and apply your changes again.",
        "revision_conflict",
        { statusCode: 409 },
      );
    await tx
      .insert(schema.campaignRevisions)
      .values({
        campaignId: id,
        version: expectedVersion + 1,
        data,
        title,
        note,
        createdAt: now,
      });
  });
  return campaignResult(id);
}
