import * as opentype from "opentype.js";
import type { Font } from "opentype.js";
import React from "react";

import { textPaint, type MemeTextLayout } from "../../shared/MemeArtwork.js";
import { ANTON_FONT } from "../assets/meme-fonts/anton.js";
import { MEME_FONTS } from "../assets/meme-fonts/data.js";

// Bundlers resolve the ESM build (named exports); Node's dev runner resolves
// the CommonJS build, which only exposes them on the default export.
const parse =
  opentype.parse ??
  (opentype as unknown as { default: typeof opentype }).default.parse;

type FontKey = "normal" | "bold" | "impact";
const fonts: Partial<Record<FontKey, Font>> = {};
const sources: Record<FontKey, () => string> = {
  normal: () => MEME_FONTS.normal,
  bold: () => MEME_FONTS.bold,
  impact: () => ANTON_FONT,
};

function fontFor(key: FontKey) {
  return (fonts[key] ??= parse(
    Uint8Array.from(Buffer.from(sources[key](), "base64")).buffer,
  ));
}

/** SVG outlines survive rasterization on hosts with no installed fonts. */
export function renderMemeText({ layer, lines, x, baseline }: MemeTextLayout) {
  const font = fontFor(layer.style === "impact" ? "impact" : layer.weight);
  const paint = textPaint(layer);
  return (
    <g
      aria-label={layer.text}
      fill={paint.fill}
      stroke={paint.stroke}
      strokeWidth={paint.strokeWidth}
      strokeLinejoin="round"
      paintOrder="stroke"
    >
      {lines.map((line, index) => {
        const advance = font.getAdvanceWidth(line, layer.fontSize);
        const offset =
          layer.align === "center"
            ? advance / 2
            : layer.align === "right"
              ? advance
              : 0;
        const path = font.getPath(
          line,
          x - offset,
          baseline + index * layer.fontSize * 1.18,
          layer.fontSize,
        );
        // The numeric form keeps getPath's SVG coordinates (flipY: false).
        return <path key={index} d={path.toPathData(2)} />;
      })}
    </g>
  );
}
