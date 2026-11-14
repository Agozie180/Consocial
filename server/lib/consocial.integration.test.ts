import {
  actionCallIntent,
  preparedCallNeedsApproval,
} from "@agent-native/core/action";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import {
  beforeAll,
  afterAll,
  beforeEach,
  describe,
  it,
  expect,
  vi,
} from "vitest";

import { exampleData } from "../../shared/consocial-examples.js";
import * as tables from "../db/consocial-schema.js";

const state = vi.hoisted(() => ({
  db: null as any,
  email: "creator@example.test",
}));
vi.mock("../db/index.js", () => ({ getDb: () => state.db, schema: tables }));
vi.mock("@agent-native/core/sharing", () => ({
  assertAccess: async (_type: string, id: string) => {
    const [row] = await state.db
      .select()
      .from(tables.campaigns)
      .where(eq(tables.campaigns.id, id));
    if (!row || row.ownerEmail !== state.email)
      throw new Error("Access denied");
  },
}));
import approveCampaign from "../../actions/approve-campaign.js";
import exportCampaign from "../../actions/export-campaign.js";
import importSource from "../../actions/import-campaign-source.js";
import restoreCampaign from "../../actions/restore-campaign.js";
import updateCampaign from "../../actions/update-campaign.js";
import {
  requireCampaign,
  saveCampaignRevision,
  campaignResult,
} from "./consocial.js";
import { renderMemePng, assertCreativeReady } from "./meme-export.js";
import { openCampaignAttachment } from "./read-campaign-attachment.js";

