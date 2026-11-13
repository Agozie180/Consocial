import { describe, expect, it } from "vitest";

import { applyCampaignEdit } from "./campaign-edit.js";
import { exampleData } from "./consocial-examples.js";
import { assertUnlocked, checkCampaign } from "./consocial.js";

describe("Copy stays with the design it describes", () => {
  it("preserves omitted nested fields and locks during a small edit", () => {
    const old = exampleData("brand");
    old.composition.layers[0].locked = true;
    const next = applyCampaignEdit(old, {
      brief: { audience: "Remote workers" },
      composition: { overlay: 0.4 },
    });
    expect(next.brief).toEqual({ ...old.brief, audience: "Remote workers" });
    expect(next.composition).toEqual({ ...old.composition, overlay: 0.4 });
    expect(next.caption).toBe(old.caption);
    expect(next.altText).toBe(old.altText);
    expect(next.copyReview).toEqual({ caption: false, altText: false });
    expect(() =>
      assertUnlocked(old.composition, next.composition),
    ).not.toThrow();
  });
  it("preserves copy on concept change but blocks stale delivery", () => {
    const old = exampleData("brand");
    const next = applyCampaignEdit(old, {
      selectedConceptId: "poster",
      composition: {
        ...old.composition,
        layers: old.composition.layers.map((l) => ({
          ...l,
          text: "A different joke",
        })),
      },
      copyReview: { caption: true, altText: true },
    });
    expect(next.caption).toBe(old.caption);
    expect(next.altText).toBe(old.altText);
    expect(next.copyReview).toEqual({ caption: false, altText: false });
    expect(
      checkCampaign(next, "brand").filter(
        (c) => c.id.startsWith("review-") && c.kind === "block",
      ),
    ).toHaveLength(2);
  });
  it("reviews only the field actually updated or explicitly checked", () => {
    const old = exampleData("brand");
    const stale = applyCampaignEdit(old, {
      composition: { ...old.composition, overlay: 0.3 },
    });
    const caption = applyCampaignEdit(stale, {
      caption: "New, relevant copy #MondayClub",
    });
    expect(caption.copyReview).toEqual({ caption: true, altText: false });
    expect(
      applyCampaignEdit(caption, {}, ["caption", "altText"]).copyReview,
    ).toEqual({ caption: true, altText: true });
    expect(applyCampaignEdit(caption, {}, ["altText"]).copyReview).toEqual({
      caption: true,
      altText: true,
    });
  });
  it("keeps lock-only changes current and marks direct rule changes for review", () => {
    const old = exampleData("brand");
    expect(
      applyCampaignEdit(old, {
        composition: { ...old.composition, backgroundLocked: true },
      }).copyReview,
    ).toEqual({ caption: true, altText: true });
    expect(
      applyCampaignEdit(old, {
        brief: { ...old.brief, requiredStrings: ["#Changed"] },
      }).copyReview,
    ).toEqual({ caption: false, altText: true });
  });
  it("supports a character on a plain canvas and checks exact required assets", () => {
    const data = exampleData("brand");
    data.composition.background = null;
    data.composition.imageLayers = [
      {
        id: "mascot",
        assetId: "approved-character",
        label: "Character",
        role: "character",
        x: 20,
        y: 30,
        width: 50,
        height: 50,
        locked: true,
      },
    ];
    data.brief.requiredAssetIds = ["approved-character", "partner-logo"];
    const checks = checkCampaign(data, "brand");
    expect(checks.find((c) => c.id === "photo")?.kind).toBe("pass");
    expect(checks.find((c) => c.id === "asset-partner-logo")?.kind).toBe(
      "block",
    );
    const next = structuredClone(data.composition);
    next.imageLayers![0].width = 80;
    expect(() => assertUnlocked(data.composition, next)).toThrow("locked");
    expect(
      checkCampaign({ ...data, composition: next }, "brand").some(
        (c) => c.id === "overflow-image-mascot",
      ),
    ).toBe(false);
    next.imageLayers![0].x = 30;
    expect(
      checkCampaign({ ...data, composition: next }, "brand").some(
        (c) => c.id === "overflow-image-mascot",
      ),
    ).toBe(true);
  });
});
