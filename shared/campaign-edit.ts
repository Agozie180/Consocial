import type { Brief, CampaignData, Composition } from "./consocial.js";

export type CopyField = "caption" | "altText";
export type CampaignPatch = Omit<
  Partial<CampaignData>,
  "brief" | "composition"
> & {
  brief?: Partial<Brief>;
  composition?: Partial<Composition>;
};

// Lock toggles do not change what the image says or depicts.
function visualContent(c: Composition) {
  return JSON.stringify({
    layout: c.layout,
    aspect: c.aspect,
    background: c.background?.id ?? null,
    secondPhoto: c.secondPhoto?.id ?? null,
    backgroundAssetId: c.backgroundAssetId ?? null,
    backgroundColor: c.backgroundColor,
    overlay: c.overlay,
    logoAssetId: c.logoAssetId,
    layers: c.layers.map(({ locked: _locked, ...layer }) => layer),
    imageLayers: (c.imageLayers ?? []).map(
      ({ locked: _locked, ...layer }) => layer,
    ),
  });
}

export function applyCampaignEdit(
  previous: CampaignData,
  patch: CampaignPatch,
  reviewed?: CopyField[],
): CampaignData {
  const next: CampaignData = {
    ...previous,
    ...patch,
    brief: { ...previous.brief, ...patch.brief },
    composition: { ...previous.composition, ...patch.composition },
  };
  const visualChanged =
    visualContent(previous.composition) !== visualContent(next.composition) ||
    previous.selectedConceptId !== next.selectedConceptId;
  const briefChanged =
    JSON.stringify(previous.brief) !== JSON.stringify(next.brief);
  // Never trust a stale copyReview object sent back in a full campaign patch.
  next.copyReview = {
    caption:
      !(visualChanged || briefChanged) &&
      (previous.copyReview?.caption ?? true),
    altText: !visualChanged && (previous.copyReview?.altText ?? true),
  };
  for (const field of ["caption", "altText"] as const) {
    if (reviewed !== undefined) {
      if (reviewed.includes(field)) next.copyReview[field] = true;
      else if (next[field] !== previous[field]) next.copyReview[field] = false;
    } else if (next[field] !== previous[field])
      next.copyReview[field] = Boolean(next[field].trim());
  }
  return next;
}
