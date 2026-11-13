import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { studioErrors } from "../server/lib/consocial.js";
import { resolveStockPhotoKey } from "../server/lib/stock-photo-credentials.js";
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
    const key = await resolveStockPhotoKey();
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
    try {
      const data = z
        .object({
          total_results: z.number().int().nonnegative(),
          photos: z.array(
            z.object({
              id: z.number(),
              url: z.string(),
              src: z.object({ large2x: z.string(), medium: z.string() }),
              photographer: z.string(),
              photographer_url: z.string(),
              alt: z.string().nullish(),
            }),
          ),
        })
        .parse(await response.json());
      const photos = z.array(photoSchema).parse(
        data.photos.map((p) => ({
          id: p.id,
          url: p.url,
          src: p.src.large2x,
          thumb: p.src.medium,
          photographer: p.photographer,
          photographerUrl: p.photographer_url,
          alt: (p.alt || "Stock photo").slice(0, 600),
        })),
      );
      return { photos, total: data.total_results, page };
    } catch {
      return studioErrors.noWrite(
        "Pexels returned an unreadable response. Try the photo search again.",
        "provider_unavailable",
        { statusCode: 502 },
      );
    }
  },
});
