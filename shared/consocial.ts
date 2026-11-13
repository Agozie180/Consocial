import { z } from "zod";

import { attachmentInfoSchema } from "./campaign-intake.js";

const short = z.string().max(600);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const photoSchema = z.object({
  id: z.number().int().positive(),
  url: z.url().refine((v) => new URL(v).hostname === "www.pexels.com"),
  src: z
    .url()
    .refine(
      (v) =>
        new URL(v).hostname === "images.pexels.com" && v.startsWith("https://"),
    ),
  thumb: z
    .url()
    .refine(
      (v) =>
        new URL(v).hostname === "images.pexels.com" && v.startsWith("https://"),
    ),
  photographer: z.string().max(160),
  photographerUrl: z.url(),
  alt: short,
});
export type StockPhoto = z.infer<typeof photoSchema>;
export const layerSchema = z.object({
  id: z.string().max(80),
  text: z.string().max(400),
  x: z.number().min(0).max(90),
  y: z.number().min(0).max(94),
  width: z.number().min(10).max(100),
  fontSize: z.number().min(18).max(100),
  color: color.describe(
    "Hex text color. Reaction layout's top 25% is white: use dark setup text there.",
  ),
  align: z.enum(["left", "center", "right"]),
  weight: z.enum(["normal", "bold"]),
  locked: z
    .boolean()
    .describe(
      "False for a new draft unless the user asks to lock. Preserve existing locks.",
    ),
});
export type TextLayer = z.infer<typeof layerSchema>;
export const imageLayerSchema = z.object({
  id: z.string().min(1).max(80),
  assetId: z
    .string()
    .min(1)
    .max(100)
    .describe(
      "Saved image asset in the campaign's selected kit; never a URL or invented ID.",
    ),
  label: z.string().min(1).max(100),
  role: z.enum(["character", "logo", "reference"]),
  x: z.number().min(0).max(95),
  y: z.number().min(0).max(95),
  width: z.number().min(5).max(100),
  height: z.number().min(5).max(100),
  locked: z.boolean(),
});
export type ImageLayer = z.infer<typeof imageLayerSchema>;
export const compositionSchema = z.object({
  layout: z.enum(["reaction", "split", "poster"]),
  aspect: z.enum(["square", "portrait", "landscape"]),
  background: photoSchema.nullable(),
  secondPhoto: photoSchema.nullable(),
  backgroundLocked: z
    .boolean()
    .describe(
      "False for a new draft. Unlocking an existing photo requires user approval.",
    ),
  backgroundColor: color,
  overlay: z.number().min(0).max(0.8),
  layers: z.array(layerSchema).max(8),
  logoAssetId: z.string().max(100).nullable(),
  logoLocked: z.boolean(),
  backgroundAssetId: z
    .string()
    .max(100)
    .nullable()
    .optional()
    .describe(
      "Optional saved kit image or generated asset used instead of the Pexels background.",
    ),
  imageLayers: z
    .array(imageLayerSchema)
    .max(6)
    .optional()
    .describe(
      "Exact character and logo overlays. Coordinates and size are canvas percentages; keep locked layers unchanged.",
    ),
});
export type Composition = z.infer<typeof compositionSchema>;
export const briefSchema = z.object({
  project: z.string().max(160),
  summary: z
    .string()
    .max(4000)
    .describe(
      "Concise summary of the actual saved brief and requirements. A complete draft requires this field to be non-empty; project, objective, facts, and a revision note do not replace it.",
    ),
  audience: short,
  tone: short,
  objective: short,
  competitionType: short,
  deadline: z.string().max(120),
  deadlineIso: z.iso.datetime().nullable(),
  campaignStatus: z.enum(["unknown", "announced", "completed", "historical"]),
  aiPolicy: z.enum(["not-established", "allowed", "restricted"]),
  requiredStrings: z.array(z.string().max(300)).max(30),
  requiredImageStrings: z.array(z.string().max(300)).max(20),
  requiredAssetIds: z
    .array(z.string().max(100))
    .max(6)
    .optional()
    .describe(
      "Exact kit assets that must appear in the composition, such as a mascot and co-brand logos.",
    ),
  rules: z.array(short).max(30),
  unknowns: z.array(short).max(20),
  facts: z
    .array(
      z.object({
        text: z.string().max(1200),
        sourceIds: z
          .array(z.string())
          .max(10)
          .describe("Real source IDs from this campaign's saved sources."),
        status: z
          .enum([
            "source-backed",
            "user-supplied",
            "conflicting",
            "not-specified",
          ])
          .describe(
            "Use user-supplied for pasted text and uploaded files. Source-backed requires a retrieved readable page and a verbatim evidence quote.",
          ),
        evidence: z
          .array(
            z.object({
              sourceId: z.string(),
              quote: z
                .string()
                .min(1)
                .max(1800)
                .describe(
                  "Verbatim supporting excerpt from this source. Do not paraphrase a quote.",
                ),
            }),
          )
          .max(10)
          .optional(),
      }),
    )
    .max(30),
  format: z.enum(["image", "video-only", "image-or-video", "unknown"]),
});
export const conceptSchema = z.object({
  id: z.string().max(80),
  title: z.string().max(100),
  hook: short,
  rationale: z.string().max(1200),
  stockQuery: z.string().max(150),
  layout: compositionSchema.shape.layout,
  setup: z.string().max(300),
  payoff: z.string().max(300),
  factIndexes: z
    .array(z.number().int().min(0).max(29))
    .max(5)
    .optional()
    .describe(
      "Zero-based indexes of brief facts that shape this specific joke.",
    ),
});
export const campaignDataSchema = z.object({
  brief: briefSchema,
  concepts: z.array(conceptSchema).max(3),
  selectedConceptId: z.string().nullable(),
  composition: compositionSchema,
  caption: z.string().max(5000),
  altText: z.string().max(2000),
  copyReview: z
    .object({ caption: z.boolean(), altText: z.boolean() })
    .optional()
    .describe(
      "Managed by update-campaign. False means the design changed since the copy was checked.",
    ),
  delivery: z
    .array(z.object({ id: z.string(), text: short, confirmed: z.boolean() }))
    .max(25),
  libraryId: z.string().nullable(),
  sample: z.boolean(),
});
export type CampaignData = z.infer<typeof campaignDataSchema>;
export type Brief = CampaignData["brief"];
export const campaignSchema = z.object({
  id: z.string(),
  title: z.string(),
  mode: z.enum(["contest", "brand"]),
  intake: z.string(),
  data: campaignDataSchema,
  version: z.number(),
  approvedVersion: z.number().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Campaign = z.infer<typeof campaignSchema>;
export const sourceSchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  url: z.string().nullable(),
  title: z.string(),
  text: z.string(),
  status: z.enum([
    "read",
    "inaccessible",
    "user-supplied",
    "research-snapshot",
  ]),
  retrievedAt: z.string(),
  note: z.string(),
  links: z.array(z.string()),
  attachment: attachmentInfoSchema.nullable().optional(),
});
export type Source = z.infer<typeof sourceSchema>;
export const checkSchema = z.object({
  id: z.string(),
  kind: z.enum(["pass", "warning", "block"]),
  group: z.enum(["creative", "rules", "delivery"]),
  label: z.string(),
  detail: z.string(),
});
export type Check = z.infer<typeof checkSchema>;
export const revisionSchema = z.object({
  version: z.number(),
  note: z.string(),
  createdAt: z.string(),
});
export const campaignResultSchema = z.object({
  campaign: campaignSchema,
  sources: z.array(sourceSchema),
  revisions: z.array(revisionSchema),
  checks: z.array(checkSchema),
});

