import { createGetDb } from "@agent-native/core/db";
import { registerIdentityColumns } from "@agent-native/core/org";
import { registerShareableResource } from "@agent-native/core/sharing";

import * as schema from "./schema.js";

export const getDb = createGetDb(schema);
export { schema };

registerIdentityColumns([{
  table: "consocial_sources", column: "attachment_owner",
  emailChange: "retain", offboard: "retain",
  reason: "Historical uploader scope sealed into an immutable AttachmentRef. Campaign sharing, not this field, grants access.",
}]);

registerShareableResource({
  type: "campaign", resourceTable: schema.campaigns, sharesTable: schema.campaignShares,
  displayName: "Campaign", titleColumn: "title", getResourcePath: row => `/studio/${row.id}`,
  agentRead: { actions: ["get-campaign"] }, getDb,
});

for (const type of ["asset-library", "image-library"] as const) {
  registerShareableResource({
    type,
    agentRead: { actions: ["get-library"] },
    resourceTable: schema.assetLibraries,
    sharesTable: schema.assetLibraryShares,
    displayName: "Asset Library",
    titleColumn: "title",
    getResourcePath: (library) => `/library/${library.id}`,
    getDb,
  });
}

registerShareableResource({
  type: "asset-template",
  resourceTable: schema.assetTemplates,
  sharesTable: schema.assetTemplateShares,
  displayName: "Template",
  titleColumn: "title",
  getResourcePath: (template) => `/templates/${template.id}`,
  getDb,
});
