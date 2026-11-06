import { ssrfSafeFetch } from "@agent-native/core/extensions/url-safety";
import { and, eq } from "drizzle-orm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { checkCampaign, type CampaignData, type Campaign } from "../../shared/consocial.js";
import { MemeArtwork } from "../../shared/MemeArtwork.js";
import { getDb, schema } from "../db/index.js";
import { requireCampaign, studioErrors } from "./consocial.js";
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
export function assertCreativeReady(data: CampaignData, mode: Campaign["mode"]) {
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
  const [photoHref, secondHref] = await Promise.all([
    photoDataUri(c.background!.src),
    c.secondPhoto ? photoDataUri(c.secondPhoto.src) : undefined,
  ]);
  let logoHref: string | undefined;
  const sharp = (await import("sharp")).default;
  if (c.logoAssetId) {
    const { assertAccess } = await import("@agent-native/core/sharing");
    const [asset] = await getDb()
      .select()
      .from(schema.imageAssets)
      .where(eq(schema.imageAssets.id, c.logoAssetId))
      .limit(1);
    if (
      !asset ||
      !revision.data.libraryId ||
      asset.libraryId !== revision.data.libraryId
    )
      studioErrors.noWrite(
        "This revision's logo is unavailable.",
        "invalid_reference",
      );
    await assertAccess("asset-library", asset.libraryId, "viewer");
    const png = await sharp(await getObject(asset.objectKey))
      .resize({ width: 400, withoutEnlargement: true })
      .png()
      .toBuffer();
    logoHref = `data:image/png;base64,${png.toString("base64")}`;
  }
  const svg = renderToStaticMarkup(
    <MemeArtwork
      composition={c}
      photoHref={photoHref}
      secondHref={secondHref}
      logoHref={logoHref}
    />,
  );
  return sharp(Buffer.from(svg)).png().toBuffer();
}
