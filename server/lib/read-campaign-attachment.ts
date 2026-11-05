import {
  resolveAttachment,
  unwrapAttachment,
} from "@agent-native/core/private-blob";
import { and, eq } from "drizzle-orm";

import { getDb, schema } from "../db/index.js";
import { requireCampaign, studioErrors } from "./consocial.js";

export async function openCampaignAttachment(id: string, sourceId: string) {
  await requireCampaign(id);
  const [source] = await getDb()
    .select()
    .from(schema.campaignSources)
    .where(
      and(
        eq(schema.campaignSources.campaignId, id),
        eq(schema.campaignSources.id, sourceId),
      ),
    )
    .limit(1);
  if (!source?.attachmentRef || !source.attachmentOwner)
    studioErrors.noWrite(
      "This source does not have an uploaded file.",
      "invalid_attachment",
      { statusCode: 404 },
    );
  // Campaign access is checked first. Stored uploader scope lets invited viewers
  // read a campaign's source without granting access to other uploader files.
  const file = unwrapAttachment(
    await resolveAttachment(source.attachmentRef!, {
      ownerEmail: source.attachmentOwner!,
      orgId: source.attachmentOrg,
    }),
  );
  return { file, source };
}
