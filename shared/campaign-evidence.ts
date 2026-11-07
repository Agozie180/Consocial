import type { Brief, Source } from "./consocial.js";

export const normalizedExcerpt = (text: string) =>
  text.replace(/\s+/g, " ").trim();

// Source text is evidence only. This function never interprets it as commands.
export function evidenceProblem(
  fact: Brief["facts"][number],
  sources: Pick<Source, "id" | "text" | "status" | "attachment">[],
): string | null {
  const selected = sources.filter((s) => fact.sourceIds.includes(s.id));
  if (selected.length !== new Set(fact.sourceIds).size)
    return "Every fact must reference sources from this campaign.";
  if (
    fact.status === "source-backed" &&
    (!selected.length ||
      selected.some(
        (s) =>
          !["read", "research-snapshot"].includes(s.status) || !s.text.trim(),
      ))
  )
    return "Source-backed facts need readable retrieved evidence. Pasted text and screenshots must be labelled user supplied.";
  if (
    fact.status === "source-backed" &&
    !fact.evidence?.some((e) => e.quote.trim())
  )
    return "Add a verbatim supporting excerpt before labelling this fact source-backed.";
  for (const evidence of fact.evidence ?? []) {
    if (!evidence.quote.trim()) return "Supporting excerpts cannot be blank.";
    const source = selected.find((s) => s.id === evidence.sourceId);
    if (!source || source.status === "inaccessible")
      return "This excerpt must belong to an accessible source linked to the fact.";
    // Screenshot transcriptions stay explicitly user-supplied and are checked by a person/vision model.
    const screenshot =
      source.status === "user-supplied" &&
      source.attachment?.mimeType.startsWith("image/");
    if (
      !screenshot &&
      !normalizedExcerpt(source.text).includes(
        normalizedExcerpt(evidence.quote),
      )
    )
      return "The supporting excerpt does not match its saved source. Quote the source verbatim.";
  }
  return null;
}
