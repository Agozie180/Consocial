import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { exampleData } from "../../shared/consocial-examples.js";

const state = vi.hoisted(() => ({
  data: null as any,
  assets: [] as any[],
  objects: new Map<string, Buffer>(),
  resolve: vi.fn(),
  getObject: vi.fn(),
  fetch: vi.fn(),
}));
vi.mock("../db/index.js", () => ({
  schema: {
    campaignRevisions: { campaignId: "campaignId", version: "version" },
  },
  getDb: () => ({
    select: () => ({
      from: () => ({ where: () => ({ limit: () => [{ data: state.data }] }) }),
    }),
  }),
}));
vi.mock("./consocial.js", () => ({
  requireCampaign: async () => ({ mode: "brand" }),
  resolveCampaignAssets: state.resolve,
  studioErrors: {
    noWrite: (message: string) => {
      throw new Error(message);
    },
  },
}));
vi.mock("./storage.js", () => ({ getObject: state.getObject }));
vi.mock("@agent-native/core/extensions/url-safety", () => ({
  ssrfSafeFetch: state.fetch,
}));
import { renderMemePng } from "./meme-export.js";

beforeEach(async () => {
  vi.clearAllMocks();
  state.data = exampleData("brand");
  state.data.composition.background = null;
  state.data.composition.overlay = 0;
  state.data.composition.layers = [
    { ...state.data.composition.layers[0], text: "Two exact images" },
  ];
  state.data.altText =
    "Two exact images. A red character and blue partner mark appear side by side.";
  state.data.composition.imageLayers = [
    {
      id: "left",
      assetId: "red",
      label: "Character",
      role: "character",
      x: 10,
      y: 35,
      width: 30,
      height: 30,
      locked: true,
    },
    {
      id: "right",
      assetId: "blue",
      label: "Partner",
      role: "logo",
      x: 60,
      y: 35,
      width: 30,
      height: 30,
      locked: false,
    },
  ];
  state.assets = ["red", "blue"].map((id) => ({ id, objectKey: id }));
  for (const color of ["red", "blue"])
    state.objects.set(
      color,
      await sharp({
        create: { width: 24, height: 24, channels: 4, background: color },
      })
        .png()
        .toBuffer(),
    );
  state.resolve.mockImplementation(async () => state.assets);
  state.getObject.mockImplementation(async (key: string) =>
    state.objects.get(key),
  );
});
describe("Image composition PNG delivery", () => {
  it("rasterizes the caption into the white reaction header", async () => {
    const png = await renderMemePng("campaign", 2);
    const pixels = await sharp(png)
      .extract({ left: 60, top: 45, width: 960, height: 200 })
      .removeAlpha()
      .raw()
      .toBuffer();
    let darkPixels = 0;
    for (let i = 0; i < pixels.length; i += 3) {
      if (pixels[i] < 150 && pixels[i + 1] < 150 && pixels[i + 2] < 150) {
        darkPixels++;
      }
    }
    expect(darkPixels).toBeGreaterThan(500);
  });
  it("outlines classic impact captions in black with the bundled Anton font", async () => {
    state.data.composition.layout = "poster";
    state.data.composition.backgroundColor = "#808080";
    state.data.composition.layers = [
      {
        ...state.data.composition.layers[0],
        text: "Two exact images",
        style: "impact",
        color: "#ffffff",
        fontSize: 96,
        align: "center",
        y: 4,
      },
    ];
    const pixels = await sharp(await renderMemePng("campaign", 2))
      .extract({ left: 100, top: 40, width: 880, height: 130 })
      .removeAlpha()
      .raw()
      .toBuffer();
    let white = 0;
    let black = 0;
    for (let i = 0; i < pixels.length; i += 3) {
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if (r > 240 && g > 240 && b > 240) white++;
      if (r < 20 && g < 20 && b < 20) black++;
    }
    expect(white).toBeGreaterThan(3000);
    expect(black).toBeGreaterThan(3000);
  });
  it("renders two independent exact overlays with no Pexels background", async () => {
    const png = await renderMemePng("campaign", 2);
    expect(await sharp(png).metadata()).toMatchObject({
      width: 1080,
      height: 1080,
      format: "png",
    });
    const pixel = async (left: number) => [
      ...(await sharp(png)
        .extract({ left, top: 540, width: 1, height: 1 })
        .removeAlpha()
        .raw()
        .toBuffer()),
    ];
    expect(await pixel(270)).toEqual([255, 0, 0]);
    expect(await pixel(810)).toEqual([0, 0, 255]);
    expect(state.fetch).not.toHaveBeenCalled();
  });
  it("checks image access before loading bytes and fails closed", async () => {
    state.resolve.mockRejectedValueOnce(new Error("Access denied"));
    await expect(renderMemePng("campaign", 2)).rejects.toThrow("Access denied");
    expect(state.getObject).not.toHaveBeenCalled();
  });
  it("refuses stale copy and off-canvas images before any storage read", async () => {
    state.data.copyReview = { caption: true, altText: false };
    await expect(renderMemePng("campaign", 2)).rejects.toThrow(
      /image description/,
    );
    state.data.copyReview.altText = true;
    state.data.composition.imageLayers[0].x = 85;
    await expect(renderMemePng("campaign", 2)).rejects.toThrow(
      /Move or resize/,
    );
    expect(state.getObject).not.toHaveBeenCalled();
  });
});
