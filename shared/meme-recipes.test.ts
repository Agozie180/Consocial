import { describe, expect, it } from "vitest";

import {
  checkCampaign,
  emptyCampaignData,
  type Composition,
} from "./consocial.js";
import { fitConceptLayers, fitFontSize } from "./meme-recipes.js";

const layouts: Composition["layout"][] = [
  "reaction",
  "split",
  "stacked",
  "poster",
];
const copy = {
  short: { setup: "Monday standup", payoff: "Still talking" },
  long: {
    setup:
      "When the quarterly planning deck has forty-seven slides and the first one is just the word synergy in Comic Sans",
    payoff:
      "Me pretending my camera froze for the remaining ninety minutes of the call",
  },
};

describe("Meme layout recipes", () => {
  for (const layout of layouts)
    for (const [length, text] of Object.entries(copy))
      it(`fits ${length} copy on the ${layout} layout without blockers`, () => {
        const data = emptyCampaignData("Recipe", "brand");
        data.composition.layout = layout;
        for (const aspect of ["square", "portrait", "landscape"] as const) {
          data.composition.aspect = aspect;
          data.composition.layers = fitConceptLayers(data.composition, text);
          const problems = checkCampaign(data, "brand").filter((check) =>
            /^(overflow|contrast|punch-order)/.test(check.id),
          );
          expect(problems).toEqual([]);
          expect(data.composition.layers.map((l) => l.text)).toEqual([
            text.setup,
            text.payoff,
          ]);
        }
      });

  it("uses classic outlined caps on photos and dark caption text on white panels", () => {
    const base = emptyCampaignData("Recipe", "brand").composition;
    const poster = fitConceptLayers({ ...base, layout: "poster" }, copy.short);
    expect(poster.map((l) => [l.style, l.color])).toEqual([
      ["impact", "#ffffff"],
      ["impact", "#ffffff"],
    ]);
    const stacked = fitConceptLayers(
      { ...base, layout: "stacked" },
      copy.short,
    );
    expect(stacked.map((l) => [l.style, l.color])).toEqual([
      ["caption", "#17171c"],
      ["caption", "#17171c"],
    ]);
  });

  it("shrinks long copy and keeps short copy large", () => {
    const box = { width: 90, height: 20 };
    expect(fitFontSize(copy.short.payoff, box, "square", "impact")).toBe(100);
    expect(fitFontSize(copy.long.payoff, box, "square", "impact")).toBeLessThan(
      80,
    );
  });

  it("never moves or restyles a locked layer", () => {
    const base = emptyCampaignData("Recipe", "brand").composition;
    const locked = {
      ...base.layers[0],
      text: "Locked setup",
      x: 12,
      y: 40,
      locked: true,
    };
    const layers = fitConceptLayers(
      { ...base, layout: "poster", layers: [locked, base.layers[1]] },
      { setup: "Replaced", payoff: "New payoff" },
    );
    expect(layers[0]).toEqual(locked);
    expect(layers[1]).toMatchObject({ text: "New payoff", style: "impact" });
  });
});
