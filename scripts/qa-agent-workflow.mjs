// Live integration check: consumes configured model/Pexels quota and saves one
// fictional local campaign. Uses the app's real chat, not a direct model call.
import { chromium, expect as baseExpect } from "@playwright/test";
import assert from "node:assert/strict";
import { writeFile, readFile } from "node:fs/promises";
const expect = baseExpect.configure({ timeout: 30_000 });
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ storageState: ".tmp/qa-storage.json", viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const base = "http://localhost:8100";
  const resume = process.argv.includes("--resume")
    ? JSON.parse(await readFile(".tmp/agent-workflow-state.json", "utf8")) : null;
  const reviseOnly = process.argv.includes("--revise-only");
  if (reviseOnly) assert.ok(resume, "Use --resume with --revise-only");
  let threadId = resume?.threadId;
  page.on("request", request => {
    if (request.method() === "POST" && request.url().endsWith("/_agent-native/agent-chat")) {
      const body = request.postDataJSON();
      if (body?.threadId) threadId = body.threadId;
    }
  });
  let campaign;
  if (resume) {
    const response = await context.request.get(`${base}/_agent-native/actions/get-campaign`, { params: { id: resume.id } });
    assert.equal(response.status(), 200);
    campaign = (await response.json()).campaign;
  } else {
  const response = await context.request.post(`${base}/_agent-native/actions/create-campaign`, { data: {
    title: "Workflow proof — Quiet Hours", mode: "brand",
    intake: "Fictional brand brief for Quiet Hours, a coffee brand for remote workers. Make dry, relatable humor about a meeting that could have been an email. Audience: remote workers. Objective: a shareable static meme. No product-performance claims. Include #QuietHours in the post copy. Use real Pexels office photography, no logo required. This is a test brief, not a real contest."
  } });
  assert.equal(response.status(), 200, await response.text());
  campaign = (await response.json()).campaign;
  }
  const id = campaign.id;
  const complete = r => r.campaign.data.concepts.length === 3 && r.campaign.data.selectedConceptId && r.campaign.data.brief.summary && !r.checks.some(c => c.group === "creative" && c.kind === "block");
  const read = async () => {
    const response = await context.request.get(`${base}/_agent-native/actions/get-campaign`, { params: { id }, timeout: 30_000 });
    assert.equal(response.status(), 200);
    return response.json();
  };
  const waitFor = async (condition, timeout = 180_000) => {
    const until = Date.now() + timeout;
    let result;
    while (Date.now() < until) {
      result = await read();
      if (condition(result)) return result;
      await page.waitForTimeout(3000);
    }
    await writeFile(".tmp/agent-workflow-incomplete.json", JSON.stringify(result, null, 2));
    await writeFile(".tmp/agent-workflow-ui.txt", await page.locator("body").innerText());
    throw new Error(`Agent workflow did not complete for campaign ${id}`);
  };
  const alreadyComplete = resume && (reviseOnly || complete(await read()));
  if (resume && !alreadyComplete) {
    assert.ok(threadId, "Resume requires the original thread ID");
    await page.goto(`${base}/chat/${threadId}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    const composer = page.locator('[role="textbox"][contenteditable="true"]');
    await composer.waitFor({ timeout: 90_000 });
    await composer.fill(`Continue campaign ${id} from its saved revision. Read get-campaign. Preserve the three concepts already saved. Complete the sourced brief from the saved text source, choose one concept, search Pexels and save a full composition, post caption with #QuietHours and alt text. Only use real photo metadata. There are no uploaded attachments. Read back and resolve all creative blockers. Do not approve or publish.`);
    await composer.press("Enter");
  } else if (!resume) {
    await page.goto(`${base}/studio/${id}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.getByRole("heading", { name: campaign.title, exact: true }).waitFor({ timeout: 90_000 });
    await page.getByRole("button", { name: "Create a draft with the agent", exact: true }).click();
  }
  const start = Date.now();
  const drafted = await (reviseOnly ? read() : waitFor(complete))
    .finally(() => writeFile(".tmp/agent-workflow-state.json", JSON.stringify({ id, threadId })));
  const draftMs = alreadyComplete ? (resume.draftMs ?? null) : Date.now() - start;
  await writeFile(".tmp/agent-workflow-state.json", JSON.stringify({ id, threadId, draftMs }));
  console.log("PASS live agent completed draft", { id, version: drafted.campaign.version, draftMs });
  // Wait for the agent's turn to end before manual edits.
  await expect(page.getByRole("button", { name: /^Stop( generating| response)?$/i })).toHaveCount(0, { timeout: 60_000 });
  // Refresh obtains the committed revision and also proves persistence.
  await page.goto(`${base}/studio/${id}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByRole("heading", { name: campaign.title, exact: true }).waitFor({ timeout: 90_000 });
  const manual = "This meeting could have been a coffee break.";
  const unlock = page.getByRole("button", { name: "Unlock selected layer", exact: true });
  if (await unlock.isVisible()) {
    await unlock.click();
    await expect(page.getByLabel("The setup", { exact: true })).toBeEnabled();
  }
  await page.getByLabel("The setup", { exact: true }).fill(manual);
  await page.getByLabel("Text color", { exact: true }).fill("#17171c");
  await page.getByLabel("Font size", { exact: true }).fill("56");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Lock selected layer", exact: true }).click();
  await expect(page.getByLabel("The setup", { exact: true })).toBeDisabled();
  const beforeUnlock = await read();
  const composition = structuredClone(beforeUnlock.campaign.data.composition);
  composition.layers[0].locked = false;
  const unauthorized = await context.request.post(`${base}/_agent-native/actions/update-campaign`, { data: {
    id, expectedVersion: beforeUnlock.campaign.version, patch: { composition }, note: "Unapproved unlock regression"
  } });
  assert.equal(unauthorized.status(), 409, await unauthorized.text());
  assert.match(await unauthorized.text(), /approval/i);
  assert.equal((await read()).campaign.version, beforeUnlock.campaign.version);
  // A person explicitly unlocks the photo in the UI before asking for a change.
  const unlockPhoto = page.getByRole("button", { name: "Unlock background", exact: true });
  if (await unlockPhoto.isVisible()) {
    await unlockPhoto.click();
    await expect(page.getByRole("button", { name: "Lock background", exact: true })).toBeVisible();
  }
  const locked = await read();
  assert.ok(threadId, "The agent handoff must identify its thread");
  await page.goto(`${base}/chat/${threadId}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const composer = page.locator('[role="textbox"][contenteditable="true"]');
  await composer.waitFor({ timeout: 60_000 });
  await composer.fill(`For campaign ${id}, read get-campaign and replace only the background photo with a DIFFERENT Pexels office photo. Preserve every text layer exactly, including my locked wording, all concepts, caption and alt text. Do not unlock anything. Keep the layout. Use update-campaign with the current expectedVersion, then read it back to confirm the edit.`);
  await composer.press("Enter");
  const revised = await waitFor(r => r.campaign.version > locked.campaign.version && r.campaign.data.composition.background?.id !== locked.campaign.data.composition.background?.id);
  assert.deepEqual(revised.campaign.data.composition.layers, locked.campaign.data.composition.layers);
  assert.equal(revised.campaign.data.caption, locked.campaign.data.caption);
  assert.equal(revised.campaign.data.altText, locked.campaign.data.altText);
  console.log("PASS agent photo revision preserved locked human text", { version: revised.campaign.version });
  assert.equal(revised.campaign.data.copyReview.altText, false);
  const staleExport = await context.request.post(`${base}/_agent-native/actions/export-campaign`, { data: { id, version: revised.campaign.version } });
  assert.ok(!staleExport.ok(), "Changed photo must require a copy review");
  await expect(page.getByRole("button", { name: /^Stop( generating| response)?$/i })).toHaveCount(0, { timeout: 60_000 });
  await composer.fill(`Read campaign ${id} again. The background changed, so the preserved copy needs review. Preserve all design layers and locks. Check the caption and update the alt text to describe the actual current photo and exact visible text, then save reviewCopy for both checked fields. Read back and resolve creative blockers. Do not approve or publish.`);
  await composer.press("Enter");
  const ready = await waitFor(r => r.campaign.version > revised.campaign.version && complete(r));
  const exported = await context.request.post(`${base}/_agent-native/actions/export-campaign`, { data: { id, version: ready.campaign.version } });
  assert.equal(exported.status(), 200, await exported.text());
  const links = await exported.json();
  const png = await context.request.get(base + links.imageUrl, { timeout: 60_000 });
  assert.equal(png.status(), 200);
  const pngBytes = await png.body();
  assert.deepEqual([...pngBytes.subarray(0, 8)], [137,80,78,71,13,10,26,10]);
  const copy = await context.request.get(base + links.copyUrl);
  assert.equal(copy.status(), 200);
  assert.ok((await copy.text()).includes(ready.campaign.data.caption));
  await writeFile(".tmp/agent-workflow-export.png", pngBytes);
  await writeFile(".tmp/agent-workflow-export.txt", await copy.text());
  await page.goto(`${base}/studio/${id}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await expect(page.getByLabel("The setup", { exact: true })).toHaveValue(manual);
  await expect(page.locator(".meme-load-status")).toHaveCount(0, { timeout: 60_000 });
  await page.screenshot({ path: ".tmp/agent-workflow.png", fullPage: true });
  assert.deepEqual(errors, []);
  await writeFile(".tmp/agent-workflow-proof.json", JSON.stringify({ id, resumed: Boolean(resume), draftMs, draftVersion: drafted.campaign.version, lockedVersion: locked.campaign.version, finalVersion: ready.campaign.version, lockedTextPreserved: true, unapprovedUnlockRejected: true, staleCopyBlocked: true, exported: true, errors }, null, 2));
  console.log("PASS PNG/text exports and persisted UI", { id });
} finally { await browser.close(); }
