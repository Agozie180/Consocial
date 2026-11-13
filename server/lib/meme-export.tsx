import { ssrfSafeFetch } from "@agent-native/core/extensions/url-safety";
import { and, eq } from "drizzle-orm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  checkCampaign,
  type CampaignData,
  type Campaign,
} from "../../shared/consocial.js";
import { MemeArtwork } from "../../shared/MemeArtwork.js";
import { getDb, schema } from "../db/index.js";
import {
  requireCampaign,
  resolveCampaignAssets,
  studioErrors,
} from "./consocial.js";
import { renderMemeText } from "./meme-text.js";
import { boundedBody } from "./source-reader.js";
import { getObject } from "./storage.js";

export async function exportRevision(id: string, version: number) {
  const campaign = await requireCampaign(id);
  const [revision] = await getDb()
    .select()
    .from(schema.campaignRevisions)
    .where(
      and(
        eq(schema.campaignRevisions.campaignId, id),
        eq(schema.campaignRevisions.version, version),
      ),
    )
    .limit(1);
  if (!revision)
    studioErrors.noWrite("Export revision not found.", "campaign_not_found", {
      statusCode: 404,
    });
  return { campaign, revision };
}
// Used by both the action and binary download route. Knowing a URL must not
// bypass the same completion checks shown in the studio.
export function assertCreativeReady(
  data: CampaignData,
  mode: Campaign["mode"],
) {
  const problems = checkCampaign(data, mode).filter(
    (check) => check.group === "creative" && check.kind === "block",
  );
  if (problems.length)
    studioErrors.noWrite(
      problems.map((check) => check.detail).join(" "),
      "export_not_ready",
    );
}
async function photoDataUri(url: string) {
  if (
    new URL(url).hostname !== "images.pexels.com" ||
    !url.startsWith("https://")
  )
    studioErrors.noWrite(
      "The image is not a Pexels stock photo.",
      "invalid_reference",
    );
  const response = await ssrfSafeFetch(url, {
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok)
    studioErrors.noWrite(
      "The selected photo could not be downloaded. Try another photo.",
      "provider_unavailable",
      { statusCode: 502 },
    );
  const raw = await boundedBody(response, 12_000_000);
  const sharp = (await import("sharp")).default;
  const jpeg = await sharp(raw, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: 1600, withoutEnlargement: true })
    .jpeg({ quality: 90 })
    .toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}
export async function renderMemePng(id: string, version: number) {
  const { campaign, revision } = await exportRevision(id, version),
    c = revision.data.composition;
  assertCreativeReady(revision.data, campaign.mode);
  if (
    checkCampaign(revision.data, "brand").some((c) =>
      c.id.startsWith("overflow-"),
    )
  )
    studioErrors.noWrite(
      "A text layer extends beyond the canvas. Move or resize it before export.",
      "export_not_ready",
    );
  const sharp = (await import("sharp")).default;
  const assets = await resolveCampaignAssets(revision.data);
  const entries = await Promise.all(
    assets.map(async (asset) => {
      const png = await sharp(await getObject(asset.objectKey), {
        limitInputPixels: 40_000_000,
      })
        .rotate()
        .resize({
          width: 1800,
          height: 1800,
          fit: "inside",
          withoutEnlargement: true,
        })
        .png()
        .toBuffer();
      return [
        asset.id,
        `data:image/png;base64,${png.toString("base64")}`,
      ] as const;
    }),
  );
  const assetHrefs = Object.fromEntries(entries);
  const [photoHref, secondHref] = await Promise.all([
    c.backgroundAssetId
      ? assetHrefs[c.backgroundAssetId]
      : c.background
        ? photoDataUri(c.background.src)
        : undefined,
    c.layout === "split" && c.secondPhoto
      ? photoDataUri(c.secondPhoto.src)
      : undefined,
  ]);
  const svg = renderToStaticMarkup(
    <MemeArtwork
      composition={c}
      photoHref={photoHref}
      secondHref={secondHref}
      logoHref={c.logoAssetId ? assetHrefs[c.logoAssetId] : undefined}
      assetHrefs={assetHrefs}
      renderText={renderMemeText}
    />,
  );
  return sharp(Buffer.from(svg)).png().toBuffer();
}
