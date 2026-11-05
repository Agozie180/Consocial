import { defineAction } from "@agent-native/core/action";
import { resolveSecretDetailed } from "@agent-native/core/server";
import { z } from "zod";

import { studioErrors } from "../server/lib/consocial.js";
import { photoSchema } from "../shared/consocial.js";
export default defineAction({
  description:
    "Search Pexels for licensed stock photos for a meme. Keep photographer, source URL, and photo IDs with the selected image. This sources real photos; it does not generate mascot identities.",
  schema: z.object({
    query: z
      .string()
      .trim()
      .min(2)
      .max(150)
      .describe(
        "Concrete visual situation, such as stressed office worker or relaxed cat",
      ),
    page: z.coerce
      .number()
      .int()
      .min(1)
      .max(10)
      .default(1)
      .describe("Page 1–10; defaults to 1"),
  }),
  outputSchema: z.object({
    photos: z.array(photoSchema),
    total: z.number(),
    page: z.number(),
  }),
  errors: studioErrors,
  http: { method: "GET" },
  run: async ({ query, page }) => {
    const credential = await resolveSecretDetailed("PEXELS_API_KEY");
    if (credential.lookupFailed)
      studioErrors.noWrite(
        "The credential store is temporarily unavailable. Try again.",
        "provider_unavailable",
        { statusCode: 503 },
      );
    const key = credential.value;
    if (!key)
      return studioErrors.noWrite(
        "Connect Pexels in Settings → API keys to search stock photos.",
        "setup_required",
        { statusCode: 409 },
      );
    let response: Response;
    try {
      response = await fetch(
        `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=12&page=${page}`,
        { headers: { Authorization: key }, signal: AbortSignal.timeout(15000) },
      );
    } catch {
      return studioErrors.noWrite(
        "Pexels could not be reached. Your draft is saved; try again shortly.",
        "provider_unavailable",
        { statusCode: 503 },
      );
    }
    if (!response.ok)
      studioErrors.noWrite(
        `Pexels returned HTTP ${response.status}. ${response.status === 401 ? "Check the connected key." : "Try again later."}`,
        "provider_unavailable",
        { statusCode: response.status === 429 ? 429 : 502 },
      );
    const data = await response.json();
    const photos = z
      .array(photoSchema)
      .parse(
        data.photos.map((p: any) => ({
          id: p.id,
          url: p.url,
          src: p.src.large2x,
          thumb: p.src.medium,
          photographer: p.photographer,
          photographerUrl: p.photographer_url,
          alt: p.alt ?? "Stock photo",
        })),
      );
    return { photos, total: Number(data.total_results), page };
  },
});
