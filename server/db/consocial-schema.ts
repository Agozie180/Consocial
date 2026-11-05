import {
  ownableColumns,
  createSharesTable,
} from "@agent-native/core/db/schema";
import {
  pgTable,
  text,
  integer,
  jsonb,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";

import type { CampaignData, Source } from "../../shared/consocial.js";

export const campaigns = pgTable(
  "consocial_campaigns",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    mode: text("mode").notNull(),
    intake: text("intake").notNull(),
    data: jsonb("data").$type<CampaignData>().notNull(),
    version: integer("version").notNull().default(1),
    approvedVersion: integer("approved_version"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    ...ownableColumns(),
  },
  (t) => [
    index("consocial_campaigns_owner_updated_idx").on(
      t.ownerEmail,
      t.updatedAt,
    ),
  ],
);
export const campaignShares = createSharesTable("consocial_campaign_shares");
export const campaignRevisions = pgTable(
  "consocial_revisions",
  {
    campaignId: text("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    data: jsonb("data").$type<CampaignData>().notNull(),
    title: text("title").notNull(),
    note: text("note").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.campaignId, t.version] })],
);
export const campaignSources = pgTable(
  "consocial_sources",
  {
    id: text("id").primaryKey(),
    campaignId: text("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    url: text("url"),
    title: text("title").notNull(),
    text: text("text").notNull(),
    status: text("status").$type<Source["status"]>().notNull(),
    retrievedAt: text("retrieved_at").notNull(),
    note: text("note").notNull(),
    links: jsonb("links").$type<string[]>().notNull(),
    attachment: jsonb("attachment").$type<Source["attachment"]>(),
    attachmentRef: text("attachment_ref"),
    attachmentOwner: text("attachment_owner"),
    attachmentOrg: text("attachment_org"),
  },
  (t) => [index("consocial_sources_campaign_idx").on(t.campaignId)],
);
