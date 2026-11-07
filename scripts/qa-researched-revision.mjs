// Simulate a creator correction, then ask the configured agent to revise around a lock.
import { chromium, expect as baseExpect } from "@playwright/test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
const expect = baseExpect.configure({ timeout: 60_000 });
const { id, threadId } = JSON.parse(await readFile(".tmp/researched-agent-proof.json", "utf8"));
const base = "http://localhost:8100";
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ storageState: ".tmp/qa-storage.json", viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();
  const read = async () => (await (await context.request.get(`${base}/_agent-native/actions/get-campaign`, { params: { id } })).json());
  let result = await read();
  const brief = { ...result.campaign.data.brief, requiredImageStrings: [], rules: [...result.campaign.data.brief.rules, "#GitHubActions belongs in post copy; it is not required inside the image."] };
  const correction = await context.request.post(`${base}/_agent-native/actions/update-campaign`, { data: { id, expectedVersion: result.campaign.version, patch: { brief }, note: "QA creator correction: hashtag required in post copy only" } });
  assert.equal(correction.status(), 200, await correction.text());
  await page.goto(`${base}/studio/${id}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const manual = "Me: “Tests first. Then deploy.”";
  await page.getByLabel("The setup", { exact: true }).fill(manual);
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Lock selected layer", exact: true }).click();
  await expect(page.getByLabel("The setup", { exact: true })).toBeDisabled();
  result = await read();
  const before = structuredClone(result.campaign), started = Date.now();
  await page.goto(`${base}/chat/${threadId}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  const composer = page.locator('[role="textbox"][contenteditable="true"]');
  await composer.waitFor();
  await composer.fill(`Revise campaign ${id}. Read get-campaign first. I corrected the brief: #GitHubActions is required in post copy only, not in the image. I also wrote and locked the setup: ${manual} Preserve that layer exactly. Your first joke about waiting for packaging does not clearly follow from the source fact: jobs without dependencies run in parallel, so the surprise should be them racing ahead of the intended test-then-deploy order. Write a short character-line punchline that makes that causal joke obvious. Improve the three concepts so they have different comic premises, each tied to quoted brief facts; keep the selected concept aligned with this locked setup. The other two can explore runners doing only one job at once and workflows triggered by repository events (add a quoted fact if needed). Keep an appropriate real Pexels photo, inspect its saved description, do not invent a laptop when the photo shows a desktop monitor. Keep the layout and locked text. Update caption and alt text to match the corrected final design, pass reviewCopy only after checking both, reread and resolve creative blockers. Never approve or publish.`);
  await composer.press("Enter");
  let passed = false;
  while (Date.now() - started < 360_000) {
    result = await read();
    passed = result.campaign.version > before.version && result.campaign.data.composition.layers[1].text !== before.data.composition.layers[1].text
      && !result.checks.some(c => c.group === "creative" && c.kind === "block");
    if (passed) break;
    await page.waitForTimeout(3000);
  }
  await writeFile(".tmp/researched-revision-result.json", JSON.stringify(result, null, 2));
  await writeFile(".tmp/researched-revision-ui.txt", await page.locator("body").innerText());
  assert.ok(passed, "Agent must complete the revised copy and design");
  assert.deepEqual(result.campaign.data.composition.layers[0], before.data.composition.layers[0]);
  assert.deepEqual(result.campaign.data.brief.requiredImageStrings, []);
  await expect(page.getByRole("button", { name: /^Stop( generating| response)?$/i })).toHaveCount(0, { timeout: 90_000 });
  const exported = await context.request.post(`${base}/_agent-native/actions/export-campaign`, { data: { id, version: result.campaign.version } });
  assert.equal(exported.status(), 200, await exported.text());
  const links = await exported.json(), png = await context.request.get(base + links.imageUrl, { timeout: 90_000 });
  assert.equal(png.status(), 200);
  await writeFile(".tmp/researched-revision-export.png", await png.body());
  await page.goto(`${base}/studio/${id}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.getByLabel("The setup", { exact: true })).toHaveValue(manual);
  await expect(page.locator(".meme-load-status")).toHaveCount(0);
  await page.screenshot({ path: ".tmp/researched-revision-studio.png", fullPage: true });
  await writeFile(".tmp/researched-revision-proof.json", JSON.stringify({ id, threadId, startingVersion: before.version, finalVersion: result.campaign.version, revisionMs: Date.now() - started, manualTextAndLockPreserved: true, correctedRequirementPreserved: true, exported: true }, null, 2));
  console.log("PASS evidence-driven revision with locked human wording", { id, version: result.campaign.version });
} finally { await browser.close(); }
