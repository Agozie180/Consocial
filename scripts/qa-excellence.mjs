// Exercise real studio edits and PNG delivery using a private synthetic QA kit.
import { chromium, expect as baseExpect } from "@playwright/test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import sharp from "sharp";
const expect = baseExpect.configure({ timeout: 30_000 });
const base = "http://localhost:8100";
const browser = await chromium.launch({ headless: true });
let debugPage;
try {
  const context = await browser.newContext({ storageState: ".tmp/qa-storage.json", viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();
  debugPage = page;
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  const action = async (name, data, method = "POST") => {
    const response = method === "GET"
      ? await context.request.get(`${base}/_agent-native/actions/${name}`, { params: data, timeout: 90_000 })
      : await context.request.post(`${base}/_agent-native/actions/${name}`, { data, timeout: 90_000 });
    assert.equal(response.status(), 200, `${name}: ${await response.text()}`);
    return response.json();
  };
  const { campaign } = await action("create-example-campaign", { example: "joob" });
  const id = campaign.id;
  const read = () => action("get-campaign", { id }, "GET");
  const mutateUI = async click => {
    const saved = page.waitForResponse(r => r.url().endsWith("/_agent-native/actions/update-campaign") && r.request().method() === "POST", { timeout: 60_000 });
    await click();
    const response = await saved;
    assert.equal(response.status(), 200, await response.text());
    return response.json();
  };
  const saveUI = async () => {
    await mutateUI(() => page.getByRole("button", { name: "Save changes", exact: true }).click());
    await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeDisabled();
  };
  await page.goto(`${base}/studio/${id}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.getByRole("heading", { name: campaign.title, exact: true }).waitFor({ timeout: 90_000 });
  await page.locator(".concept-card").filter({ hasText: "The payment detective" }).click();
  await expect(page.getByLabel("Post copy", { exact: true })).toHaveValue(campaign.data.caption);
  await expect(page.locator(".copy-review-notice")).toBeVisible();
  await saveUI();
  let current = await read();
  assert.deepEqual(current.campaign.data.copyReview, { caption: false, altText: false });
  for (const format of ["png", "txt"]) {
    const response = await context.request.get(`${base}/api/consocial/${id}/export`, { params: { version: current.campaign.version, format } });
    assert.ok(!response.ok()); assert.match(await response.text(), /changed/);
  }
  await page.getByRole("tab", { name: "Brief", exact: true }).click();
  await page.getByText("Rules, deadline & eligibility", { exact: true }).click();
  await page.getByLabel("Organizer’s deadline", { exact: true }).fill("November 9, 2026, 18:00 UTC (QA correction)");
  await page.getByLabel("Confirmed deadline (UTC)").fill("2026-11-09T18:00");
  await page.getByLabel("AI assistance policy", { exact: true }).selectOption("allowed");
  const rules = page.getByLabel("Entry rules", { exact: true });
  await rules.fill("Keep the exact wording");
  await rules.press("End"); await rules.press("Enter"); await rules.pressSequentially("Check the date");
  await expect(rules).toHaveValue("Keep the exact wording\nCheck the date");
  await saveUI();
  current = await read();
  assert.equal(current.campaign.data.brief.deadlineIso, "2026-11-09T18:00:00.000Z");
  assert.deepEqual(current.campaign.data.brief.rules, ["Keep the exact wording", "Check the date"]);
  await page.locator(".fact-card summary").first().click();
  const excerpt = page.getByRole("textbox", { name: /^Excerpt 1 / });
  const originalQuote = await excerpt.inputValue();
  await excerpt.fill("An invented quote that is not in this source");
  await expect(page.getByText("The supporting excerpt does not match its saved source. Quote the source verbatim.")).toBeVisible();
  await excerpt.fill(originalQuote);
  await saveUI();
  await page.screenshot({ path: ".tmp/excellence-evidence.png", fullPage: true });
  // Assets enter through the normal authenticated upload protocol.
  const kit = await action("create-library", { title: "QA — exact image layers", description: "Synthetic red/blue test images, not brand artwork." });
  const assets = [];
  for (const color of ["red", "blue"]) {
    const buffer = await sharp({ create: { width: 100, height: 100, channels: 4, background: color } }).png().toBuffer();
    const response = await context.request.post(`${base}/api/assets/upload`, { multipart: { libraryId: kit.id, intent: "subject", title: `QA ${color}`, files: { name: `${color}.png`, mimeType: "image/png", buffer } }, timeout: 90_000 });
    assert.equal(response.status(), 200, await response.text());
    assets.push((await response.json()).assets[0]);
  }
  current = await read();
  await action("update-campaign", { id, expectedVersion: current.campaign.version, patch: { libraryId: kit.id }, note: "Attach synthetic QA kit" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: "Design", exact: true }).click();
  await expect(page.getByLabel("Image to add", { exact: true }).locator("option")).toHaveCount(3);
  for (const [index, asset] of assets.entries()) {
    await page.getByLabel("Image to add", { exact: true }).selectOption(asset.id);
    await page.getByRole("button", { name: "Add image layer", exact: true }).click();
    for (const [key, value] of Object.entries({ x: index ? 60 : 10, y: 35, width: 30, height: 30 }))
      await page.getByLabel(`Image ${key}`, { exact: true }).fill(String(value));
    await page.getByLabel("Required by this brief", { exact: true }).check();
    await saveUI();
  }
  await mutateUI(() => page.getByRole("button", { name: "Lock image", exact: true }).click());
  await expect(page.getByLabel("Image x", { exact: true })).toBeDisabled();
  current = await read();
  const locked = structuredClone(current.campaign.data.composition);
  locked.imageLayers[1].x = 65;
  const denied = await context.request.post(`${base}/_agent-native/actions/update-campaign`, { data: { id, expectedVersion: current.campaign.version, patch: { composition: locked }, note: "Illegal movement of locked image" } });
  assert.equal(denied.status(), 409); assert.match(await denied.text(), /locked/);
  // Read/review copy that describes this synthetic test canvas.
  await page.getByLabel("Post copy", { exact: true }).fill("QA image-layer demonstration. #JoobEscrow #JOOB @JoobEscrow");
  await page.getByLabel("Alt text", { exact: true }).fill("An office photo with a red square on the left and a blue square on the right. Text: SENT THE FILES. NOW TRACKING THE INVOICE LIKE A CRIME SCENE.");
  await saveUI();
  current = await read();
  const exported = await action("export-campaign", { id, version: current.campaign.version });
  const pngResponse = await context.request.get(base + exported.imageUrl, { timeout: 90_000 });
  assert.equal(pngResponse.status(), 200, await pngResponse.text().then(t => t.slice(0, 100)));
  const png = await pngResponse.body();
  for (const [left, color] of [[270, [255, 0, 0]], [810, [0, 0, 255]]]) {
    const pixel = [...await sharp(png).extract({ left, top: 540, width: 1, height: 1 }).removeAlpha().raw().toBuffer()];
    assert.deepEqual(pixel, color);
  }
  const copy = await context.request.get(base + exported.copyUrl);
  assert.match(await copy.text(), /QA red/); assert.match(await copy.text(), /QA blue/);
  await writeFile(".tmp/excellence-overlays.png", png);
  await page.screenshot({ path: ".tmp/excellence-studio.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.locator(".agent-layout-left-drawer").evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  await page.screenshot({ path: ".tmp/excellence-mobile.png", fullPage: true });
  assert.deepEqual(errors, []);
  await writeFile(".tmp/excellence-proof.json", JSON.stringify({ id, version: current.campaign.version, staleCopyBlocked: true, rulesEditable: true, quoteValidation: true, overlaysPixelVerified: true, lockedImageProtected: true, mobileFits: true, errors }, null, 2));
  console.log("PASS excellence browser workflow", { id, version: current.campaign.version });
} catch (error) {
  if (debugPage) {
    await writeFile(".tmp/excellence-browser-failure.txt", await debugPage.locator("body").innerText()).catch(() => {});
    await debugPage.screenshot({ path: ".tmp/excellence-browser-failure.png", fullPage: true }).catch(() => {});
  }
  throw error;
} finally { await browser.close(); }
