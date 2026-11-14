import React from "react";

import {
  canvasSize,
  estimateLineWidth,
  isLightColor,
  LINE_HEIGHT,
  whitePanels,
  wrapText,
  type Composition,
  type TextLayer,
} from "./consocial.js";

export type MemeTextLayout = {
  layer: TextLayer;
  lines: string[];
  x: number;
  baseline: number;
};

export const IMPACT_FONT_FAMILY = "Anton, Impact, 'Arial Narrow', sans-serif";

/** Fill and outline for a layer, shared by the preview and the PNG export. */
export function textPaint(layer: TextLayer) {
  const light = isLightColor(layer.color);
  if (layer.style === "impact")
    return {
      fill: layer.color,
      stroke: light ? "#000000" : "#ffffff",
      strokeWidth: Math.max(3, layer.fontSize * 0.14),
    };
  if (layer.style === "label")
    return { fill: layer.color, stroke: "none", strokeWidth: 0 };
  return light
    ? {
        fill: layer.color,
        stroke: "#16161c",
        strokeWidth: Math.max(2, layer.fontSize * 0.07),
      }
    : { fill: layer.color, stroke: "none", strokeWidth: 0 };
}

type Region = { x: number; y: number; width: number; height: number };

function photoRegions(c: Composition, w: number, h: number) {
  switch (c.layout) {
    case "reaction":
      return [{ x: 0, y: h / 4, width: w, height: (h * 3) / 4 }];
    case "split":
      return [
        { x: 0, y: 0, width: w / 2, height: h },
        { x: w / 2, y: 0, width: w / 2, height: h },
      ];
    case "stacked":
      return [
        { x: w / 2, y: 0, width: w / 2, height: h / 2 },
        { x: w / 2, y: h / 2, width: w / 2, height: h / 2 },
      ];
    default:
      return [{ x: 0, y: 0, width: w, height: h }];
  }
}

function PhotoImage({ href, region }: { href?: string; region?: Region }) {
  if (!href || !region) return null;
  return (
    <image
      href={href}
      x={region.x}
      y={region.y}
      width={region.width}
      height={region.height}
      preserveAspectRatio="xMidYMid slice"
    />
  );
}

export function MemeArtwork({
  composition: c,
  photoHref,
  secondHref,
  logoHref,
  assetHrefs = {},
  selected,
  onSelect,
  renderText,
}: {
  composition: Composition;
  photoHref?: string;
  secondHref?: string;
  logoHref?: string;
  assetHrefs?: Record<string, string>;
  selected?: string;
  onSelect?: (id: string) => void;
  renderText?: (layout: MemeTextLayout) => React.ReactNode;
}) {
  const { width: w, height: h } = canvasSize(c.aspect);
  const regions = photoRegions(c, w, h);
  const firstPhoto =
    photoHref ??
    (c.backgroundAssetId ? assetHrefs[c.backgroundAssetId] : c.background?.src);
  const comparisonPhoto =
    regions.length > 1 ? (secondHref ?? c.secondPhoto?.src) : undefined;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label="Editable meme composition"
      style={{ display: "block", width: "100%", height: "auto" }}
    >
      <defs>
        <clipPath id="canvas-crop">
          <rect width={w} height={h} />
        </clipPath>
      </defs>
      <g clipPath="url(#canvas-crop)">
        <rect width={w} height={h} fill={c.backgroundColor} />
        <PhotoImage href={firstPhoto} region={regions[0]} />
        <PhotoImage href={comparisonPhoto} region={regions[1]} />
        {regions.map((region, index) => (
          <rect key={index} {...region} fill="#000000" opacity={c.overlay} />
        ))}
        {whitePanels(c).map((panel, index) => (
          <rect key={index} {...panel} fill="#ffffff" />
        ))}
        {c.layout === "split" && (
          <rect x={w / 2 - 4} width={8} height={h} fill="#ffffff" />
        )}
        {c.layout === "stacked" && (
          <rect y={h / 2 - 3} width={w} height={6} fill="#17171c" />
        )}
        {logoHref && (
          <image
            href={logoHref}
            x={w * 0.77}
            y={h * 0.88}
            width={w * 0.18}
            height={h * 0.08}
            preserveAspectRatio="xMidYMid meet"
          />
        )}
        {(c.imageLayers ?? []).map((layer) => (
          <g
            key={layer.id}
            onClick={() => onSelect?.(`image:${layer.id}`)}
            role={onSelect ? "button" : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-label={onSelect ? `Select ${layer.label}` : undefined}
            onKeyDown={
              onSelect
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(`image:${layer.id}`);
                    }
                  }
                : undefined
            }
            style={onSelect ? { cursor: "pointer" } : undefined}
          >
            <image
              href={assetHrefs[layer.assetId]}
              x={(w * layer.x) / 100}
              y={(h * layer.y) / 100}
              width={(w * layer.width) / 100}
              height={(h * layer.height) / 100}
              preserveAspectRatio="xMidYMid meet"
            />
            {onSelect && (
              <rect
                x={(w * layer.x) / 100}
                y={(h * layer.y) / 100}
                width={(w * layer.width) / 100}
                height={(h * layer.height) / 100}
                fill="transparent"
                stroke={
                  selected === `image:${layer.id}` ? "#9979ff" : "transparent"
                }
                strokeWidth={3}
                strokeDasharray="10 6"
              />
            )}
          </g>
        ))}
        {c.layers.map((layer) => (
          <TextLayerArt
            key={layer.id}
            layer={layer}
            canvasWidth={w}
            canvasHeight={h}
            selected={selected === layer.id}
            onSelect={onSelect}
            renderText={renderText}
          />
        ))}
      </g>
    </svg>
  );
}

