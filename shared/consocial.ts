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
  style: z
    .enum(["caption", "impact", "label"])
    .optional()
    .describe(
      "caption: clean sans-serif (default; best on white panels). impact: classic all-caps meme type with a thick outline, white on photos. label: text on a solid box for naming people or objects in a photo.",
    ),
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
  layout: z
    .enum(["reaction", "split", "poster", "stacked"])
    .describe(
      "reaction: white caption header over a photo. split: two photos side by side. poster: full-bleed photo with top/bottom text. stacked: two rows, each a white text panel (left) beside a photo (right), for reject-vs-prefer contrasts.",
    ),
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
  textLength: z.number().int().nonnegative().optional(),
  textTruncated: z.boolean().optional(),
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

export function usesSecondPhoto(layout: Composition["layout"]) {
  return layout === "split" || layout === "stacked";
}

/** White panels drawn by the layout itself, as canvas pixel rectangles. */
export function whitePanels(c: Pick<Composition, "layout" | "aspect">) {
  const { width: w, height: h } = canvasSize(c.aspect);
  if (c.layout === "reaction") return [{ x: 0, y: 0, width: w, height: h / 4 }];
  if (c.layout === "stacked")
    return [
      { x: 0, y: 0, width: w / 2, height: h / 2 },
      { x: 0, y: h / 2, width: w / 2, height: h / 2 },
    ];
  return [];
}

export function textBlockHeight(layer: TextLayer, canvasWidth: number) {
  return (
    wrapText(
      layer.text,
      (layer.width / 100) * canvasWidth,
      layer.fontSize,
      layer.style,
    ).length *
    layer.fontSize *
    LINE_HEIGHT
  );
}

export const LINE_HEIGHT = 1.18;

