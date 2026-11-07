import { ssrfSafeFetch } from "@agent-native/core/extensions/url-safety";

export function extractUrls(text: string): string[] {
  return [
    ...new Set(
      (
        text
          .replace(/(https?:\/\/)/g, "\n$1")
          .match(/https?:\/\/[^\s<>"\])]+/g) ?? []
      ).map((u) => u.replace(/[.,;]+$/, "")),
    ),
  ].slice(0, 6);
}
export function readableHtml(html: string) {
  return html
    .replace(
      /<(script|style|nav|noscript|svg|header|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,
      " ",
    )
    .replace(/<\/(p|div|h[1-6]|li|section|article)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (entity, code: string) => {
      const point = /^x/i.test(code)
        ? parseInt(code.slice(1), 16)
        : Number(code);
      return point > 0 && point <= 0x10ffff
        ? String.fromCodePoint(point)
        : entity;
    })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n/g, "\n")
    .trim();
}
export async function boundedBody(response: Response, maxBytes = 1_000_000) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("The source returned no readable body.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) throw new Error("Source exceeds the size limit.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks);
}
export async function readSource(url: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password)
    throw new Error("Use a public HTTPS URL without credentials.");
  if (
    [
      "x.com",
      "www.x.com",
      "twitter.com",
      "www.twitter.com",
      "mobile.twitter.com",
      "mobile.x.com",
    ].includes(parsed.hostname)
  )
    throw new Error(
      "This X link is saved, but the post cannot be read here. Paste the announcement and organizer replies, or upload screenshots. Include any public project or rules links.",
    );
  const response = await ssrfSafeFetch(url, {
    signal: AbortSignal.timeout(15000),
    headers: { Accept: "text/html, text/plain, application/json" },
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(
      `Source returned HTTP ${response.status}. Paste the announcement text to continue.`,
    );
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!/text\/|application\/json/.test(contentType)) {
    await response.body?.cancel();
    throw new Error(
      "This URL is not a text page. Paste its text or attach the reference in chat.",
    );
  }
  const raw = (await boundedBody(response)).toString("utf8");
  const title = readableHtml(
    raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? parsed.hostname,
  ).slice(0, 200);
  const text = (
    contentType.includes("html") ? readableHtml(raw) : raw.trim()
  ).slice(0, 18000);
  if (
    text.length < 120 ||
    /^(just a moment|access denied|enable javascript)/i.test(title)
  )
    throw new Error(
      "This source is a sign-in or browser challenge. Paste the post or rules text to continue.",
    );
  const links = [...raw.matchAll(/href=["']([^"']+)["']/gi)]
    .map((m) => {
      try {
        return new URL(m[1], url).href;
      } catch {
        return "";
      }
    })
    .filter(
      (v) =>
        v.startsWith("https://") &&
        /rules|faq|docs|contest|creators|about|terms/i.test(v),
    );
  return { title, text, links: [...new Set(links)].slice(0, 8) };
}