export function emptyCampaignData(
  title: string,
  mode: "contest" | "brand",
): CampaignData {
  return {
    brief: {
      project: title,
      summary: "",
      audience: "",
      tone: "Playful, relatable",
      objective: "",
      competitionType:
        mode === "brand" ? "Brand campaign" : "Not yet established",
      deadline: "Not specified",
      deadlineIso: null,
      campaignStatus: "unknown",
      aiPolicy: "not-established",
      requiredStrings: [],
      requiredImageStrings: [],
      rules: [],
      unknowns:
        mode === "contest"
          ? ["Read the full organizer rules and confirm the deadline."]
          : [],
      facts: [],
      format: "unknown",
    },
    concepts: [],
    selectedConceptId: null,
    composition: {
      layout: "reaction",
      aspect: "square",
      background: null,
      secondPhoto: null,
      backgroundLocked: false,
      backgroundColor: "#202027",
      overlay: 0.18,
      logoAssetId: null,
      logoLocked: false,
      layers: [
        {
          id: "setup",
          text: "",
          x: 7,
          y: 5,
          width: 86,
          fontSize: 56,
          color: "#17171c",
          align: "left",
          weight: "bold",
          locked: false,
        },
        {
          id: "payoff",
          text: "",
          x: 7,
          y: 80,
          width: 86,
          fontSize: 54,
          color: "#ffffff",
          align: "center",
          weight: "bold",
          locked: false,
        },
      ],
    },
    caption: "",
    altText: "",
    delivery: [],
    libraryId: null,
    sample: false,
  };
}

