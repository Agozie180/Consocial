import React from "react";

import {
  canvasSize,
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
  const header = c.layout === "reaction" ? h * 0.25 : 0;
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
        {(photoHref ??
          (c.backgroundAssetId
            ? assetHrefs[c.backgroundAssetId]
            : c.background?.src)) && (
          <image
            href={
              photoHref ??
              (c.backgroundAssetId
                ? assetHrefs[c.backgroundAssetId]
                : c.background?.src)
            }
            x={0}
            y={header}
            width={c.layout === "split" ? w / 2 : w}
            height={h - header}
            preserveAspectRatio="xMidYMid slice"
          />
        )}
        {c.layout === "split" && (secondHref ?? c.secondPhoto?.src) && (
          <image
            href={secondHref ?? c.secondPhoto?.src}
            x={w / 2}
            y={0}
            width={w / 2}
            height={h}
            preserveAspectRatio="xMidYMid slice"
          />
        )}
        <rect
          y={header}
          width={w}
          height={h - header}
          fill="#000000"
          opacity={c.overlay}
        />
        {c.layout === "reaction" && (
          <rect width={w} height={header} fill="#ffffff" />
        )}
        {c.layout === "split" && (
          <rect x={w / 2 - 4} width={8} height={h} fill="#ffffff" />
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
        {c.layers.map((layer) => {
          const lines = wrapText(
            layer.text,
            (layer.width / 100) * w,
            layer.fontSize,
          );
          const x =
            ((layer.x +
              (layer.align === "center"
                ? layer.width / 2
                : layer.align === "right"
                  ? layer.width
                  : 0)) /
              100) *
            w;
          return (
            <g
              key={layer.id}
              onClick={() => onSelect?.(layer.id)}
              style={onSelect ? { cursor: "pointer" } : undefined}
            >
              {onSelect && (
                <rect
                  x={(layer.x / 100) * w}
                  y={(layer.y / 100) * h}
                  width={(layer.width / 100) * w}
                  height={Math.max(
                    layer.fontSize * 1.18,
                    lines.length * layer.fontSize * 1.18,
                  )}
                  fill="transparent"
                  stroke={selected === layer.id ? "#9979ff" : "transparent"}
                  strokeWidth={3}
                  strokeDasharray="10 6"
                />
              )}
              {renderText ? (
                renderText({
                  layer,
                  lines,
                  x,
                  baseline: (layer.y / 100) * h + layer.fontSize,
                })
              ) : (
                <text
                  x={x}
                  y={(layer.y / 100) * h + layer.fontSize}
                  fill={layer.color}
                  fontFamily="Arial, Helvetica, sans-serif"
                  fontSize={layer.fontSize}
                  fontWeight={layer.weight === "bold" ? 700 : 400}
                  textAnchor={
                    layer.align === "left"
                      ? "start"
                      : layer.align === "right"
                        ? "end"
                        : "middle"
                  }
                  stroke={layer.color === "#ffffff" ? "#16161c" : "none"}
                  strokeWidth={layer.color === "#ffffff" ? 2 : 0}
                  paintOrder="stroke"
                >
                  {lines.map((line, i) => (
                    <tspan key={i} x={x} dy={i ? layer.fontSize * 1.18 : 0}>
                      {line}
                    </tspan>
                  ))}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
