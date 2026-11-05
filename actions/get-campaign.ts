import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { campaignResult, studioErrors } from "../server/lib/consocial.js";
import { campaignResultSchema } from "../shared/consocial.js";
export default defineAction({
  description:
    "Read a campaign with sourced brief, concepts, composition, current version, history, and deterministic checks.",
  schema: z.object({ id: z.string().describe("Campaign ID") }),
  outputSchema: campaignResultSchema,
  errors: studioErrors,
  http: { method: "GET" },
  run: ({ id }) => campaignResult(id),
});
