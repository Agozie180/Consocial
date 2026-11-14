import { getSession } from "@agent-native/core/server";
import { runWithRequestContext } from "@agent-native/core/server/request-context";
// Binary/text download protocol. JSON app operations use shared actions.
import {
  defineEventHandler,
  getRouterParam,
  getQuery,
  setHeader,
  createError,
} from "h3";

import {
  checkCampaign,
  usesSecondPhoto,
} from "../../../../../shared/consocial.js";
import { withCampaignHttpErrors } from "../../../../lib/campaign-http.js";
import { resolveCampaignAssets } from "../../../../lib/consocial.js";
import {
  exportRevision,
  renderMemePng,
  assertCreativeReady,
} from "../../../../lib/meme-export.js";

export default defineEventHandler(async (event) => {
  const session = await getSession(event);
  if (!session)
    throw createError({
      statusCode: 401,
      statusMessage: "Sign in to download this meme.",
    });
  return withCampaignHttpErrors(() =>
    runWithRequestContext(
      { userEmail: session.email, orgId: session.orgId ?? undefined },
      async () => {
        const id = getRouterParam(event, "id") ?? "",
          query = getQuery(event),
          version = Number(query.version);
        if (!Number.isInteger(version) || version < 1)
          throw createError({
            statusCode: 400,
            statusMessage: "A saved revision is required.",
          });
        const { campaign, revision } = await exportRevision(id, version);
        assertCreativeReady(revision.data, campaign.mode);
        const filename =
          revision.title.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 70) ||
          "consocial";
        setHeader(event, "Cache-Control", "private, no-store");
        if (query.format === "txt") {
          const data = revision.data;
          const c = data.composition;
          const placed = new Set([
            c.logoAssetId,
            c.backgroundAssetId,
            ...(c.imageLayers ?? []).map((layer) => layer.assetId),
          ]);
          const assets = (await resolveCampaignAssets(data)).filter((asset) =>
            placed.has(asset.id),
          );
          const credits = [
            ...[
              c.backgroundAssetId ? null : c.background,
              usesSecondPhoto(c.layout) ? c.secondPhoto : null,
            ]
              .filter(Boolean)
              .map(
                (photo) => `${photo!.photographer} / Pexels — ${photo!.url}`,
              ),
            ...assets.map(
              (asset) =>
                `${asset.title || "Kit image"} — ${asset.role === "generated" ? "Generated image" : "Library reference"}${asset.sourceUrl ? ` — ${asset.sourceUrl}` : ""}`,
            ),
          ].join("\n");
          setHeader(event, "Content-Type", "text/plain; charset=utf-8");
          setHeader(
            event,
            "Content-Disposition",
            `attachment; filename="${filename}-v${version}.txt"`,
          );
          return `${revision.title} — version ${version}\n${campaign.approvedVersion === version ? "Approved creative" : "Draft export"}\n\nPOST COPY\n${data.caption}\n\nALT TEXT\n${data.altText}\n\nIMAGE CREDITS\n${credits}\n\nDELIVERY CHECKLIST\n${data.delivery.map((s) => `[${s.confirmed ? "x" : " "}] ${s.text}`).join("\n")}\n\nREVIEW NOTES\n${checkCampaign(
            data,
            campaign.mode,
          )
            .filter((c) => c.kind !== "pass")
            .map((c) => `${c.label}: ${c.detail}`)
            .join(
              "\n",
            )}\n\nNothing has been published or submitted by Consocial.\n`;
        }
        setHeader(event, "Content-Type", "image/png");
        setHeader(
          event,
          "Content-Disposition",
          `${query.preview === "1" ? "inline" : "attachment"}; filename="${filename}-v${version}.png"`,
        );
        return renderMemePng(id, version);
      },
    ),
  );
});
