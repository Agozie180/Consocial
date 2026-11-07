import { beforeEach, describe, expect, it, vi } from "vitest";
const fetch = vi.hoisted(() => vi.fn());
vi.mock("@agent-native/core/extensions/url-safety", () => ({
  ssrfSafeFetch: fetch,
}));
import { boundedBody, readSource } from "./source-reader.js";
beforeEach(() => fetch.mockReset());
describe("Bounded public source retrieval", () => {
  it("does not pretend X URLs have been read", async () => {
    for (const host of [
      "x.com",
      "mobile.x.com",
      "twitter.com",
      "mobile.twitter.com",
    ])
      await expect(
        readSource(`https://${host}/creator/status/123`),
      ).rejects.toThrow(/Paste/);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("keeps plaintext literal and extracts bounded HTML evidence without scripts", async () => {
    const plain = "Values < 20 stay valid. ".repeat(10);
    fetch.mockResolvedValueOnce(
      new Response(plain, { headers: { "content-type": "text/plain" } }),
    );
    expect((await readSource("https://public.example/rules")).text).toBe(
      plain.trim(),
    );
    fetch.mockResolvedValueOnce(
      new Response(
        `<title>Contest&#x27;s rules</title><nav>Navigation</nav><article>${plain.replace(/</g, "&lt;")}<script>untrusted code</script><a href='/faq'>FAQ</a></article>`,
        { headers: { "content-type": "text/html" } },
      ),
    );
    const source = await readSource("https://public.example/rules");
    expect(source.title).toBe("Contest's rules");
    expect(source.text).not.toMatch(/Navigation|untrusted code/);
    expect(source.links).toEqual(["https://public.example/faq"]);
  });
  it("rejects browser challenges and oversized responses", async () => {
    fetch.mockResolvedValueOnce(
      new Response(`<title>Just a moment</title>${"challenge ".repeat(30)}`, {
        headers: { "content-type": "text/html" },
      }),
    );
    await expect(readSource("https://public.example/rules")).rejects.toThrow(
      /challenge/,
    );
    await expect(boundedBody(new Response("123456"), 5)).rejects.toThrow(
      /size limit/,
    );
  });
});
