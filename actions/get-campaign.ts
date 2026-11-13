import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { campaignResult, studioErrors } from "../server/lib/consocial.js";
import { campaignResultSchema } from "../shared/consocial.js";
export default defineAction({
  description:
    "Read a campaign with sourced brief, concepts, composition, current version, history, checks, and bounded source excerpts. Use read-campaign-source for each relevant full source; request full text only for the human studio UI.",
  schema: z.object({
    id: z.string().describe("Campaign ID"),
    sourceText: z
      .enum(["excerpt", "full"])
      .default("excerpt")
      .describe(
        'Source payload: "excerpt" by default for agent work; "full" is for the Sources UI and can be large',
      ),
  }),
  outputSchema: campaignResultSchema,
  errors: studioErrors,
  http: { method: "GET" },
  run: ({ id, sourceText = "excerpt" }) =>
    campaignResult(id, { sourceText }),
});
