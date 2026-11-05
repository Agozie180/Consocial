import { isActionContractError } from "@agent-native/core/action";
import {
  mintAttachmentRef,
  attachmentFailureToError,
  isAttachmentError,
} from "@agent-native/core/private-blob";
import { getSession } from "@agent-native/core/server";
import { runWithRequestContext } from "@agent-native/core/server/request-context";
import { assertBodySize, createError, defineEventHandler } from "h3";

import { MAX_CAMPAIGN_FILE_BYTES } from "../../../../shared/campaign-intake.js";
import { inspectCampaignFile } from "../../../lib/campaign-attachments.js";

export default defineEventHandler(async (event) => {
  const session = await getSession(event);
  if (!session?.email)
    throw createError({
      statusCode: 401,
      message: "Sign in to upload campaign files.",
    });
  const origin = event.req.headers.get("origin");
  if (!origin || origin !== new URL(event.req.url).origin)
    throw createError({
      statusCode: 403,
      message: "Upload from this workspace.",
    });
  const contentType = event.req.headers.get("content-type") || "";
  if (!/^multipart\/form-data;/i.test(contentType))
    throw createError({ statusCode: 400, message: "Choose a file to upload." });
  assertBodySize(event, MAX_CAMPAIGN_FILE_BYTES + 64 * 1024);
  // Keep the multipart boundary when decoding the size-limited request stream.
  const form = await new Response(event.req.body, {
    headers: { "Content-Type": contentType },
  })
    .formData()
    .catch((error) => {
      if (error?.status === 413 || error?.statusCode === 413) throw error;
      throw createError({
        statusCode: 400,
        message: "This upload could not be read. Try selecting the file again.",
      });
    });
  const files = [...form.values()].filter(
    (value): value is File => typeof value !== "string",
  );
  if (files.length !== 1)
    throw createError({
      statusCode: 400,
      message: "Upload one file at a time.",
    });
  const part = files[0]!;
  // Discard platform paths, control characters and header delimiters.
  const filename = part.name
    .split(/[\\/]/)
    .pop()!
    .replace(/[\x00-\x1f\x7f";]/g, "_")
    .slice(0, 180);
  try {
    return await runWithRequestContext(
      { userEmail: session.email, orgId: session.orgId ?? undefined },
      async () => {
        const file = {
          data: Buffer.from(await part.arrayBuffer()),
          filename,
          mimeType: part.type,
          size: part.size,
        };
        const info = await inspectCampaignFile(file);
        const saved = await mintAttachmentRef({
          ...info,
          data: file.data,
          ownerEmail: session.email,
          orgId: session.orgId ?? null,
          metadata: { purpose: "consocial-campaign-source" },
        });
        if (saved.status !== "ok")
          throw attachmentFailureToError(saved, "save");
        return { ...info, ref: saved.ref };
      },
    );
  } catch (error) {
    if (isActionContractError(error) || isAttachmentError(error))
      throw createError({
        statusCode: error.statusCode,
        message: error.message,
        data: { errorCode: error.errorCode, details: error.details },
      });
    throw error;
  }
});
