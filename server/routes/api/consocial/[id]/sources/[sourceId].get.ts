import { getSession } from "@agent-native/core/server";
import { runWithRequestContext } from "@agent-native/core/server/request-context";
import {
  createError,
  defineEventHandler,
  getRouterParam,
  getQuery,
  setHeader,
} from "h3";
import sharp from "sharp";

import { openCampaignAttachment } from "../../../../../lib/read-campaign-attachment.js";
import { withCampaignHttpErrors } from "../../../../../lib/campaign-http.js";

export default defineEventHandler(async (event) => {
  const session = await getSession(event);
  if (!session?.email)
    throw createError({
      statusCode: 401,
      message: "Sign in to open this file.",
    });
  return withCampaignHttpErrors(() => runWithRequestContext(
    { userEmail: session.email, orgId: session.orgId ?? undefined },
    async () => {
      const { file } = await openCampaignAttachment(
        getRouterParam(event, "id")!,
        getRouterParam(event, "sourceId")!,
      );
      setHeader(event, "Cache-Control", "private, no-store");
      setHeader(event, "X-Content-Type-Options", "nosniff");
      if (
        getQuery(event).preview === "1" &&
        file.mimeType?.startsWith("image/")
      ) {
        setHeader(event, "Content-Type", "image/webp");
        return sharp(file.data, { limitInputPixels: 30_000_000 })
          .rotate()
          .resize({
            width: 720,
            height: 900,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 80 })
          .toBuffer();
      }
      setHeader(
        event,
        "Content-Type",
        file.mimeType || "application/octet-stream",
      );
      setHeader(
        event,
        "Content-Disposition",
        `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
      );
      return file.data;
    },
  ));
});
