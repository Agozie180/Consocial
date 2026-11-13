import { parse, type Font } from "opentype.js";
import React from "react";

import type { MemeTextLayout } from "../../shared/MemeArtwork.js";
import { MEME_FONTS } from "../assets/meme-fonts/data.js";

const fonts: Partial<Record<"normal" | "bold", Font>> = {};

/** SVG outlines survive rasterization on hosts with no installed fonts. */
export function renderMemeText({ layer, lines, x, baseline }: MemeTextLayout) {
  const font = (fonts[layer.weight] ??= parse(
    Uint8Array.from(Buffer.from(MEME_FONTS[layer.weight], "base64")).buffer,
  ));
  return (
    <g
      aria-label={layer.text}
      fill={layer.color}
      stroke={layer.color === "#ffffff" ? "#16161c" : "none"}
      strokeWidth={layer.color === "#ffffff" ? 2 : 0}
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