export function relativeLuminance(hex: string) {
  const rgb = hex
    .slice(1)
    .match(/../g)!
    .map((part) => {
      const value = parseInt(part, 16) / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function isLightColor(hex: string) {
  return relativeLuminance(hex) > 0.4;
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
  if (!data.sample) {
    add(
      "brief-facts",
      "creative",
      data.brief.facts.length ? "pass" : "block",
      "Brief mechanisms",
      data.brief.facts.length
        ? "The creative work is grounded in explicit brief facts."
        : "Extract at least one source-attributed fact or constraint before ideating.",
    );
    const unlinkedFacts = data.brief.facts.filter(
      (fact) => fact.sourceIds.length === 0,
    );
    if (unlinkedFacts.length)
      add(
        "fact-sources",
        "creative",
        "block",
        "Fact provenance",
        "Link every brief fact to the saved source it came from.",
      );
    for (const concept of data.concepts) {
      const fieldsReady = [
        concept.title,
        concept.hook,
        concept.stockQuery,
        concept.setup,
        concept.payoff,
      ].every((value) => value.trim().length > 0);
      const rationaleReady = concept.rationale.trim().length >= 80;
      const premiseReady =
        normalizeCreativeText(concept.setup) !==
        normalizeCreativeText(concept.payoff);
      add(
        `concept-quality-${concept.id}`,
        "creative",
        fieldsReady && rationaleReady && premiseReady ? "pass" : "block",
        `${concept.title || "Untitled concept"} reasoning`,
        fieldsReady && rationaleReady && premiseReady
          ? "The setup, turn, rationale, and visual search are explicit."
          : "Give this concept a specific setup, a different payoff, a concrete stock query, and a rationale of at least 80 characters explaining why the joke follows from the brief.",
      );
      const factIndexes = concept.factIndexes ?? [];
      add(
        `concept-facts-${concept.id}`,
        "creative",
        factIndexes.length > 0 ? "pass" : "block",
        `${concept.title || "Untitled concept"} evidence link`,
        factIndexes.length > 0
          ? "The concept identifies the brief facts that cause its joke."
          : "Link this concept to at least one relevant brief fact with factIndexes.",
      );
      const linkedFactText = factIndexes
        .map((index) => data.brief.facts[index]?.text ?? "")
        .join(" ");
      if (
        linkedFactText &&
        !hasMeaningfulOverlap(
          linkedFactText,
          `${concept.hook} ${concept.rationale} ${concept.setup} ${concept.payoff}`,
        )
      )
        add(
          `concept-relevance-${concept.id}`,
          "creative",
          "warning",
          `${concept.title || "Untitled concept"} relevance`,
          "The cited fact and the joke share no clear concrete terms. Review whether the fact actually causes this premise.",
        );
    }
    for (let left = 0; left < data.concepts.length; left += 1) {
      for (let right = left + 1; right < data.concepts.length; right += 1) {
        const a = data.concepts[left];
        const b = data.concepts[right];
        if (conceptSimilarity(a, b) >= 0.78)
          add(
            `concept-distinct-${a.id}-${b.id}`,
            "creative",
            "block",
            "Concepts repeat the same joke",
            `Rewrite “${a.title}” or “${b.title}” with a different comic premise, not a paraphrase.`,
          );
      }
    }
  }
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
  const selectedConcept = data.concepts.find(
    (concept) => concept.id === data.selectedConceptId,
  );
  if (selectedConcept && !data.sample) {
    add(
      "selected-layout",
      "creative",
      selectedConcept.layout === c.layout ? "pass" : "block",
      "Selected concept layout",
      selectedConcept.layout === c.layout
        ? "The canvas uses the selected concept's layout."
        : "Change the canvas layout or selected concept so they describe the same design.",
    );
    const visibleText = c.layers.map((layer) =>
      normalizeCreativeText(layer.text),
    );
    const setupVisible = visibleText.includes(
      normalizeCreativeText(selectedConcept.setup),
    );
    const payoffVisible = visibleText.includes(
      normalizeCreativeText(selectedConcept.payoff),
    );
    add(
      "selected-copy",
      "creative",
      setupVisible && payoffVisible ? "pass" : "block",
      "Selected concept on canvas",
      setupVisible && payoffVisible
        ? "The editable layers contain the selected setup and payoff."
        : "Update the selected concept or canvas so the saved setup and payoff exactly match the visible wording.",
    );
    if (
      c.background &&
      !hasMeaningfulOverlap(selectedConcept.stockQuery, c.background.alt)
    )
      add(
        "photo-fit",
        "creative",
        "warning",
        "Photo supports the joke",
        "The selected photo description does not clearly overlap the concept's visual query. Confirm that its subject and reaction carry the setup/payoff.",
      );
  }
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
  if (usesSecondPhoto(c.layout))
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
  const { width: canvasW, height: canvasH } = canvasSize(c.aspect);
  for (const l of c.layers) {
    const top = (l.y / 100) * canvasH;
    const bottom = top + textBlockHeight(l, canvasW);
    if (l.x + l.width > 100 || bottom > canvasH)
      add(
        `overflow-${l.id}`,
        "creative",
        "block",
        "Text leaves the canvas",
        `Move or resize the ${l.id} layer before export.`,
      );
    // Layout panels are known white surfaces; label boxes supply their own
    // contrast. Photo regions require visual review, not a pretend check.
    const left = (l.x / 100) * canvasW;
    const right = ((l.x + l.width) / 100) * canvasW;
    const onWhitePanel = whitePanels(c).some(
      (panel) =>
        left >= panel.x - 1 &&
        right <= panel.x + panel.width + 1 &&
        top >= panel.y - 1 &&
        bottom <= panel.y + panel.height + 1,
    );
    if (
      l.text.trim() &&
      l.style !== "label" &&
      onWhitePanel &&
      1.05 / (relativeLuminance(l.color) + 0.05) < 3
    )
      add(
        `contrast-${l.id}`,
        "creative",
        "block",
        "Header text contrast",
        `Use a darker color for the ${l.id} layer on the white panel.`,
      );
  }
  addPunchChecks(c, add);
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
  const normalizedAlt = normalizeCreativeText(data.altText);
  const missingVisibleText = c.layers
    .filter((layer) => layer.text.trim())
    .filter(
      (layer) => !normalizedAlt.includes(normalizeCreativeText(layer.text)),
    );
  if (data.altText.trim() && missingVisibleText.length)
    add(
      "alt-visible-text",
      "creative",
      "block",
      "Alt text matches visible wording",
      `Include the exact visible wording from: ${missingVisibleText.map((layer) => layer.id).join(", ")}.`,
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

const CREATIVE_STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "also",
  "and",
  "are",
  "because",
  "before",
  "brief",
  "but",
  "for",
  "from",
  "have",
  "into",
  "joke",
  "meme",
  "that",
  "the",
  "their",
  "this",
  "through",
  "when",
  "with",
  "your",
]);

function normalizeCreativeText(text: string) {
  return text
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function creativeTokens(text: string) {
  return new Set(
    normalizeCreativeText(text)
      .split(" ")
      .filter((token) => token.length >= 3 && !CREATIVE_STOP_WORDS.has(token)),
  );
}

function hasMeaningfulOverlap(left: string, right: string) {
  const leftTokens = creativeTokens(left);
  const rightTokens = creativeTokens(right);
  return [...leftTokens].some((token) => rightTokens.has(token));
}

function conceptSimilarity(
  left: CampaignData["concepts"][number],
  right: CampaignData["concepts"][number],
) {
  const leftTokens = creativeTokens(
    `${left.hook} ${left.setup} ${left.payoff}`,
  );
  const rightTokens = creativeTokens(
    `${right.hook} ${right.setup} ${right.payoff}`,
  );
  if (!leftTokens.size || !rightTokens.size) return 0;
  const intersection = [...leftTokens].filter((token) =>
    rightTokens.has(token),
  ).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;
  return intersection / union;
}

const VAGUE_PAYOFFS = new Set([
  "me",
  "also me",
  "literally me",
  "me rn",
  "me right now",
  "mood",
  "same",
  "relatable",
  "this",
  "us",
]);

function wordCount(text: string) {
  return normalizeCreativeText(text).split(" ").filter(Boolean).length;
}

/**
 * Craft heuristics. They are warnings because taste needs a human, but each
 * names a common reason a technically complete meme does not land.
 */
function addPunchChecks(
  c: Composition,
  add: (
    id: string,
    group: Check["group"],
    kind: Check["kind"],
    label: string,
    detail: string,
  ) => void,
) {
  const visible = c.layers.filter((layer) => layer.text.trim());
  const totalWords = visible.reduce(
    (sum, layer) => sum + wordCount(layer.text),
    0,
  );
  if (totalWords > 32)
    add(
      "read-time",
      "creative",
      "warning",
      "Two-second read",
      `The image carries ${totalWords} words. Strong memes usually read in under two seconds; cut to the words the joke needs and move context to the caption.`,
    );
  for (const layer of visible) {
    if (wordCount(layer.text) > 22)
      add(
        `wordy-${layer.id}`,
        "creative",
        "warning",
        "Line is doing too much",
        `Trim the ${layer.id} layer to one idea; long lines bury the turn.`,
      );
  }
  const setup = visible.find((layer) => layer.id === "setup");
  const payoff = visible.find((layer) => layer.id === "payoff");
  if (!setup || !payoff) return;
  const payoffReadFirst =
    c.layout === "split" ? payoff.x + 5 < setup.x : payoff.y + 2 < setup.y;
  if (payoffReadFirst)
    add(
      "punch-order",
      "creative",
      "warning",
      "Punchline lands first",
      "Readers meet the payoff before the setup. Place the punchline last in reading order so the turn arrives at the end.",
    );
  if (
    /^when\b/i.test(setup.text.trim()) &&
    VAGUE_PAYOFFS.has(normalizeCreativeText(payoff.text))
  )
    add(
      "vague-reaction",
      "creative",
      "warning",
      "Generic “when X / me” format",
      "A one-word reaction leaves the photo to carry the whole joke. Give the payoff a specific line, label, or misunderstanding that only this campaign could produce.",
    );
}

const WIDTH_FACTOR: Record<NonNullable<TextLayer["style"]>, number> = {
  caption: 0.56,
  label: 0.58,
  // Anton is condensed, but uppercase averages ~0.43em; keep headroom.
  impact: 0.48,
};

export function displayText(text: string, style: TextLayer["style"]) {
  return style === "impact" ? text.toLocaleUpperCase() : text;
}

/** Conservative rendered width, used for label boxes and fitting. */
export function estimateLineWidth(
  line: string,
  fontSize: number,
  style: TextLayer["style"],
) {
  return line.length * fontSize * WIDTH_FACTOR[style ?? "caption"] * 0.92;
}

// Shared by SVG preview and raster export, so line wrapping is identical.
export function wrapText(
  text: string,
  width: number,
  fontSize: number,
  style?: TextLayer["style"],
): string[] {
  text = displayText(text, style);
  const limit = Math.max(
    5,
    Math.floor(width / (fontSize * WIDTH_FACTOR[style ?? "caption"])),
  );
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
