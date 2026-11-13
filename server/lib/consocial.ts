import { defineActionErrors } from "@agent-native/core/action";
import { assertAccess } from "@agent-native/core/sharing";
import { and, desc, eq, inArray } from "drizzle-orm";

import {
  evidenceProblem,
  normalizedExcerpt,
} from "../../shared/campaign-evidence.js";
import {
  campaignSchema,
  checkCampaign,
  sourceSchema,
  type CampaignData,
} from "../../shared/consocial.js";
import { getDb, schema } from "../db/index.js";
import { canReadDraftAsset, resolveDraftReadScope } from "./library-access.js";

export const studioErrors = defineActionErrors(
  "not_authenticated",
  "campaign_not_found",
  "source_not_found",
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
export async function campaignResult(
  id: string,
  options: { sourceText?: "full" | "excerpt"; excerptChars?: number } = {},
) {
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
  const sourceText = options.sourceText ?? "full";
  const excerptChars = options.excerptChars ?? 1800;
  return {
    campaign,
    sources: sources.map((source) => {
      const parsed = sourceSchema.parse(source);
      if (sourceText === "full" || parsed.text.length <= excerptChars)
        return parsed;
      return sourceSchema.parse({
        ...parsed,
        text: parsed.text.slice(0, excerptChars),
        textLength: parsed.text.length,
        textTruncated: true,
      });
    }),
    revisions,
    checks: checkCampaign(campaign.data, campaign.mode),
  };
}
export async function validateReferences(id: string, data: CampaignData) {
  const sources = await getDb()
    .select()
    .from(schema.campaignSources)
    .where(eq(schema.campaignSources.campaignId, id));
  for (const fact of data.brief.facts) {
    // Recover a literal quote for older exact-match facts without inventing evidence.
    if (fact.status === "source-backed" && !fact.evidence?.length) {
      const source = sources.find(
        (s) =>
          fact.sourceIds.includes(s.id) &&
          normalizedExcerpt(s.text).includes(normalizedExcerpt(fact.text)),
      );
      if (source && fact.text.trim())
        fact.evidence = [{ sourceId: source.id, quote: fact.text }];
    }
    const problem = evidenceProblem(fact, sources);
    if (problem) studioErrors.noWrite(problem, "invalid_reference");
  }
  if (data.libraryId)
    await assertAccess("asset-library", data.libraryId, "viewer");
  await resolveCampaignAssets(data);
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
  const imageIds = (data.composition.imageLayers ?? []).map((l) => l.id);
  if (new Set(imageIds).size !== imageIds.length)
    studioErrors.noWrite(
      "Image layer IDs must be unique.",
      "invalid_reference",
    );
  for (const concept of data.concepts) {
    if (concept.factIndexes?.some((index) => index >= data.brief.facts.length))
      studioErrors.noWrite(
        "Concept evidence must refer to facts in this brief.",
        "invalid_reference",
      );
  }
}

export async function resolveCampaignAssets(data: CampaignData) {
  const c = data.composition;
  const ids = [
    ...new Set(
      [
        c.logoAssetId,
        c.backgroundAssetId,
        ...(c.imageLayers ?? []).map((l) => l.assetId),
        ...(data.brief.requiredAssetIds ?? []),
      ].filter((id): id is string => Boolean(id)),
    ),
  ];
  if (!ids.length) return [];
  if (!data.libraryId)
    return studioErrors.noWrite(
      "Select a brand kit before using its images.",
      "invalid_reference",
    );
  await assertAccess("asset-library", data.libraryId, "viewer");
  const assets = await getDb()
    .select()
    .from(schema.imageAssets)
    .where(inArray(schema.imageAssets.id, ids));
  if (
    assets.length !== ids.length ||
    assets.some(
      (asset) =>
        asset.libraryId !== data.libraryId || asset.mediaType !== "image",
    )
  )
    studioErrors.noWrite(
      "Use available images from this campaign's selected kit.",
      "invalid_reference",
    );
  if (
    assets.some(
      (asset) => asset.role === "generated" && asset.status === "candidate",
    )
  ) {
    const scope = await resolveDraftReadScope([data.libraryId]);
    if (assets.some((asset) => !canReadDraftAsset(scope, asset)))
      studioErrors.noWrite(
        "This draft image is not available to your account.",
        "invalid_reference",
      );
  }
  return assets;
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
    await tx.insert(schema.campaignRevisions).values({
      campaignId: id,
      version: expectedVersion + 1,
      data,
      title,
      note,
      createdAt: now,
    });
  });
  return campaignResult(id, { sourceText: "excerpt" });
}