export function canvasSize(aspect: Composition["aspect"]) {
  return aspect === "landscape"
    ? { width: 1440, height: 1080 }
    : aspect === "portrait"
      ? { width: 1080, height: 1350 }
      : { width: 1080, height: 1080 };
}

export function checkCampaign(
  data: CampaignData,
  mode: Campaign["mode"],
  now = new Date(),
): Check[] {
  const result: Check[] = [];
  const add = (
    id: string,
    group: Check["group"],
    kind: Check["kind"],
    label: string,
    detail: string,
  ) => result.push({ id, group, kind, label, detail });
  const c = data.composition;
  add(
    "brief",
    "creative",
    data.brief.summary.trim() ? "pass" : "block",
    "Creative brief",
    data.brief.summary.trim()
      ? "The campaign brief is saved."
      : "Save a summary of the actual brief and its requirements.",
  );
  const hasThreeConcepts =
    data.concepts.length === 3 &&
    new Set(data.concepts.map((concept) => concept.id)).size === 3;
  add(
    "concepts",
    "creative",
    hasThreeConcepts ? "pass" : "block",
    "Three concepts",
    hasThreeConcepts
      ? "Three concepts are saved."
      : "Save three distinct concepts for this brief.",
  );
  const hasSelectedConcept = data.concepts.some(
    (concept) => concept.id === data.selectedConceptId,
  );
  add(
    "selected-concept",
    "creative",
    hasSelectedConcept ? "pass" : "block",
    "Selected concept",
    hasSelectedConcept
      ? "A concept is selected for this design."
      : "Select one of the saved concepts for this design.",
  );
  const hasVisual = Boolean(
    c.background || c.backgroundAssetId || c.imageLayers?.length,
  );
  add(
    "photo",
    "creative",
    hasVisual ? "pass" : "block",
    "Visual selected",
    c.backgroundAssetId || c.imageLayers?.length
      ? "Saved brand or character assets are composed as editable layers."
      : c.background
        ? `Photo by ${c.background.photographer} on Pexels.`
        : "Choose a stock photo or a saved brand / character image.",
  );
  if (c.layout === "split")
    add(
      "second-photo",
      "creative",
      c.secondPhoto ? "pass" : "block",
      "Comparison photo",
      c.secondPhoto
        ? "Both sides have a photo."
        : "Choose a second photo for the comparison.",
    );
  const hasText = c.layers.some((l) => l.text.trim());
  for (const layer of c.imageLayers ?? []) {
    if (layer.x + layer.width > 100 || layer.y + layer.height > 100)
      add(
        `overflow-image-${layer.id}`,
        "creative",
        "block",
        "Image leaves the canvas",
        `Move or resize ${layer.label} before export.`,
      );
  }
  add(
    "text",
    "creative",
    hasText ? "pass" : "block",
    "Editable caption layers",
    hasText
      ? "Text is composed as editable layers."
      : "Add your setup and punchline.",
  );
  for (const l of c.layers) {
    const lines = wrapText(
      l.text,
      (l.width / 100) * canvasSize(c.aspect).width,
      l.fontSize,
    );
    if (
      l.x + l.width > 100 ||
      (l.y / 100) * canvasSize(c.aspect).height +
        lines.length * l.fontSize * 1.18 >
        canvasSize(c.aspect).height
    )
      add(
        `overflow-${l.id}`,
        "creative",
        "block",
        "Text leaves the canvas",
        `Move or resize the ${l.id} layer before export.`,
      );
    // The reaction header is a known white surface. Photo regions require
    // visual review; do not pretend a deterministic check can inspect them.
    const bottom =
      (l.y / 100) * canvasSize(c.aspect).height +
      lines.length * l.fontSize * 1.18;
    if (
      l.text.trim() &&
      c.layout === "reaction" &&
      bottom <= canvasSize(c.aspect).height * 0.25
    ) {
      const rgb = l.color
        .slice(1)
        .match(/../g)!
        .map((hex) => {
          const value = parseInt(hex, 16) / 255;
          return value <= 0.04045
            ? value / 12.92
            : ((value + 0.055) / 1.055) ** 2.4;
        });
      const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      if (1.05 / (luminance + 0.05) < 3)
        add(
          `contrast-${l.id}`,
          "creative",
          "block",
          "Header text contrast",
          `Use a darker color for the ${l.id} layer on the white header.`,
        );
    }
  }
  add(
    "caption",
    "creative",
    data.caption.trim() ? "pass" : "block",
    "Post copy",
    data.caption.trim()
      ? "Post copy is included in the delivery package."
      : "Add the caption that will travel with this image.",
  );
  add(
    "alt",
    "creative",
    data.altText.trim() ? "pass" : "block",
    "Alt text",
    data.altText.trim()
      ? "Description is included in the delivery package."
      : "Add a short image description for accessibility.",
  );
  for (const field of ["caption", "altText"] as const) {
    if (data.copyReview?.[field] === false)
      add(
        `review-${field}`,
        "creative",
        "block",
        field === "caption"
          ? "Post copy needs review"
          : "Alt text needs review",
        `The design or brief changed. Update ${field === "caption" ? "the post copy" : "the image description"}, or confirm it still matches this version.`,
      );
  }
  const presentAssets = new Set([
    c.logoAssetId,
    c.backgroundAssetId,
    ...(c.imageLayers ?? []).map((l) => l.assetId),
  ]);
  for (const assetId of data.brief.requiredAssetIds ?? []) {
    add(
      `asset-${assetId}`,
      "rules",
      presentAssets.has(assetId) ? "pass" : "block",
      "Required brand / character asset",
      presentAssets.has(assetId)
        ? "The exact saved asset is included."
        : "Add the required character or brand image from the selected kit.",
    );
  }
  for (const [index, fact] of data.brief.facts.entries()) {
    if (fact.status === "source-backed" && !fact.evidence?.length)
      add(
        `evidence-${index}`,
        "rules",
        "warning",
        "Supporting excerpt missing",
        "Attach the source excerpt so this claim can be checked directly.",
      );
  }
  for (const str of data.brief.requiredStrings)
    add(
      `string-${str}`,
      "rules",
      data.caption.includes(str) ? "pass" : "block",
      str,
      data.caption.includes(str)
        ? "Exact wording is present in post copy."
        : "Add this exact wording to the post copy.",
    );
  for (const str of data.brief.requiredImageStrings)
    add(
      `image-${str}`,
      "rules",
      c.layers.some((l) => l.text.includes(str)) ? "pass" : "block",
      str,
      "This wording is required inside the image.",
    );
  if (data.brief.format === "video-only")
    add(
      "format",
      "rules",
      "block",
      "Video required",
      "This studio exports static images; it cannot complete this video-only entry path.",
    );
  if (mode === "contest") {
    const closed =
      ["completed", "historical"].includes(data.brief.campaignStatus) ||
      Boolean(data.brief.deadlineIso && new Date(data.brief.deadlineIso) < now);
    add(
      "deadline",
      "rules",
      closed ? "warning" : data.brief.deadlineIso ? "pass" : "warning",
      closed ? "Past contest / deadline" : "Contest deadline",
      `${data.brief.deadline}${closed ? ". This is a creative draft, not a live entry confirmation." : ""}`,
    );
    add(
      "ai",
      "rules",
      data.brief.aiPolicy === "restricted"
        ? "block"
        : data.brief.aiPolicy === "allowed"
          ? "pass"
          : "warning",
      "AI entry policy",
      data.brief.aiPolicy === "not-established"
        ? "The reviewed sources do not establish an AI policy."
        : data.brief.aiPolicy === "restricted"
          ? "The brief records an AI restriction; verify eligibility."
          : "The brief records explicit permission.",
    );
  }
  for (const [i, unknown] of data.brief.unknowns.entries())
    add(`unknown-${i}`, "rules", "warning", "Unresolved detail", unknown);
  if (data.brief.facts.some((f) => f.status === "conflicting"))
    add(
      "conflict",
      "rules",
      "warning",
      "Conflicting evidence",
      "Resolve the conflicting source claims in the brief.",
    );
  for (const step of data.delivery)
    add(
      `delivery-${step.id}`,
      "delivery",
      step.confirmed ? "pass" : "warning",
      step.text,
      step.confirmed
        ? "Confirmed by the user; not independently verified."
        : "Still to do outside Consocial.",
    );
  return result;
}

