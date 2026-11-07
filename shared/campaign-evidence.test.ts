import { describe, expect, it } from "vitest";

import { evidenceProblem } from "./campaign-evidence.js";
import type { Brief, Source } from "./consocial.js";

const source: Source = {
  id: "rules",
  campaignId: "campaign",
  url: "https://example.test/rules",
  title: "Rules",
  text: "Deadline: November 9.\nUse #Original in your post.",
  status: "read",
  retrievedAt: "2026-11-07",
  links: [],
  note: "Retrieved",
};
const fact: Brief["facts"][number] = {
  text: "The required hashtag is #Original.",
  status: "source-backed",
  sourceIds: ["rules"],
  evidence: [{ sourceId: "rules", quote: "Use #Original in your post." }],
};
describe("Evidence labels and supporting excerpts", () => {
  it("rejects inaccessible and user-supplied evidence labelled retrieved", () => {
    for (const status of ["inaccessible", "user-supplied"] as const)
      expect(evidenceProblem(fact, [{ ...source, status }])).toMatch(
        /readable retrieved/,
      );
    expect(evidenceProblem(fact, [{ ...source, text: "" }])).toMatch(
      /readable retrieved/,
    );
  });
  it("accepts real excerpts and rejects invented quotes or cross-campaign IDs", () => {
    expect(evidenceProblem(fact, [source])).toBeNull();
    expect(
      evidenceProblem(
        { ...fact, evidence: [{ sourceId: "rules", quote: "Use #Invented" }] },
        [source],
      ),
    ).toMatch(/does not match/);
    expect(
      evidenceProblem({ ...fact, sourceIds: ["other"] }, [source]),
    ).toMatch(/this campaign/);
    expect(evidenceProblem({ ...fact, evidence: [] }, [source])).toMatch(
      /verbatim/,
    );
    expect(
      evidenceProblem(
        { ...fact, evidence: [{ sourceId: "rules", quote: "   " }] },
        [source],
      ),
    ).toMatch(/verbatim|blank/);
  });
  it("keeps screenshot transcriptions user-supplied", () => {
    const screenshot = {
      ...source,
      status: "user-supplied" as const,
      text: "",
      attachment: { filename: "rules.png", mimeType: "image/png", size: 100 },
    };
    expect(
      evidenceProblem({ ...fact, status: "user-supplied" }, [screenshot]),
    ).toBeNull();
    expect(evidenceProblem(fact, [screenshot])).toMatch(/readable retrieved/);
  });
});
