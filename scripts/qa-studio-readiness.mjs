// Focused regression: saved partial work, export guard, photo recovery, hidden history.
// Run inspect-browser.mjs once and leave the local dev server running.
import { chromium, expect as baseExpect } from "@playwright/test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const expect = baseExpect.configure({ timeout: 30_000 });
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ storageState: ".tmp/qa-storage.json", viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const base = "http://localhost:8100";
  const created = await context.request.post(`${base}/_agent-native/actions/create-example-campaign`, { data: { example: "brand" } });
  assert.equal(created.status(), 200, await created.text());
  const { campaign } = await created.json();
  const id = campaign.id;
  await page.goto(`${base}/studio/${id}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.getByRole("heading", { name: campaign.title, exact: true }).waitFor({ timeout: 90_000 });
  await expect(page.getByLabel("Post copy", { exact: true })).toHaveValue(campaign.data.caption);
  const collapse = page.locator('.an-chat-history-rail__collapse[data-state="closed"]');
  await expect(collapse).toHaveAttribute("inert", "");
  const hiddenButton = collapse.locator("button").first();
  if (await hiddenButton.count()) {
    assert.equal(await hiddenButton.evaluate(el => { el.focus(); return document.activeElement === el; }), false);
  }
  await page.getByLabel("Post copy", { exact: true }).fill("");
  await page.getByLabel("Alt text", { exact: true }).fill("");
  await page.getByRole("tab", { name: "Review", exact: true }).click();
  await expect(page.getByRole("button", { name: "Approve this revision" })).toBeDisabled();
  await expect(page.getByText("Add the caption that will travel with this image.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.locator(".studio-header .status-pill")).toHaveText("Draft incomplete");
  const read = await context.request.get(`${base}/_agent-native/actions/get-campaign`, { params: { id } });
  const partial = (await read.json()).campaign;
  assert.equal(partial.version, 2);
  for (const format of ["png", "txt"]) {
    const file = await context.request.get(`${base}/api/consocial/${id}/export`, { params: { version: partial.version, format } });
    assert.ok(!file.ok(), `Incomplete ${format} must be rejected`);
    assert.match(await file.text(), /caption/);
  }
  await page.getByLabel("Post copy", { exact: true }).fill(campaign.data.caption);
  await page.getByLabel("Alt text", { exact: true }).fill(campaign.data.altText);
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.locator(".studio-header .status-pill")).toHaveText("Ready for review");
  await page.route("https://images.pexels.com/**", route => route.abort());
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "Retry photos", exact: true })).toBeVisible();
  await page.screenshot({ path: ".tmp/photo-recovery.png" });
  await page.unroute("https://images.pexels.com/**");
  await page.getByRole("button", { name: "Retry photos", exact: true }).click();
  await expect(page.locator(".meme-load-status")).toHaveCount(0, { timeout: 60_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.locator(".agent-layout-left-drawer").evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  await writeFile(".tmp/readiness-proof.json", JSON.stringify({ id, partialVersion: 2, completeVersion: 3, photoRecovery: true, hiddenHistoryInert: true, mobileFits: true }));
  console.log("PASS partial saves, live checks, approval/export guard, photo recovery, keyboard history, mobile");
} finally { await browser.close(); }
