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
  color: color.describe("Hex text color. Reaction layout's top 25% is white: use dark setup text there."),
  align: z.enum(["left", "center", "right"]),
  weight: z.enum(["normal", "bold"]),
  locked: z.boolean().describe("False for a new draft unless the user asks to lock. Preserve existing locks."),
});
export type TextLayer = z.infer<typeof layerSchema>;
export const compositionSchema = z.object({
  layout: z.enum(["reaction", "split", "poster"]),
  aspect: z.enum(["square", "portrait", "landscape"]),
  background: photoSchema.nullable(),
  secondPhoto: photoSchema.nullable(),
  backgroundLocked: z.boolean().describe("False for a new draft. Unlocking an existing photo requires user approval."),
  backgroundColor: color,
  overlay: z.number().min(0).max(0.8),
  layers: z.array(layerSchema).max(8),
  logoAssetId: z.string().max(100).nullable(),
  logoLocked: z.boolean(),
});
export type Composition = z.infer<typeof compositionSchema>;
export const briefSchema = z.object({
  project: z.string().max(160),
  summary: z.string().max(4000),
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
  rules: z.array(short).max(30),
  unknowns: z.array(short).max(20),
  facts: z
    .array(
      z.object({
        text: z.string().max(1200),
        sourceIds: z.array(z.string()).max(10),
        status: z.enum([
          "source-backed",
          "user-supplied",
          "conflicting",
          "not-specified",
        ]),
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
});
export const campaignDataSchema = z.object({
  brief: briefSchema,
  concepts: z.array(conceptSchema).max(3),
  selectedConceptId: z.string().nullable(),
  composition: compositionSchema,
  caption: z.string().max(5000),
  altText: z.string().max(2000),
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
    "photo",
    "creative",
    c.background ? "pass" : "block",
    "Visual selected",
    c.background
      ? `Photo by ${c.background.photographer} on Pexels.`
      : "Choose a stock photo for this composition.",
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
    const bottom = (l.y / 100) * canvasSize(c.aspect).height + lines.length * l.fontSize * 1.18;
    if (l.text.trim() && c.layout === "reaction" && bottom <= canvasSize(c.aspect).height * 0.25) {
      const rgb = l.color.slice(1).match(/../g)!.map((hex) => {
        const value = parseInt(hex, 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      if (1.05 / (luminance + 0.05) < 3)
        add(`contrast-${l.id}`, "creative", "block", "Header text contrast", `Use a darker color for the ${l.id} layer on the white header.`);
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
    (JSON.stringify(previous.background) !== JSON.stringify(next.background) ||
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
}