// Shared by SVG preview and raster export, so line wrapping is identical.
export function wrapText(
  text: string,
  width: number,
  fontSize: number,
): string[] {
  const limit = Math.max(5, Math.floor(width / (fontSize * 0.56)));
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if ((line + " " + word).trim().length > limit && line) {
        lines.push(line);
        line = "";
      }
      if (word.length > limit) {
        if (line) {
          lines.push(line);
          line = "";
        }
        for (let p = 0; p < word.length; p += limit) {
          const part = word.slice(p, p + limit);
          if (part.length === limit) lines.push(part);
          else line = part;
        }
      } else line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
  }
  return lines;
}

export function assertUnlocked(previous: Composition, next: Composition) {
  if (
    previous.backgroundLocked &&
    ((previous.backgroundAssetId ?? null) !==
      (next.backgroundAssetId ?? null) ||
      JSON.stringify(previous.background) !== JSON.stringify(next.background) ||
      JSON.stringify(previous.secondPhoto) !==
        JSON.stringify(next.secondPhoto) ||
      previous.overlay !== next.overlay ||
      previous.backgroundColor !== next.backgroundColor)
  )
    throw new Error(
      "Background is locked. Unlock it before changing either photo or its shade.",
    );
  if (previous.logoLocked && previous.logoAssetId !== next.logoAssetId)
    throw new Error("Logo is locked. Unlock it before changing the logo.");
  for (const old of previous.layers.filter((l) => l.locked)) {
    const layer = next.layers.find((l) => l.id === old.id);
    if (
      !layer ||
      JSON.stringify({ ...old, locked: false }) !==
        JSON.stringify({ ...layer, locked: false })
    )
      throw new Error(
        `The ${old.id} layer is locked. Unlock it in a separate edit first.`,
      );
  }
  for (const old of (previous.imageLayers ?? []).filter((l) => l.locked)) {
    const layer = next.imageLayers?.find((l) => l.id === old.id);
    if (
      !layer ||
      JSON.stringify({ ...old, locked: false }) !==
        JSON.stringify({ ...layer, locked: false })
    )
      throw new Error(
        `${old.label} is locked. Unlock it in a separate edit first.`,
      );
  }
}
