import { writeFile } from "node:fs/promises";

import { chromium, request, expect } from "@playwright/test";
import sharp from "sharp";

const baseURL = "http://localhost:8100";
const api = await request.newContext({
  baseURL,
  storageState: ".tmp/qa-storage.json",
  extraHTTPHeaders: { Origin: baseURL },
});
const anonymous = await request.newContext({
  baseURL,
  extraHTTPHeaders: { Origin: baseURL },
});
const browser = await chromium.launch({ headless: true });
try {
  const png = await sharp(
    Buffer.from(
      '<svg width="800" height="500"><rect width="800" height="500" fill="white"/><text x="50" y="100" font-size="32">Campaign announcement</text><text x="50" y="180" font-size="24">Make remote work memes. Include #TeamCoffee.</text></svg>',
    ),
  )
    .png()
    .toBuffer();
  await writeFile(".tmp/intake-screenshot.png", png);
  const file = {
    name: "campaign-brief.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Campaign: Team Coffee\nAudience: remote workers. Make a funny office meme.\nRequired hashtag: #TeamCoffee\nOriginal announcement: https://x.com/example/status/1234567890\nNo deadline specified.",
    ),
  };
  const denied = await anonymous.post("/api/consocial/attachments", {
    multipart: { file },
  });
  expect(denied.status()).toBe(401);
  const invalid = await api.post("/api/consocial/attachments", {
    multipart: {
      file: {
        name: "fake.png",
        mimeType: "image/png",
        buffer: Buffer.from("not an image"),
      },
    },
  });
  expect(invalid.status()).toBe(400);
  expect((await invalid.json()).message).toMatch(/image/);
  const page = await browser.newPage({
    storageState: ".tmp/qa-storage.json",
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${baseURL}/projects`, {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  await page.getByLabel("Campaign name").fill("Upload-only intake QA");
  await page.getByLabel("Upload campaign files").setInputFiles(file);
  await expect(page.getByText(/KB · Ready/)).toBeVisible({ timeout: 45000 });
  await page.screenshot({ path: ".tmp/intake-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Start with a blank canvas" }).click();
  await page.waitForURL(/\/studio\//, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  const id = page.url().split("/").pop();
  const get = await api.get("/_agent-native/actions/get-campaign", {
    params: { id },
  });
  expect(get.ok()).toBeTruthy();
  const campaign = await get.json();
  expect(campaign.sources).toHaveLength(1);
  expect(campaign.sources[0].text).toContain("#TeamCoffee");
  expect(campaign.sources[0].attachment.filename).toBe(file.name);
  expect(campaign.sources[0].attachmentRef).toBeUndefined();
  await page.getByRole("tab", { name: "Sources" }).click();
  await page
    .getByLabel("Additional campaign source")
    .fill("https://x.com/example/status/1234567890");
  await page.getByRole("button", { name: "Add source", exact: true }).click();
  await expect(page.getByText("Not accessible", { exact: true })).toBeVisible({
    timeout: 30000,
  });
  await page
    .getByLabel("Upload campaign files")
    .setInputFiles(".tmp/intake-screenshot.png");
  await expect(page.getByText(/KB · Ready/)).toBeVisible({ timeout: 45000 });
  await page.getByRole("button", { name: "Add source", exact: true }).click();
  await expect(
    page.getByText("intake-screenshot.png", { exact: true }),
  ).toBeVisible({ timeout: 30000 });
  await page.reload({ waitUntil: "domcontentloaded" });
  const reloaded = await (
    await api.get("/_agent-native/actions/get-campaign", { params: { id } })
  ).json();
  expect(reloaded.sources).toHaveLength(3);
  const imageSource = reloaded.sources.find(
    (s) => s.attachment?.mimeType === "image/png",
  );
  const vision = await api.get(
    "/_agent-native/actions/read-campaign-attachment",
    { params: { id, sourceId: imageSource.id } },
  );
  expect(vision.ok()).toBeTruthy();
  expect((await vision.json())._agentImages[0].data.length).toBeGreaterThan(
    100,
  );
  const url = `/api/consocial/${id}/sources/${imageSource.id}`;
  expect((await anonymous.get(url)).status()).toBe(401);
  const download = await api.get(url);
  expect(download.ok()).toBeTruthy();
  expect(Buffer.compare(await download.body(), png)).toBe(0);
  const preview = await api.get(`${url}?preview=1`);
  expect(preview.ok()).toBeTruthy();
  expect(preview.headers()["content-type"]).toContain("image/webp");
  expect((await anonymous.get(`${url}?preview=1`)).status()).toBe(401);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseURL}/projects`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Creative brief").evaluate(
    (element, bytes) => {
      const data = new DataTransfer();
      data.items.add(
        new File([new Uint8Array(bytes)], "pasted-screenshot.png", {
          type: "image/png",
        }),
      );
      element.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    [...png],
  );
  await expect(page.getByText(/KB · Ready/)).toBeVisible({ timeout: 45000 });
  await page.screenshot({ path: ".tmp/intake-mobile.png", fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page
    .getByRole("button", { name: "Remove pasted-screenshot.png" })
    .click();
  await expect(page.getByText(/KB · Ready/)).toHaveCount(0);
  await page.locator(".campaign-intake").evaluate(
    (element, bytes) => {
      const data = new DataTransfer();
      data.items.add(
        new File([new Uint8Array(bytes)], "dropped-post.png", {
          type: "image/png",
        }),
      );
      element.dispatchEvent(
        new DragEvent("drop", {
          dataTransfer: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    [...png],
  );
  await expect(page.getByText(/KB · Ready/)).toBeVisible({ timeout: 45000 });
  expect(errors).toEqual([]);
  console.log(
    JSON.stringify({
      ok: true,
      campaignId: id,
      checks: [
        "file-only intake",
        "document text and provenance",
        "X fallback",
        "studio upload",
        "reload",
        "agent vision attachment",
        "original download",
        "private image preview",
        "anonymous denial",
        "invalid-image rejection",
        "clipboard paste",
        "drag-and-drop",
        "mobile width",
        "removal",
      ],
    }),
  );
} finally {
  await browser.close();
  await api.dispose();
  await anonymous.dispose();
}