function TextLayerArt({
  layer,
  canvasWidth: w,
  canvasHeight: h,
  selected,
  onSelect,
  renderText,
}: {
  layer: TextLayer;
  canvasWidth: number;
  canvasHeight: number;
  selected: boolean;
  onSelect?: (id: string) => void;
  renderText?: (layout: MemeTextLayout) => React.ReactNode;
}) {
  const lines = wrapText(
    layer.text,
    (layer.width / 100) * w,
    layer.fontSize,
    layer.style,
  );
  const left = (layer.x / 100) * w;
  const right = ((layer.x + layer.width) / 100) * w;
  const top = (layer.y / 100) * h;
  const lineHeight = layer.fontSize * LINE_HEIGHT;
  const pad = layer.style === "label" ? layer.fontSize * 0.28 : 0;
  const x =
    layer.align === "center"
      ? (left + right) / 2
      : layer.align === "right"
        ? right - pad
        : left + pad;
  const baseline = top + layer.fontSize;
  const paint = textPaint(layer);
  return (
    <g
      onClick={() => onSelect?.(layer.id)}
      style={onSelect ? { cursor: "pointer" } : undefined}
    >
      {onSelect && (
        <rect
          x={left}
          y={top}
          width={right - left}
          height={Math.max(lineHeight, lines.length * lineHeight)}
          fill="transparent"
          stroke={selected ? "#9979ff" : "transparent"}
          strokeWidth={3}
          strokeDasharray="10 6"
        />
      )}
      {layer.style === "label" &&
        layer.text.trim() &&
        lines.map((line, index) => {
          if (!line.trim()) return null;
          const boxWidth =
            estimateLineWidth(line, layer.fontSize, layer.style) + pad * 2;
          const boxX =
            layer.align === "center"
              ? x - boxWidth / 2
              : layer.align === "right"
                ? x + pad - boxWidth
                : x - pad;
          return (
            <rect
              key={index}
              x={boxX}
              y={top + index * lineHeight + layer.fontSize * 0.05}
              width={boxWidth}
              height={lineHeight}
              rx={layer.fontSize * 0.14}
              fill={isLightColor(layer.color) ? "#17171c" : "#ffffff"}
            />
          );
        })}
      {renderText ? (
        renderText({ layer, lines, x, baseline })
      ) : (
        <text
          x={x}
          y={baseline}
          fill={paint.fill}
          fontFamily={
            layer.style === "impact"
              ? IMPACT_FONT_FAMILY
              : "Arial, Helvetica, sans-serif"
          }
          fontSize={layer.fontSize}
          fontWeight={
            layer.style === "impact" ? 400 : layer.weight === "bold" ? 700 : 400
          }
          textAnchor={
            layer.align === "left"
              ? "start"
              : layer.align === "right"
                ? "end"
                : "middle"
          }
          stroke={paint.stroke}
          strokeWidth={paint.strokeWidth}
          strokeLinejoin="round"
          paintOrder="stroke"
        >
          {lines.map((line, i) => (
            <tspan key={i} x={x} dy={i ? lineHeight : 0}>
              {line}
            </tspan>
          ))}
        </text>
      )}
    </g>
  );
}