let client: PGlite;
beforeAll(async () => {
  client = new PGlite();
  state.db = drizzle(client, { schema: tables });
  await client.exec(`CREATE TABLE consocial_campaigns (id text primary key, title text not null, mode text not null, intake text not null, data jsonb not null, version integer not null default 1, approved_version integer, created_at text not null, updated_at text not null, owner_email text not null, org_id text, visibility text not null default 'private');
    CREATE TABLE consocial_revisions (campaign_id text not null, version integer not null, data jsonb not null, title text not null, note text not null, created_at text not null, primary key(campaign_id,version));
    CREATE TABLE consocial_sources (id text primary key, campaign_id text not null, url text, title text not null, text text not null, status text not null, retrieved_at text not null, note text not null, links jsonb not null, attachment jsonb, attachment_ref text, attachment_owner text, attachment_org text);`);
}, 30000);
afterAll(async () => {
  await client.close();
});
beforeEach(async () => {
  state.email = "creator@example.test";
  await client.exec(
    "TRUNCATE consocial_campaigns, consocial_revisions, consocial_sources",
  );
  const data = exampleData("brand"),
    now = new Date().toISOString();
  await state.db.insert(tables.campaigns).values({
    id: "test-campaign",
    title: "Brand draft",
    mode: "brand",
    intake: "Test brief",
    data,
    ownerEmail: state.email,
    version: 1,
    createdAt: now,
    updatedAt: now,
  });
  await state.db.insert(tables.campaignRevisions).values({
    campaignId: "test-campaign",
    version: 1,
    data,
    title: "Brand draft",
    note: "Created",
    createdAt: now,
  });
});
describe("Transactional campaign revisions", () => {
  it("accepts a nested patch without treating omitted locks or nullable fields as changes", async () => {
    const data = exampleData("brand");
    data.composition.backgroundLocked = true;
    data.composition.logoLocked = true;
    data.composition.layers[0].locked = true;
    await saveCampaignRevision(
      "test-campaign",
      1,
      data,
      "Locked draft",
      "Manual locks",
    );
    const args = {
      id: "test-campaign",
      expectedVersion: 2,
      patch: {
        brief: { audience: "Remote workers" },
        composition: { aspect: "portrait" as const },
      },
      note: "Resize while preserving the locked content",
    };
    const intent = await actionCallIntent(updateCampaign, args);
    if (!intent.valid) throw intent.error;
    expect(
      await preparedCallNeedsApproval(updateCampaign, intent, {
        caller: "tool",
      } as any),
    ).toBe(false);
    await updateCampaign.run(args, {} as any);
    const saved = (await campaignResult("test-campaign")).campaign;
    expect(saved.version).toBe(3);
    expect(saved.data.brief).toEqual({
      ...data.brief,
      audience: "Remote workers",
    });
    expect(saved.data.composition).toEqual({
      ...data.composition,
      aspect: "portrait",
    });
    expect(saved.data.caption).toBe(data.caption);
    expect(saved.data.altText).toBe(data.altText);
    expect(saved.data.copyReview).toEqual({ caption: false, altText: false });
    const unlockIntent = await actionCallIntent(updateCampaign, {
      id: "test-campaign",
      expectedVersion: 3,
      patch: { composition: { backgroundLocked: false } },
      note: "Explicit unlock",
    });
    if (!unlockIntent.valid) throw unlockIntent.error;
    expect(
      await preparedCallNeedsApproval(updateCampaign, unlockIntent, {
        caller: "tool",
      } as any),
    ).toBe(true);
    await expect(
      updateCampaign.run(
        {
          id: "test-campaign",
          expectedVersion: 3,
          patch: { composition: { overlay: 0.7 } },
          note: "Change a locked photo",
        },
        {} as any,
      ),
    ).rejects.toThrow(/Background is locked/);
    expect((await campaignResult("test-campaign")).campaign.version).toBe(3);
  });
  it("fits unlocked setup and payoff to the saved layout when fitText is requested", async () => {
    const data = exampleData("brand");
    data.composition.layers[0].locked = true;
    await saveCampaignRevision("test-campaign", 1, data, "Draft", "Lock");
    const locked = data.composition.layers[0];
    const updated = await updateCampaign.run(
      {
        id: "test-campaign",
        expectedVersion: 2,
        patch: { composition: { layout: "poster" } },
        fitText: true,
        note: "Poster layout",
      },
      {} as any,
    );
    const [setup, payoff] = updated.campaign.data.composition.layers;
    expect(setup).toEqual(locked);
    expect(payoff).toMatchObject({
      text: data.composition.layers[1].text,
      style: "impact",
      color: "#ffffff",
      align: "center",
    });
    expect(
      updated.checks.filter((check) => check.id.startsWith("overflow-")),
    ).toEqual([]);
  });
  it("blocks stale delivery through the action and download guard, then records explicit review", async () => {
    const old = (await campaignResult("test-campaign")).campaign;
    const composition = structuredClone(old.data.composition);
    composition.layers[0].text = "A new setup about another meeting.";
    const updated = await updateCampaign.run(
      {
        id: old.id,
        expectedVersion: 1,
        patch: { composition, copyReview: { caption: true, altText: true } },
        note: "Different concept",
      },
      {} as any,
    );
    expect(updated.campaign.data.caption).toBe(old.data.caption);
    expect(updated.campaign.data.copyReview).toEqual({
      caption: false,
      altText: false,
    });
    await expect(
      exportCampaign.run({ id: old.id, version: 2 }, {} as any),
    ).rejects.toThrow(/changed/);
    await expect(renderMemePng(old.id, 2)).rejects.toThrow(/changed/);
    const reviewed = await updateCampaign.run(
      {
        id: old.id,
        expectedVersion: 2,
        patch: {
          altText: `A frustrated office worker throws papers. Visible text: ${updated.campaign.data.composition.layers.map((layer) => layer.text).join(" ")}`,
        },
        reviewCopy: ["caption", "altText"],
        note: "Checked delivery text",
      },
      {} as any,
    );
    expect(reviewed.campaign.data.copyReview).toEqual({
      caption: true,
      altText: true,
    });
    expect(
      (await exportCampaign.run({ id: old.id, version: 3 }, {} as any)).version,
    ).toBe(3);
  });
  it("refuses to label pasted evidence as a retrieved source", async () => {
    const source = await importSource.run(
      { id: "test-campaign", text: "The deadline is November 9." },
      {} as any,
    );
    const data = (await campaignResult("test-campaign")).campaign.data;
    data.brief.facts = [
      {
        text: "Deadline November 9",
        status: "source-backed",
        sourceIds: [source.id],
      },
    ];
    await expect(
      updateCampaign.run(
        {
          id: "test-campaign",
          expectedVersion: 1,
          patch: { brief: data.brief },
          note: "Bad attribution",
        },
        {} as any,
      ),
    ).rejects.toThrow(/user supplied/);
    data.brief.facts[0].status = "user-supplied";
    data.brief.facts[0].evidence = [
      { sourceId: source.id, quote: "The deadline is November 9." },
    ];
    const saved = await updateCampaign.run(
      {
        id: "test-campaign",
        expectedVersion: 1,
        patch: { brief: data.brief },
        note: "User-supplied rule",
      },
      {} as any,
    );
    expect(saved.campaign.data.brief.facts[0].evidence).toHaveLength(1);
  });
  it("requires an explicit human decision for approval and history restore", async () => {
    for (const action of [approveCampaign, restoreCampaign]) {
      const intent = await actionCallIntent(action as any, {
        id: "test-campaign",
        expectedVersion: 1,
        version: 1,
      });
      if (!intent.valid) throw intent.error;
      expect(
        await preparedCallNeedsApproval(action as any, intent, {
          caller: "tool",
        } as any),
      ).toBe(true);
      expect(action.allowPersistentApproval).toBe(false);
    }
  });
  it("requires framework approval for a separate unlock, without requiring it for ordinary edits", async () => {
    const data = exampleData("brand");
    data.composition.layers[0].locked = true;
    data.composition.backgroundLocked = true;
    data.composition.logoLocked = true;
    await saveCampaignRevision(
      "test-campaign",
      1,
      data,
      "Locked",
      "Human locks",
    );
    for (const target of ["text", "background", "logo"]) {
      const composition = structuredClone(data.composition);
      if (target === "text") composition.layers[0].locked = false;
      if (target === "background") composition.backgroundLocked = false;
      if (target === "logo") composition.logoLocked = false;
      const intent = await actionCallIntent(updateCampaign, {
        id: "test-campaign",
        expectedVersion: 2,
        patch: { composition },
        note: "Unlock",
      });
      if (!intent.valid) throw intent.error;
      expect(
        await preparedCallNeedsApproval(updateCampaign, intent, {
          caller: "tool",
        } as any),
      ).toBe(true);
    }
    const intent = await actionCallIntent(updateCampaign, {
      id: "test-campaign",
      expectedVersion: 2,
      patch: { caption: "Ordinary copy edit" },
      note: "Copy",
    });
    if (!intent.valid) throw intent.error;
    expect(
      await preparedCallNeedsApproval(updateCampaign, intent, {
        caller: "tool",
      } as any),
    ).toBe(false);
    expect(updateCampaign.allowPersistentApproval).toBe(false);
  });
  it("saves incomplete work but refuses approval, export links, and direct PNG downloads", async () => {
    const result = await updateCampaign.run(
      {
        id: "test-campaign",
        expectedVersion: 1,
        patch: { caption: " ", altText: "" },
        note: "Partial draft",
      },
      {} as any,
    );
    expect(result.campaign.version).toBe(2);
    expect(
      result.checks.filter((c) => c.kind === "block").map((c) => c.id),
    ).toContain("caption");
    await expect(
      approveCampaign.run(
        { id: "test-campaign", expectedVersion: 2 },
        {} as any,
      ),
    ).rejects.toThrow(/Resolve before approval/);
    await expect(
      exportCampaign.run({ id: "test-campaign", version: 2 }, {} as any),
    ).rejects.toThrow(/caption/);
    await expect(renderMemePng("test-campaign", 2)).rejects.toThrow(/caption/);
    // An older complete revision remains exportable; approval is never implied.
    const old = await exportCampaign.run(
      { id: "test-campaign", version: 1 },
      {} as any,
    );
    expect(old.version).toBe(1);
    expect(old.approved).toBe(false);
  });
  it("rejects overflowing text at the download boundary before fetching photos", async () => {
    const data = exampleData("brand");
    data.composition.layers[0].x = 90;
    await saveCampaignRevision(
      "test-campaign",
      1,
      data,
      "Overflow",
      "Moved text",
    );
    expect(() => assertCreativeReady(data, "brand")).toThrow(/resize/);
    await expect(renderMemePng("test-campaign", 2)).rejects.toThrow(/resize/);
  });
  it("keeps the source limit under concurrent imports", async () => {
    const outcomes = await Promise.allSettled(
      Array.from({ length: 14 }, (_, index) =>
        importSource.run(
          { id: "test-campaign", text: `Source ${index}` },
          {} as any,
        ),
      ),
    );
    expect(
      outcomes.filter((outcome) => outcome.status === "fulfilled"),
    ).toHaveLength(12);
    expect((await campaignResult("test-campaign")).sources).toHaveLength(12);
  });
  it("never exposes private file handles or uploader scope in campaign results", async () => {
    await state.db.insert(tables.campaignSources).values({
      id: "private-source",
      campaignId: "test-campaign",
      title: "Uploaded brief",
      text: "Source text",
      status: "user-supplied",
      note: "Uploaded",
      retrievedAt: new Date().toISOString(),
      links: [],
      attachment: { filename: "brief.txt", mimeType: "text/plain", size: 12 },
      attachmentRef: "opaque-private-reference",
      attachmentOwner: state.email,
    });
    const source = (await campaignResult("test-campaign")).sources[0];
    expect(source.attachment?.filename).toBe("brief.txt");
    expect(source).not.toHaveProperty("attachmentRef");
    expect(source).not.toHaveProperty("attachmentOwner");
  });
  it("bounds source text for agent reads while preserving an explicit full read", async () => {
    await state.db.insert(tables.campaignSources).values({
      id: "long-source",
      campaignId: "test-campaign",
      title: "Long rules",
      text: "rule ".repeat(600),
      status: "user-supplied",
      note: "Pasted",
      retrievedAt: new Date().toISOString(),
      links: [],
    });
    const excerpt = await campaignResult("test-campaign", {
      sourceText: "excerpt",
      excerptChars: 120,
    });
    const bounded = excerpt.sources.find(
      (source) => source.id === "long-source",
    );
    expect(bounded?.text).toHaveLength(120);
    expect(bounded?.textTruncated).toBe(true);
    expect(bounded?.textLength).toBe(3000);
    const full = await campaignResult("test-campaign", { sourceText: "full" });
    expect(
      full.sources.find((source) => source.id === "long-source")?.text,
    ).toHaveLength(3000);
  });
  it("checks campaign access before resolving a private file", async () => {
    state.email = "other@example.test";
    await expect(
      openCampaignAttachment("test-campaign", "private-source"),
    ).rejects.toThrow("Access denied");
  });
  it("commits exactly one concurrent edit and preserves the original snapshot", async () => {
    const original = exampleData("brand"),
      first = structuredClone(original),
      second = structuredClone(original);
    first.caption = "First edit #MondayClub";
    second.caption = "Second edit #MondayClub";
    const results = await Promise.allSettled([
      saveCampaignRevision("test-campaign", 1, first, "Brand draft", "A"),
      saveCampaignRevision("test-campaign", 1, second, "Brand draft", "B"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const saved = await campaignResult("test-campaign");
    expect(saved.campaign.version).toBe(2);
    expect(saved.revisions).toHaveLength(2);
    const [v1] = await state.db
      .select()
      .from(tables.campaignRevisions)
      .where(eq(tables.campaignRevisions.version, 1));
    expect(v1.data.caption).toBe(original.caption);
  });
  it("keeps approval bound to the reviewed version after a later edit", async () => {
    await approveCampaign.run(
      { id: "test-campaign", expectedVersion: 1 },
      {} as any,
    );
    const result = await updateCampaign.run(
      {
        id: "test-campaign",
        expectedVersion: 1,
        patch: { caption: "A newer caption #MondayClub" },
        note: "Changed copy",
      },
      {} as any,
    );
    expect(result.campaign.version).toBe(2);
    expect(result.campaign.approvedVersion).toBe(1);
  });
  it("rejects stale agent edits without losing a manual caption", async () => {
    await updateCampaign.run(
      {
        id: "test-campaign",
        expectedVersion: 1,
        patch: { caption: "Human edit #MondayClub" },
        note: "Manual caption",
      },
      {} as any,
    );
    await expect(
      updateCampaign.run(
        {
          id: "test-campaign",
          expectedVersion: 1,
          patch: { caption: "Late agent edit" },
          note: "Stale",
        },
        {} as any,
      ),
    ).rejects.toThrow(/latest|changed/i);
    expect((await requireCampaign("test-campaign")).data.caption).toBe(
      "Human edit #MondayClub",
    );
  });
  it("rejects a different creator before exposing campaign data", async () => {
    state.email = "other@example.test";
    await expect(requireCampaign("test-campaign")).rejects.toThrow(
      "Access denied",
    );
    await expect(
      updateCampaign.run(
        {
          id: "test-campaign",
          expectedVersion: 1,
          patch: { caption: "cross-account overwrite" },
          note: "No",
        },
        {} as any,
      ),
    ).rejects.toThrow("Access denied");
  });
});
