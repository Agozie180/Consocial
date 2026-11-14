import {
  canvasSize,
  LINE_HEIGHT,
  wrapText,
  type Composition,
  type TextLayer,
} from "./consocial.js";

type Box = { x: number; y: number; width: number; height: number };
type Slot = {
  box: Box;
  style: NonNullable<TextLayer["style"]>;
  color: string;
  align: TextLayer["align"];
  vertical: "top" | "middle" | "bottom";
  maxFont: number;
};

const DARK = "#17171c";
const WHITE = "#ffffff";

/** Text slots in canvas percentages. The setup always reads before the payoff. */
function slots(layout: Composition["layout"]): { setup: Slot; payoff: Slot } {
  switch (layout) {
    case "reaction":
      return {
        setup: {
          box: { x: 5, y: 3, width: 90, height: 19.5 },
          style: "caption",
          color: DARK,
          align: "left",
          vertical: "middle",
          maxFont: 64,
        },
        payoff: {
          box: { x: 5, y: 76, width: 90, height: 20 },
          style: "impact",
          color: WHITE,
          align: "center",
          vertical: "bottom",
          maxFont: 92,
        },
      };
    case "split":
      return {
        setup: {
          box: { x: 4, y: 4, width: 42, height: 26 },
          style: "label",
          color: DARK,
          align: "center",
          vertical: "top",
          maxFont: 56,
        },
        payoff: {
          box: { x: 54, y: 4, width: 42, height: 26 },
          style: "label",
          color: DARK,
          align: "center",
          vertical: "top",
          maxFont: 56,
        },
      };
    case "stacked":
      return {
        setup: {
          box: { x: 4, y: 4, width: 42, height: 42 },
          style: "caption",
          color: DARK,
          align: "center",
          vertical: "middle",
          maxFont: 64,
        },
        payoff: {
          box: { x: 4, y: 54, width: 42, height: 42 },
          style: "caption",
          color: DARK,
          align: "center",
          vertical: "middle",
          maxFont: 64,
        },
      };
    case "poster":
      return {
        setup: {
          box: { x: 4, y: 3, width: 92, height: 24 },
          style: "impact",
          color: WHITE,
          align: "center",
          vertical: "top",
          maxFont: 96,
        },
        payoff: {
          box: { x: 4, y: 73, width: 92, height: 24 },
          style: "impact",
          color: WHITE,
          align: "center",
          vertical: "bottom",
          maxFont: 96,
        },
      };
  }
}

/** Largest font size whose wrapped text fits the box, within schema limits. */
export function fitFontSize(
  text: string,
  box: Pick<Box, "width" | "height">,
  aspect: Composition["aspect"],
  style: TextLayer["style"],
  maxFont = 100,
  minFont = 24,
) {
  const { width: w, height: h } = canvasSize(aspect);
  const boxW = (box.width / 100) * w;
  const boxH = (box.height / 100) * h;
  for (let size = Math.min(100, maxFont); size > minFont; size -= 2) {
    const lines = wrapText(text, boxW, size, style);
    if (lines.length * size * LINE_HEIGHT <= boxH) return size;
  }
  return Math.max(18, minFont);
}

function placeLayer(
  base: TextLayer,
  text: string,
  slot: Slot,
  aspect: Composition["aspect"],
): TextLayer {
  const { width: w, height: h } = canvasSize(aspect);
  const fontSize = fitFontSize(
    text,
    slot.box,
    aspect,
    slot.style,
    slot.maxFont,
  );
  const blockPct =
    ((wrapText(text, (slot.box.width / 100) * w, fontSize, slot.style).length *
      fontSize *
      LINE_HEIGHT) /
      h) *
    100;
  const slack = Math.max(0, slot.box.height - blockPct);
  const y =
    slot.vertical === "top"
      ? slot.box.y
      : slot.vertical === "middle"
        ? slot.box.y + slack / 2
        : slot.box.y + slack;
  return {
    ...base,
    text,
    x: slot.box.x,
    y: Math.min(94, Math.round(y * 10) / 10),
    width: slot.box.width,
    fontSize,
    color: slot.color,
    align: slot.align,
    weight: "bold",
    style: slot.style,
  };
}

const blankLayer = (id: string): TextLayer => ({
  id,
  text: "",
  x: 7,
  y: 5,
  width: 86,
  fontSize: 56,
  color: DARK,
  align: "center",
  weight: "bold",
  style: "caption",
  locked: false,
});

/**
 * Re-place the unlocked setup and payoff layers for a layout, auto-fitting
 * their font size. Locked and additional layers are returned unchanged.
 */
export function fitConceptLayers(
  composition: Pick<Composition, "layout" | "aspect" | "layers">,
  copy: { setup?: string; payoff?: string } = {},
): TextLayer[] {
  const recipe = slots(composition.layout);
  const result = [...composition.layers];
  for (const id of ["setup", "payoff"] as const) {
    const index = result.findIndex((layer) => layer.id === id);
    const existing = index >= 0 ? result[index] : undefined;
    if (existing?.locked) continue;
    const text = copy[id] ?? existing?.text ?? "";
    const placed = placeLayer(
      existing ?? blankLayer(id),
      text,
      recipe[id],
      composition.aspect,
    );
    if (index >= 0) result[index] = placed;
    else if (text.trim()) result.push(placed);
  }
  return result;
}
