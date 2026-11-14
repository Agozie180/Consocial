import { describe, expect, it } from "vitest";

import { extractUrls, readableHtml } from "../server/lib/source-reader.js";
import { exampleData } from "./consocial-examples.js";
import {
  assertUnlocked,
  campaignDataSchema,
  checkCampaign,
  wrapText,
} from "./consocial.js";

describe("Consocial brief and composition safeguards", () => {
  function groundedDraft() {
    const data = exampleData("brand");
    data.sample = false;
    data.brief.facts = [
      {
        text: "The campaign asks for dry office humor about early meetings.",
        sourceIds: ["brief-source"],
        status: "user-supplied",
      },
    ];
    data.concepts = data.concepts.map((concept) => ({
      ...concept,
      rationale: `${concept.rationale} The cited early-meeting constraint directly creates this specific comic turn and keeps the premise tied to the assignment.`,
      factIndexes: [0],
    }));
    return data;
  }

  it("does not call a picture with copy complete when its brief and concepts are missing", () => {
    const data = exampleData("brand");
    data.brief.summary = "";
    data.concepts = [];
    data.selectedConceptId = null;
    expect(campaignDataSchema.safeParse(data).success).toBe(true);
    expect(
      checkCampaign(data, "brand")
        .filter((check) => check.kind === "block")
        .map((check) => check.id),
    ).toEqual(
      expect.arrayContaining(["brief", "concepts", "selected-concept"]),
    );
  });
  it("blocks pale reaction-header text while allowing readable dark text", () => {
    const data = exampleData("joob");
    data.composition.layers[0].color = "#ffffff";
    expect(
      checkCampaign(data, "contest").some(
        (c) => c.id === "contrast-setup" && c.kind === "block",
      ),
    ).toBe(true);
    data.composition.layers[0].color = "#17171c";
    expect(
      checkCampaign(data, "contest").some((c) => c.id === "contrast-setup"),
    ).toBe(false);
    data.composition.layout = "poster";
    data.composition.layers[0].color = "#ffffff";
    expect(
      checkCampaign(data, "contest").some((c) => c.id === "contrast-setup"),
    ).toBe(false);
  });
  it("keeps partial drafts saveable but blocks completion without caption and alt text", () => {
    const data = exampleData("brand");
    data.caption = " \n ";
    data.altText = "";
    data.brief.requiredStrings = [];
    expect(campaignDataSchema.safeParse(data).success).toBe(true);
    expect(
      checkCampaign(data, "brand")
        .filter((c) => c.kind === "block")
        .map((c) => c.id),
    ).toEqual(expect.arrayContaining(["caption", "alt"]));
    data.caption = "The coffee that outlasted the meeting.";
    data.altText = `A worker holds a mug beside a laptop. Visible text: ${data.composition.layers[0].text} ${data.composition.layers[1].text}`;
    expect(
      checkCampaign(data, "brand").filter((c) => c.kind === "block"),
    ).toEqual([]);
  });
  it("blocks a filled but ungrounded draft and repeated concepts", () => {
    const data = groundedDraft();
    data.brief.facts = [];
    data.concepts[1] = {
      ...data.concepts[0],
      id: "duplicate",
      title: "Same joke again",
      factIndexes: [],
    };
    const blockers = checkCampaign(data, "brand")
      .filter((check) => check.kind === "block")
      .map((check) => check.id);
    expect(blockers).toEqual(
      expect.arrayContaining([
        "brief-facts",
        "concept-facts-duplicate",
        "concept-distinct-reaction-duplicate",
      ]),
    );
  });
  it("requires the selected concept, canvas, and alt text to describe one design", () => {
    const data = groundedDraft();
    data.composition.layout = "poster";
    data.composition.layers[1].text = "A different punchline";
    data.altText = "A frustrated worker at a desk.";
    const blockers = checkCampaign(data, "brand")
      .filter((check) => check.kind === "block")
      .map((check) => check.id);
    expect(blockers).toEqual(
      expect.arrayContaining([
        "selected-layout",
        "selected-copy",
        "alt-visible-text",
      ]),
    );
  });
  it("accepts a grounded design whose selected premise and visible copy agree", () => {
    const data = groundedDraft();
    const blockers = checkCampaign(data, "brand").filter(
      (check) => check.kind === "block",
    );
    expect(blockers).toEqual([]);
  });
  it("keeps required caption strings exact, including long contract addresses", () => {
    const data = exampleData("joob");
    const contract = "TigR9RwyxBGZGihZcsUmGTW81pZsyVsK7gbz2QWnxCY";
    data.brief.requiredStrings = [
      contract,
      "MEME WITH APEPE. TRADE WITH BingX.",
    ];
    data.caption = `${contract.toLowerCase()} MEME WITH APEPE. TRADE WITH BingX.`;
    const checks = checkCampaign(data, "contest");
    expect(checks.find((c) => c.id === `string-${contract}`)?.kind).toBe(
      "block",
    );
    expect(
      checks.find((c) => c.id === "string-MEME WITH APEPE. TRADE WITH BingX.")
        ?.kind,
    ).toBe("pass");
  });
  it("distinguishes past contests, unknown AI policy, and incomplete submission", () => {
    const checks = checkCampaign(
      exampleData("joob"),
      "contest",
      new Date("2026-11-06T10:00:00Z"),
    );
    expect(checks.find((c) => c.id === "deadline")?.kind).toBe("warning");
    expect(checks.find((c) => c.id === "ai")?.detail).toContain(
      "do not establish",
    );
    expect(
      checks
        .filter((c) => c.group === "delivery")
        .every((c) => c.kind === "warning"),
    ).toBe(true);
  });
  it("refuses a video-only entry path and overflowing text", () => {
    const data = exampleData("joob");
    data.brief.format = "video-only";
    data.composition.layers[1].y = 94;
    data.composition.layers[1].text = "A long line of text repeated ".repeat(
      12,
    );
    expect(
      checkCampaign(data, "contest")
        .filter((c) => c.kind === "block")
        .map((c) => c.id),
    ).toEqual(expect.arrayContaining(["format", "overflow-payoff"]));
  });
  it("blocks removal or edits of locked layers even when the same patch unlocks", () => {
    const before = exampleData("joob").composition;
    before.layers[0].locked = true;
    const changed = structuredClone(before);
    changed.layers[0].text = "replaced";
    changed.layers[0].locked = false;
    expect(() => assertUnlocked(before, changed)).toThrow("locked");
    const removed = structuredClone(before);
    removed.layers.shift();
    expect(() => assertUnlocked(before, removed)).toThrow("locked");
    const unlocked = structuredClone(before);
    unlocked.layers[0].locked = false;
    expect(() => assertUnlocked(before, unlocked)).not.toThrow();
  });
  it("allows a photo change while preserving all caption text and the locked logo", () => {
    const before = exampleData("joob").composition;
    before.logoAssetId = "approved-logo";
    before.logoLocked = true;
    before.layers[0].locked = true;
    const after = structuredClone(before);
    after.background = null;
    expect(() => assertUnlocked(before, after)).not.toThrow();
    expect(after.layers).toEqual(before.layers);
    after.logoAssetId = null;
    expect(() => assertUnlocked(before, after)).toThrow("Logo is locked");
  });
  it("locks both comparison photos and their shade until a separate unlock", () => {
    const before = exampleData("joob").composition;
    before.backgroundLocked = true;
    const after = structuredClone(before);
    after.secondPhoto = before.background;
    expect(() => assertUnlocked(before, after)).toThrow("Background is locked");
    after.secondPhoto = null;
    after.overlay = 0.7;
    expect(() => assertUnlocked(before, after)).toThrow("Background is locked");
  });
  it("rejects non-Pexels backgrounds and invalid coordinates", () => {
    const data = exampleData("joob");
    data.composition.background!.src = "https://localhost/private.png";
    expect(campaignDataSchema.safeParse(data).success).toBe(false);
    data.composition.layers[0].x = -20;
    expect(campaignDataSchema.safeParse(data).success).toBe(false);
  });
  it("extracts accidentally joined URLs without borrowing another campaign's rules", () => {
    expect(
      extractUrls("https://x.com/a/status/123https://x.com/b/status/456"),
    ).toEqual(["https://x.com/a/status/123", "https://x.com/b/status/456"]);
  });
  it("strips executable HTML and retains source wording as plain text", () => {
    expect(
      readableHtml(
        "<script>steal()</script><p>Required &amp; exact</p><style>secret</style>",
      ),
    ).toBe("Required & exact");
  });
  it("wraps the same text deterministically for preview and export", () => {
    const lines = wrapText("The assignment has changed again", 360, 50);
    expect(lines.join(" ")).toBe("The assignment has changed again");
    expect(lines.length).toBeGreaterThan(1);
    expect(
      wrapText("The assignment has changed again", 1000, 60, "impact"),
    ).toEqual(["THE ASSIGNMENT HAS CHANGED AGAIN"]);
  });
  it("requires both photos and dark panel text on the stacked layout", () => {
    const data = exampleData("joob");
    data.composition.layout = "stacked";
    data.composition.secondPhoto = null;
    Object.assign(data.composition.layers[0], {
      x: 4,
      y: 10,
      width: 42,
      fontSize: 40,
      color: "#ffffff",
      style: "caption",
    });
    const blocks = () =>
      checkCampaign(data, "contest")
        .filter((check) => check.kind === "block")
        .map((check) => check.id);
    expect(blocks()).toEqual(
      expect.arrayContaining(["second-photo", "contrast-setup"]),
    );
    data.composition.layers[0].style = "label";
    expect(blocks()).not.toContain("contrast-setup");
    data.composition.layers[0].style = "caption";
    data.composition.layers[0].color = "#17171c";
    expect(blocks()).not.toContain("contrast-setup");
  });
  it("warns about common reasons a complete meme falls flat", () => {
    const data = exampleData("joob");
    const [setup, payoff] = data.composition.layers;
    const warnings = () =>
      checkCampaign(data, "contest")
        .filter((check) => check.kind === "warning")
        .map((check) => check.id);
    expect(warnings()).not.toEqual(expect.arrayContaining(["vague-reaction"]));
    setup.text = "When the campaign brief changes again";
    payoff.text = "Me";
    expect(warnings()).toContain("vague-reaction");
    payoff.y = 2;
    setup.y = 60;
    expect(warnings()).toContain("punch-order");
    setup.text = Array.from({ length: 35 }, (_, i) => `word${i}`).join(" ");
    expect(warnings()).toEqual(
      expect.arrayContaining(["read-time", "wordy-setup"]),
    );
  });
});
